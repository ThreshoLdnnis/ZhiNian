import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from pydantic import Field

from . import __version__
from .integrations import calendar_export, digest, email_note, excerpt_blocks
from .types import Block, Note, ComposedLetter
from .clock import due_timestamp
from .device import Dispatcher, TiMini
from .engine import Conflict, Engine
from .model import Model, ModelError
from .runtime import Instance, Runtime
from .store import Store
from .types import MemoryInput, Profile, ReminderInput, Strict, Turn


class CodexInput(Strict):
    request_id: str = Field(pattern=r"^[0-9a-f]{64}$")
    summary: str = Field(default="",max_length=320)


class PrintAction(Strict):
    attempt: int = Field(ge=1)


class DraftText(Strict):
    raw: str = Field(min_length=1,max_length=4000)


class ArchiveMark(Strict):
    favorite: bool | None = None
    pinned: bool | None = None


class ModelInput(Strict):
    key: str = Field(default="", max_length=300)
    model: str = Field(default="deepseek-flash", min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_.-]+$")


def create_app(folder=None,engine=None,workers=True,port=8765):
    base=Path(__file__).parent/"static"
    desk = Path(__file__).resolve().parents[2] / "ui"
    if engine is None:
        store=Store(folder or os.getenv("MEOWBOT_DATA") or Path.home()/".dearbit"/"meowbot")
        engine=Engine(store,Model(),TiMini())
    store=engine.store
    runtime=Runtime(engine,Dispatcher(store,engine.driver,engine.clock),os.getenv("MEOWBOT_SERIAL",""))
    instance=Instance(store.folder/"instance.lock")

    @asynccontextmanager
    async def lifespan(app):
        instance.acquire()
        try:
            if workers:
                runtime.start()
            yield
        finally:
            runtime.close()
            instance.close()

    app=FastAPI(title="Dearbit MeowBot",version=__version__,lifespan=lifespan,docs_url=None,redoc_url=None)
    hosts={f"127.0.0.1:{port}",f"localhost:{port}"}

    @app.middleware("http")
    async def local_access(req:Request,call_next):
        host=req.headers.get("host","").lower()
        if host not in hosts or req.headers.get("origin") not in (None,"http://"+host) or req.headers.get("sec-fetch-site")=="cross-site":
            return JSONResponse({"detail":"仅允许本机同源访问"},403)
        if req.method not in {"GET","HEAD"} and req.headers.get("x-meowbot")!="studio":
            return JSONResponse({"detail":"缺少本地请求头"},403)
        length=req.headers.get("content-length","0")
        if req.headers.get("transfer-encoding") or not length.isdecimal() or len(length)>8 or int(length)>32768:
            return JSONResponse({"detail":"请求过大"},413)
        response=await call_next(req)
        response.headers.update({"X-Content-Type-Options":"nosniff","Cache-Control":"no-store",
            "Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
        if req.url.path.startswith("/desk/"):
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; "
                "base-uri 'none'; form-action 'self'"
            )
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid_input(req,e):
        return JSONResponse({"detail":[{"msg":err["msg"]} for err in e.errors()]},422)

    @app.exception_handler(ValueError)
    async def value_error(req,e):
        return JSONResponse({"detail":str(e)},409 if isinstance(e,Conflict) else 422)

    @app.exception_handler(KeyError)
    async def missing(req,e):
        return JSONResponse({"detail":str(e.args[0])},404)

    @app.exception_handler(ModelError)
    async def model_error(req,e):
        return JSONResponse({"detail":str(e)},502)

    @app.get("/")
    def home():
        return FileResponse(base/"index.html")

    @app.get("/api/state")
    def state(full_archive: bool=False):
        return store.state(full_archive)|{"model":engine.model.status(),"device":{"ready":engine.driver.ready,
            "target":engine.driver.target,"serial":runtime.serial_status},"workers":runtime.errors.copy(),"version":__version__}

    @app.post("/api/turn")
    def turn(data:Turn):
        return engine.turn("api-"+data.request_id,data.event,data.text,data.voice_seconds)

    @app.put("/api/profile")
    def profile(p:Profile):
        with store.db(True) as c:
            c.execute("UPDATE config SET profile=? WHERE id=1",(p.model_dump_json(),))
        return {"ok":True}

    @app.put("/api/model")
    def model(data:ModelInput):
        engine.model.configure(data.key,data.model)
        return engine.model.status()

    @app.post("/api/memories")
    def memory(data:MemoryInput):
        with engine.turn_lock,store.db(True) as c:
            store.remember(c,data.text,engine.clock())
        return {"ok":True}

    @app.put("/api/memories/{ident}")
    def edit(ident:int,data:MemoryInput):
        with engine.turn_lock,store.db(True) as c:
            if c.execute("SELECT 1 FROM memories WHERE text=? AND id!=?",(data.text,ident)).fetchone():
                raise Conflict("已有相同记忆")
            if not c.execute("UPDATE memories SET text=?,updated=? WHERE id=?",(data.text,engine.clock(),ident)).rowcount:
                raise KeyError("找不到记忆")
            store.wipe_context(c)
        return {"ok":True}

    @app.delete("/api/memories/{ident}")
    def delete(ident:int):
        with engine.turn_lock,store.db(True) as c:
            c.execute("DELETE FROM memories WHERE id=?",(ident,))
            store.wipe_context(c)
        return {"ok":True}

    @app.get("/api/reminders.ics")
    def calendar():
        with store.db() as c:
            namespace=c.execute("SELECT uid FROM workstation WHERE id=1").fetchone()[0]
            due=list(c.execute("SELECT * FROM reminders WHERE status='pending' ORDER BY due,id"))
        return Response(calendar_export(due,namespace,engine.clock()),media_type="text/calendar",
                        headers={"Content-Disposition":'attachment; filename="MeowBot.ics"'})

    @app.post("/api/import/mail")
    async def mail(req:Request):
        raw=await req.body()
        note=email_note(raw)
        return engine.import_note("mail",digest(raw),note)

    @app.post("/api/import/codex")
    def codex(data:CodexInput):
        blocks=excerpt_blocks(data.summary) or [Block(kind="text",text="Codex 的这一轮已经结束。回到原会话，可以查看结果。")]
        return engine.import_note("codex",data.request_id,Note(title="代码工位回信",blocks=blocks))

    @app.post("/api/reminders")
    def reminder(data:ReminderInput):
        now=engine.clock()
        with store.db(True) as c:
            engine.add_alarm(c,data.text,due_timestamp(data.due,now))
        return {"ok":True}

    @app.delete("/api/reminders/{ident}")
    def cancel(ident:int):
        with store.db(True) as c:
            c.execute("UPDATE reminders SET status='cancelled' WHERE id=? AND status='pending'",(ident,))
        return {"ok":True}

    @app.post("/api/suggestions/{ident}/{action}")
    def suggestions(ident:str,action:str):
        if action not in ("accept","dismiss"):
            raise HTTPException(400,"未知操作")
        engine.resolve(ident,action=="accept")
        return {"ok":True}

    @app.put("/api/letters/{lid}/archive")
    def archive(lid:str, flags:ArchiveMark):
        store.mark_letter(lid, flags.favorite, flags.pinned)
        return {"ok":True}

    @app.post("/api/letters/distill")
    def distill(data:DraftText):
        with store.db() as c:
            _, memories=store.context(c,data.raw)
        preferences=[m for m in memories if any(x in m for x in ("短笺","简短","原话","分行","清单"))][:3]
        return engine.model.distill(data.raw,preferences)

    @app.post("/api/letters/compose")
    def compose(data:ComposedLetter):
        return engine.import_note(data.source,"draft-"+data.request_id,data.note,(data.raw,data.seconds))

    @app.get("/api/letters/{lid}/source")
    def origin(lid:str):
        with store.db() as c:
            row=c.execute("SELECT raw,seconds FROM letter_origins WHERE letter=?",(lid,)).fetchone()
        if not row:
            raise KeyError("这封旧信没有保存原话")
        return dict(row)

    @app.get("/api/letters/{lid}/image")
    def image(lid:str):
        with store.db() as c:
            row=c.execute("SELECT png FROM letters WHERE id=?",(lid,)).fetchone()
        if not row:
            raise KeyError("找不到小票")
        return Response(bytes(row[0]),media_type="image/png")

    @app.post("/api/letters/{lid}/print")
    def print_letter(lid:str):
        return {"state":engine.manual_print(lid)}

    @app.post("/api/jobs/{jid}/{action}")
    def print_resolve(jid:str,action:str,request:PrintAction | None=None):
        engine.resolve_job(jid,action,request.attempt if request else None)
        return {"ok":True}

    app.mount("/static",StaticFiles(directory=base),name="static")
    if desk.is_dir():
        app.mount("/desk", StaticFiles(directory=desk, html=True), name="dearbit_desk")
    return app
