"""Run locally next to MeowBot. Put a private HTTPS endpoint in front for iPhone."""
import hashlib
import hmac
import re
import secrets

import httpx
import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

ROUTES={
    "GET": re.compile(r"(?:state|letters/[0-9a-f]{32}/(?:image|source))"),
    "POST": re.compile(r"(?:turn|letters/(?:compose|distill)|letters/[0-9a-f]{32}/print|jobs/[0-9a-f]{32}/(?:confirm|retry)|suggestions/[0-9a-f]{32}/(?:accept|dismiss))"),
    "PUT": re.compile(r"(?:profile|letters/[0-9a-f]{32}/archive)"),
}


def bridge(secret, transport=None):
    guard=hashlib.sha256(secret.encode("ascii")).digest()
    app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
    @app.api_route("/api/{path:path}",methods=["GET","POST","PUT"])
    async def dispatch(path:str, req:Request):
        auth=req.headers.get("authorization","")
        digest=hashlib.sha256(auth[7:].encode()).digest()
        if not auth.startswith("Bearer ") or not hmac.compare_digest(guard,digest):
            return JSONResponse({"detail":"配对口令已失效，请重新连接"},401)
        if req.headers.get("origin") or not ROUTES[req.method].fullmatch(path) or req.url.query:
            return JSONResponse({"detail":"手机接口不支持该请求"},403)
        body=bytearray()
        async for chunk in req.stream():
            if len(body)+len(chunk)>32768:
                return JSONResponse({"detail":"请求过大"},413)
            body.extend(chunk)
        try:
            async with httpx.AsyncClient(transport=transport,trust_env=False,follow_redirects=False,timeout=75) as client:
                upstream=path+"?full_archive=true" if path=="state" else path
                r=await client.request(req.method,"http://127.0.0.1:8765/api/"+upstream,content=bytes(body),
                                       headers={"X-MeowBot":"studio","Content-Type":"application/json"})
        except httpx.HTTPError:
            return JSONResponse({"detail":"连接不到此电脑的 MeowBot 工位"},502)
        if 300<=r.status_code<400:
            return JSONResponse({"detail":"工位地址不匹配"},502)
        return Response(r.content,status_code=r.status_code,headers={
            "Content-Type":r.headers.get("content-type","application/octet-stream"),
            "Cache-Control":"no-store"})
    return app


if __name__=="__main__":
    token=secrets.token_urlsafe(32)
    print("本次手机配对口令（关闭网关后失效）：",token,flush=True)
    uvicorn.run(bridge(token),host="127.0.0.1",port=8766,access_log=False)
