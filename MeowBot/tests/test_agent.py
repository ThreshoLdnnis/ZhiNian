import concurrent.futures
import io
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from PIL import Image

from meowbot import persona
from meowbot.clock import due_timestamp, local, quiet, slots
from meowbot.device import Dispatcher, TiMini
from meowbot.engine import Conflict, Engine
from meowbot.model import Model, ModelError
from meowbot.render import receipt
from meowbot.runtime import Instance, Runtime, is_button
from meowbot.store import Store
from meowbot.types import Block, Decision, Note, Profile, Suggestion
from meowbot.web import create_app


class Driver:
    target="test-printer"
    ready=True
    def __init__(self):
        self.calls=[]
        self.outcome=("submitted","驱动已接受")
    def send(self,png):
        self.calls.append(png)
        return self.outcome


class Suite(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store=Store(self.tmp.name)
        self.now=datetime.fromisoformat("2026-12-09T12:20:00+08:00").timestamp()
        self.model=Model()
        self.model.configure("","deepseek-flash")
        self.driver=Driver()
        self.agent=Engine(self.store,self.model,self.driver,lambda:self.now)
        self.dispatch=Dispatcher(self.store,self.driver,lambda:self.now)
        self.count=0
    def turn(self,text="",event="chat"):
        self.count+=1
        return self.agent.turn("turn-"+str(self.count),event,text)
    def profile(self,**kw):
        with self.store.db(True) as c:
            p=Profile.model_validate(self.store.profile(c).model_dump()|kw)
            c.execute("UPDATE config SET profile=?",(p.model_dump_json(),))
        return p
    def web(self):
        return TestClient(create_app(engine=self.agent,workers=False),base_url="http://127.0.0.1:8765",headers={"X-MeowBot":"studio"})
    def test_chat_is_digital(self):
        self.assertFalse(self.turn("你好").get("letter"))
        self.assertEqual(self.store.state()["letters"],[])
    def test_explicit_memory_reopen_and_forget(self):
        self.turn("记住：我喜欢橘猫")
        restored=Store(self.tmp.name)
        self.assertEqual(restored.state()["memories"][0]["text"],"我喜欢橘猫")
        self.assertIn("橘猫",self.turn("你记得什么")["reply"])
        self.turn("忘记：我喜欢橘猫")
        with restored.db() as c:
            h,m=restored.context(c,"橘猫")
        self.assertEqual((h,m),([],[]))
    def test_relevant_memory_over_recency(self):
        for fact in ["周末看银渐层的照片"]+[f"爱吃甜点{i}" for i in range(10)]:
            self.turn("记住："+fact)
        with self.store.db() as c:
            self.assertIn("银渐层",self.store.context(c,"银渐层")[1][0])
    def test_model_receives_history_and_grounded_memory(self):
        self.turn("你好");self.turn("记住：收件人叫小宋")
        with patch.object(self.model,"decide",wraps=self.model.decide) as call:
            self.turn("你还记得我吗")
            p,event,body,history,memories,ts=call.call_args.args
            self.assertIn("收件人叫小宋",memories)
            self.assertTrue(any(m["text"]=="你好" for m in history))
            self.assertTrue(ts.endswith("+08:00"))
    def test_voice_and_address(self):
        a=self.turn("你好")["reply"]
        self.profile(voice="playful",address="阿禾")
        b=self.turn("你好")["reply"]
        self.assertNotEqual(a,b);self.assertIn("阿禾",b)
    def test_negation_and_print_question(self):
        for s in ["不要打印，只想聊聊","打印机多少钱","打印一张纸会很久吗？"]:
            self.assertNotIn("letter",self.turn(s))
    def test_generated_note_and_job_share_transaction(self):
        res=self.turn("打印清单：电脑、钥匙")
        self.assertEqual(res["state"],"queued")
        self.assertEqual(self.agent.manual_print(res["letter"]),"queued")
        self.dispatch.once();self.dispatch.once()
        self.assertEqual(len(self.driver.calls),1)
        png=Image.open(io.BytesIO(self.driver.calls[0]))
        self.assertEqual((png.mode,png.width),("1",384))
        self.assertNotEqual(png.getextrema()[0],png.getextrema()[1])
    def test_digital_draft_manual_print(self):
        r=self.turn("钥匙",event="letter")
        self.assertEqual(r["state"],"digital")
        self.agent.manual_print(r["letter"])
        self.assertTrue(self.dispatch.once())
    def test_retry_identical_and_conflicting_id(self):
        with concurrent.futures.ThreadPoolExecutor(6) as pool:
            results=list(pool.map(lambda _:self.agent.turn("shared","button"),range(12)))
        self.assertEqual(len({r["letter"] for r in results}),1)
        self.assertEqual(len(self.store.state()["letters"]),1)
        with self.assertRaises(Conflict):
            self.agent.turn("shared","chat","不同内容")
    def test_unknown_delivery_needs_operator(self):
        self.driver.outcome=("unknown","状态不明")
        self.turn(event="button");self.dispatch.once()
        self.assertFalse(self.dispatch.once())
        l=self.store.state()["letters"][0];self.assertEqual(l["state"],"unknown")
        self.agent.resolve_job(l["job"],"retry");self.dispatch.once()
        self.assertEqual(len(self.driver.calls),2)
    def test_recover_sending_never_replays(self):
        self.turn(event="button")
        with self.store.db(True) as c:
            c.execute("UPDATE jobs SET state='sending'")
        self.dispatch.recover()
        self.assertFalse(self.dispatch.once())
        l=self.store.state()["letters"][0]
        self.agent.resolve_job(l["job"],"confirm")
        self.assertEqual(self.store.state()["letters"][0]["state"],"confirmed")
    def test_stale_duplicate_reprint_after_driver_receipt(self):
        self.driver.outcome=("submitted","receipt")
        self.turn(event="button")
        self.dispatch.once()
        first=self.store.state()["letters"][0]
        self.assertEqual(first["detail"],"打印驱动已接收小票")
        self.agent.resolve_job(first["job"],"retry",first["attempt"])
        self.dispatch.once()
        with self.assertRaises(Conflict):
            self.agent.resolve_job(first["job"],"retry",first["attempt"])
        self.assertFalse(self.dispatch.once())
        self.assertEqual(len(self.driver.calls),2)

    def test_driver_not_configured(self):
        self.driver.ready=False
        r=self.turn(event="button")
        self.assertEqual(r["state"],"digital")
        with self.assertRaises(Conflict):
            self.agent.manual_print(r["letter"])
    def test_target_changed(self):
        self.turn(event="button");self.driver.target="other"
        self.dispatch.once()
        self.assertEqual(self.driver.calls,[])
        self.assertEqual(self.store.state()["letters"][0]["state"],"failed")
    def test_stale_queue(self):
        self.turn(event="button");self.now+=301
        self.dispatch.once()
        self.assertEqual(self.store.state()["letters"][0]["state"],"expired")
    def test_malformed_model_rolls_back_and_can_retry(self):
        with patch.object(self.model,"decide",side_effect=ModelError("模拟超时")):
            with self.assertRaises(ModelError):
                self.agent.turn("same","button")
        self.assertEqual(self.store.state()["messages"],[])
        self.assertIn("letter",self.agent.turn("same","button"))
    def test_timer_channels_independent_and_deduped(self):
        self.profile(chat_times=["12:20"],paper_times=[])
        self.agent.auto_tick();self.agent.auto_tick()
        self.assertEqual(len(self.store.state()["messages"]),1)
        self.assertEqual(len(self.store.state()["letters"]),0)
        self.profile(chat_times=[],paper_times=["12:20"])
        self.agent.auto_tick();self.agent.auto_tick()
        self.assertEqual(len(self.store.state()["letters"]),1)
    def test_auto_can_skip(self):
        self.profile(paper_times=["12:20"])
        with patch.object(self.model,"decide",return_value=Decision(reply="略过",skip=True)):
            self.agent.auto_tick()
        self.assertEqual(self.store.state()["letters"],[])
    def test_daily_quota_and_dispatch_time_recheck(self):
        self.profile(paper_times=["12:20","12:21"],paper_limit=1)
        self.agent.auto_tick();self.dispatch.once();self.now+=60;self.agent.auto_tick()
        self.assertEqual(len(self.store.state()["letters"]),1)
        self.now+=86400
        self.agent.auto_tick()
        self.profile(paper_limit=0)
        self.dispatch.once()
        self.assertEqual(len(self.driver.calls),1)
    def test_quiet_and_missed_proactive_slot(self):
        self.profile(chat_times=["12:20"],paper_times=["12:20"],quiet_start="12:00",quiet_end="13:00")
        self.agent.auto_tick()
        self.now+=65*60
        self.agent.auto_tick()
        self.assertEqual(self.store.state()["messages"],[])
    def test_pause_blocks_already_queued_auto_print(self):
        self.profile(paper_times=["12:20"])
        self.agent.auto_tick();self.turn("今天别打扰我")
        self.dispatch.once()
        self.assertEqual(self.driver.calls,[])
        self.assertGreater(self.store.state()["pause_until"],self.now)
        self.turn("恢复主动互动")
        self.assertEqual(self.store.state()["pause_until"],0)
    def test_reminder_fires_once_after_restart(self):
        self.turn("十分钟后提醒我拿纸");self.now+=601
        e=Engine(Store(self.tmp.name),self.model,self.driver,lambda:self.now)
        e.reminder_tick();e.reminder_tick()
        self.assertEqual(len([m for m in self.store.state()["messages"] if m["source"]=="reminder"]),1)
    def test_reminder_quiet_and_cancel(self):
        r=self.turn("明天下午3点提醒我交稿")
        self.assertIn("15:00",r["reply"])
        self.profile(quiet_start="14:00",quiet_end="16:00")
        self.now=self.store.state()["reminders"][0]["due"]
        self.agent.reminder_tick()
        self.assertEqual(len(self.store.state()["reminders"]),1)
        r=self.store.state()["reminders"][0]
        with self.web() as c:
            self.assertEqual(c.delete("/api/reminders/"+str(r["id"])).status_code,200)
        self.now+=7200;self.agent.reminder_tick()
        self.assertEqual(len([m for m in self.store.state()["messages"] if m["source"]=="reminder"]),0)
    def test_no_side_effect_from_untrusted_model(self):
        malicious=Decision(reply="已经出纸",note=Note(title="伪造",blocks=[Block(kind="stamp")]),
            suggestion=Suggestion(kind="remember",text="未经确认"))
        with patch.object(self.model,"decide",return_value=malicious):
            resp=self.turn("你好")
        self.assertNotIn("letter",resp);self.assertNotIn("已经出纸",resp["reply"])
        self.assertEqual(self.store.state()["memories"],[])
        self.agent.resolve(resp["suggestion"],True)
        self.agent.resolve(resp["suggestion"],True)
        self.assertEqual(len(self.store.state()["memories"]),1)
    def test_absurd_or_ambiguous_proposed_time(self):
        with patch.object(self.model,"decide",return_value=Decision(reply="提醒",suggestion=Suggestion(kind="remind",text="开会",due="下午"))):
            self.assertNotIn("suggestion",self.turn("记得叫我"))
        self.assertEqual(self.store.state()["reminders"],[])
    def test_repeat_proactive_can_stay_quiet(self):
        result=Decision(reply="相同的话")
        self.assertTrue(persona.review(result,"auto_chat",[{"role":"assistant","text":"相同的话"}]).skip)
    def test_task_event_creates_digital_record(self):
        res=self.turn("桌面版本测试完成","task_done")
        self.assertIn("letter",res)
        self.assertFalse(self.dispatch.once())
    def test_buttons_ignore_heartbeat(self):
        self.assertTrue(is_button("鱼鱼：我在！"))
        self.assertFalse(is_button("PET ONLINE"))

    def test_serial_debounce_independent_of_model_latency(self):
        runtime=Runtime(self.agent,self.dispatch,"COM5")
        prev=runtime.offer_line("鱼鱼：我在！",10,0)
        prev=runtime.offer_line("鱼鱼：我在！",10.05,prev)
        prev=runtime.offer_line("PET ONLINE",12,prev)
        runtime.offer_line("鱼鱼：我在！",13,prev)
        self.assertEqual(runtime.buttons.qsize(),2)

    def test_user_can_pause_mid_generation(self):
        import threading
        started,release=threading.Event(),threading.Event()
        real=self.model.decide
        def slow(*args):
            started.set()
            release.wait(3)
            return real(*args)
        self.profile(paper_times=["12:20"])
        with patch.object(self.model,"decide",side_effect=slow),concurrent.futures.ThreadPoolExecutor(2) as pool:
            pending=pool.submit(self.agent.auto_tick)
            self.assertTrue(started.wait(2))
            try:
                pause=pool.submit(self.turn,"今天别打扰我")
                self.assertEqual(pause.result(timeout=1)["state"],"done")
            finally:
                release.set()
            pending.result(timeout=2)
        self.assertFalse(self.dispatch.once())
        self.assertEqual(self.store.state()["letters"],[])

    def test_render_failure_does_not_consume_request(self):
        with patch("meowbot.engine.receipt",side_effect=RuntimeError("模拟字体故障")):
            with self.assertRaises(RuntimeError):
                self.agent.turn("render-retry","button")
        self.assertEqual(self.store.state()["messages"],[])
        self.assertIn("letter",self.agent.turn("render-retry","button"))

    def test_reminder_proposal_accepted_once(self):
        due=datetime.fromtimestamp(self.now+3600,timezone.utc).isoformat()
        d=Decision(reply="提议",suggestion=Suggestion(kind="remind",text="改外壳",due=due))
        with patch.object(self.model,"decide",return_value=d):
            res=self.turn("帮我留意下一个工位安排")
        self.assertEqual(self.store.state()["reminders"],[])
        self.agent.resolve(res["suggestion"],True)
        self.agent.resolve(res["suggestion"],True)
        self.assertEqual(len(self.store.state()["reminders"]),1)
    def test_valid_png_from_mixed_blocks(self):
        blocks=[Block(kind="heading",text="小结"),Block(kind="bar",text="进度 30%",value=30),
            Block(kind="check",text="写下下一步"),Block(kind="stamp"),Block(kind="text",text="你好世界。"*20)]
        png=receipt(Note(title="收尾",blocks=blocks),"鱼鱼")
        self.assertGreater(Image.open(io.BytesIO(png)).height,200)
    def test_block_layout_rejects_invalid_values(self):
        with self.assertRaises(ValueError):
            Block(kind="bar",text="进度",value=120)
        with self.assertRaises(ValueError):
            self.profile(chat_times=["25:03"])
    def test_model_transport_schema_and_retry(self):
        self.model.configure("not-a-real-key","test-model")
        client=MagicMock()
        bad=MagicMock(status_code=200);bad.json.return_value={"choices":[{"message":{"content":"  "}}]}
        good=MagicMock(status_code=200);good.json.return_value={"choices":[{"message":{"content":'{"reply":"这里有张纸","note":{"title":"纸条","blocks":[{"kind":"stamp"}]}}'}}]}
        client.post.side_effect=[bad,good]
        with patch("meowbot.model.httpx.Client") as ctor:
            ctor.return_value.__enter__.return_value=client
            self.turn(event="button")
        self.assertEqual(client.post.call_count,2)
        self.assertEqual(client.post.call_args.kwargs["json"]["response_format"],{"type":"json_object"})
    def test_bad_key_errors_are_visible_no_fake_live_reply(self):
        self.model.configure("not-a-real-key","test-model")
        client=MagicMock();client.post.return_value.status_code=401
        with patch("meowbot.model.httpx.Client") as ctor,self.web() as c:
            ctor.return_value.__enter__.return_value=client
            r=c.post("/api/turn",json={"request_id":"provider01","text":"你好"})
            self.assertEqual(r.status_code,502)
            self.assertNotIn("not-a-real-key",r.text)
        self.assertEqual(self.store.state()["messages"],[])
    def test_http_guard_and_health(self):
        with self.web() as c:
            self.assertEqual(c.get("/api/state").status_code,200)
            self.assertEqual(c.get("/api/state",headers={"host":"evil.test"}).status_code,403)
            self.assertEqual(c.post("/api/turn",headers={"origin":"https://foreign.test"}).status_code,403)
            self.assertEqual(c.post("/api/turn",headers={"x-meowbot":""}).status_code,403)
            self.assertEqual(c.put("/api/model",json={"key":"x"*301}).status_code,422)
            self.assertNotIn("x"*301,c.put("/api/model",json={"key":"x"*301}).text)
    def test_http_assets_and_memory_editor(self):
        with self.web() as c:
            self.assertEqual(c.get("/").status_code,200)
            for breed in ["tuxedo","silver","calico","blue","ginger"]:
                for pose in ["idle","greet","sleep","stretch"]:
                    r=c.get(f"/static/cats/{breed}-{pose}.webp")
                    self.assertEqual(Image.open(io.BytesIO(r.content)).size,(384,384))
            c.post("/api/memories",json={"text":"旧"})
            i=c.get("/api/state").json()["memories"][0]["id"]
            self.assertEqual(c.put(f"/api/memories/{i}",json={"text":"新"}).status_code,200)
            c.delete(f"/api/memories/{i}")
            self.assertEqual(c.get("/api/state").json()["memories"],[])
    def test_cli_contract(self):
        driver=TiMini();driver.exe=sys.executable;driver.target="X18 target"
        def run(argv,**kw):
            self.assertEqual(argv[:3],[sys.executable,"--bluetooth","X18 target"])
            self.assertEqual(Path(argv[3]).read_bytes(),b"bitmap")
            self.assertFalse(kw["shell"])
            self.assertNotIn("DEEPSEEK_API_KEY",kw["env"])
            return MagicMock(returncode=0)
        with patch("meowbot.device.subprocess.run",side_effect=run):
            self.assertEqual(driver.send(b"bitmap")[0],"submitted")
    def test_single_instance(self):
        a=Instance(Path(self.tmp.name)/"lock");b=Instance(a.path)
        a.acquire()
        try:
            with self.assertRaises(RuntimeError):b.acquire()
        finally:a.close()
        b.acquire();b.close()
    def test_dst_same_wall_time_same_event_key(self):
        p=self.profile(timezone="America/New_York",chat_times=["01:30"],quiet_start="00:00",quiet_end="00:00")
        a=datetime.fromisoformat("2026-11-01T01:30:00-04:00").timestamp()
        b=a+3600
        self.assertEqual(list(slots(a,p)),list(slots(b,p)))
    def test_model_key_never_persisted(self):
        with self.web() as c:
            c.put("/api/model",json={"key":"local-test-secret-unique","model":"stub"})
            self.assertNotIn("local-test-secret-unique",c.get("/api/state").text)
        for f in self.store.folder.iterdir():
            self.assertNotIn(b"local-test-secret-unique",f.read_bytes())
