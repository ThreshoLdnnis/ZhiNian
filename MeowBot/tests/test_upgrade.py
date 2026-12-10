import io
import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from PIL import Image

from meowbot import persona
from meowbot.clock import slots
from meowbot.device import Dispatcher
from meowbot.engine import Engine
from meowbot.integrations import email_note
from meowbot.model import Model, ModelError
from meowbot.render import break_lines, font, receipt
from meowbot.store import Store
from meowbot.types import Block, Note, Profile
from meowbot.web import create_app
from tools.codex_notify import event_data


class Upgrade(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path=Path(folder.name)
        self.now=datetime.fromisoformat("2026-12-09T12:22:00+08:00").timestamp()
        self.store=Store(self.path)
        self.model=Model()
        self.model.configure("","offline")
        self.driver=Mock(ready=True,target="test")
        self.driver.send.return_value=("submitted","fixture")
        self.engine=Engine(self.store,self.model,self.driver,lambda:self.now)
        self.client=TestClient(create_app(engine=self.engine,workers=False),base_url="http://127.0.0.1:8765",headers={"X-MeowBot":"studio"})
        self.addCleanup(self.client.close)
        self.seq=0

    def turn(self,text):
        self.seq+=1
        return self.engine.turn(str(self.seq),"chat",text)["reply"]

    def set_times(self,*times):
        p=Profile(paper_times=list(times),paper_limit=4)
        self.client.put("/api/profile",json=p.model_dump()).raise_for_status()
        return p

    def test_unknown_recall_with_full_book(self):
        self.turn("记住：我喜欢短便笺")
        self.assertIn("还没有",self.turn("你还记得我的车牌号吗？"))
        self.assertIn("还没有",self.turn("你还记得我喜欢的电影吗？"))
        self.assertIn("短便笺",self.turn("你还记得我的便笺吗？"))

    def test_correct_merge_reopen_forget(self):
        self.turn("记住：我用 A5 纸");self.turn("记住：我用 A6 纸")
        self.turn("你记得我的 A5 纸吗？")
        self.assertIn("A6",self.turn("把记忆「我用 A5 纸」改成「我用 A6 纸」"))
        reopened=Store(self.path)
        with reopened.db() as c:
            self.assertEqual(reopened.context(c,"A5"),([],[]))
            self.assertEqual(reopened.context(c,"A6")[1],["我用 A6 纸"])
        self.turn("忘记：我用 A6 纸")
        self.assertIn("还没有",self.turn("还记得 A6 吗？"))

    def test_voice_samples_and_sensor_boundary(self):
        replies=[]
        for voice in persona.VOICES:
            p=Profile(voice=voice)
            d=persona.local_reply(p,"chat","外壳终于合上了",[],[])
            self.assertIn(d.reply,persona.system(p))
            replies.append(d.reply)
        self.assertEqual(len(set(replies)),3)
        self.assertIn("告诉我",self.turn("你看到我桌上放了几支笔？"))

    def test_native_roles_and_unsupported_model_percentage(self):
        self.model.configure("fixture","fixture")
        response=Mock(status_code=200)
        response.json.return_value={"choices":[{"message":{"content":json.dumps({"reply":"好了","note":{"title":"进度","blocks":[{"kind":"bar","text":"外壳","value":71}]}})}}]}
        with patch("meowbot.model.httpx.Client") as ct:
            sink=ct.return_value.__enter__.return_value
            sink.post.return_value=response
            with self.assertRaises(ModelError):
                self.model.decide(Profile(),"letter","外壳 12%",[{"role":"user","text":"你好"},{"role":"assistant","text":"在呢"}],[],"now")
            msg=sink.post.call_args.kwargs["json"]["messages"]
            self.assertEqual([m["role"] for m in msg[:4]],["system","user","assistant","user"])
            self.assertEqual(sink.post.call_count,2)

    def test_percent_layout_and_invalid_input_fallback(self):
        def note(body):
            return self.model.decide(Profile(),"letter",body,[],[],"")
        blocks=note("进度：外壳 30%、程序 70%").note.blocks
        self.assertEqual([(b.text,b.value) for b in blocks],[("外壳",30),("程序",70)])
        for v in ("1000%","-3%","12.5%","尚未评估"):
            self.assertFalse(any(b.kind=="bar" for b in note("进度：外壳 "+v).note.blocks))
        self.assertFalse(any(b.kind=="bar" for b in note("进度：30%").note.blocks))

    def test_two_column_wrap_is_bounded(self):
        line="试样Test"*12
        self.assertTrue(all(font(20).getlength(s)<=150 for s in break_lines(line,font(20),150)))
        d=self.model.decide(Profile(),"letter","对照：主控=ESP32-C3、机芯=X18",[],[],"")
        self.assertEqual(d.note.blocks[0].right,"ESP32-C3")
        png=Image.open(io.BytesIO(receipt(Note(title="对照",blocks=[Block(kind="pair",text=line,right=line)]),"鱼鱼")))
        self.assertEqual((png.mode,png.width),("1",384))
        with self.assertRaises(ValueError):
            Block(kind="pair",text="主控")

    def test_wake_coalesces_and_restarts_once(self):
        p=self.set_times("12:20","12:21")
        self.assertEqual(len(list(slots(self.now,p))),1)
        self.engine.auto_tick();self.engine.auto_tick()
        dispatch=Dispatcher(self.store,self.driver,lambda:self.now)
        dispatch.once();dispatch.once()
        self.assertEqual(self.driver.send.call_count,1)
        self.assertEqual(len(self.store.state()["letters"]),1)

    def test_withdraw_specific_slot_preserves_letter(self):
        self.set_times("12:20");self.engine.auto_tick()
        self.set_times("12:22")
        Dispatcher(self.store,self.driver,lambda:self.now).once()
        self.driver.send.assert_not_called()
        self.assertEqual(self.store.state()["letters"][0]["state"],"expired")

    def test_legacy_queue_with_no_slot_is_kept_as_digital_copy(self):
        self.set_times("12:20");self.engine.auto_tick()
        with self.store.db(True) as c:
            c.execute("DELETE FROM auto_dispatch_slots")
            c.execute("DROP TABLE auto_dispatch_slots")
            c.execute("DROP TABLE workstation")
        upgraded=Store(self.path)
        Dispatcher(upgraded,self.driver,lambda:self.now).once()
        self.assertEqual(upgraded.state()["letters"][0]["state"],"expired")
        self.driver.send.assert_not_called()

    def test_calendar_uid_fold_escape_and_timezone(self):
        self.turn("半小时后提醒我"+"样机资料，中文"*15+"a,b;c")
        def download():
            r=self.client.get("/api/reminders.ics");r.raise_for_status()
            self.assertTrue(all(len(line)<=75 for line in r.content.split(b"\r\n")))
            return r.content.replace(b"\r\n ",b"").decode("utf-8")
        one=download()
        self.assertIn("DTSTART:20261209T045200Z",one)
        self.assertIn(r"a\,b\;c",one)
        self.assertIn("BEGIN:VALARM",one)
        self.assertEqual(one,download())
        self.client.delete("/api/reminders/1").raise_for_status()
        self.assertNotIn("BEGIN:VEVENT",download())

    def test_email_import_is_local_and_idempotent(self):
        raw=b"From: test@example.org\r\nSubject: Paper\r\n\r\nBuy a roll."
        with patch.object(self.model,"decide",side_effect=AssertionError):
            a=self.client.post("/api/import/mail",content=raw)
            b=self.client.post("/api/import/mail",content=raw)
        self.assertEqual(a.status_code,200);self.assertEqual(a.json(),b.json())
        self.assertEqual(self.store.state()["messages"],[])
        self.assertEqual(self.store.state()["letters"][0]["state"],None)
        self.driver.send.assert_not_called()
        img=self.client.get("/api/letters/"+a.json()["letter"]+"/image")
        self.assertEqual(Image.open(io.BytesIO(img.content)).width,384)

    def test_empty_html_attachment_and_size_limits(self):
        for data in (b"garbage",b"Subject: hi\nContent-Type:text/html\n\n<script>script()</script>",
                     b"Subject: file\nContent-Disposition: attachment\n\nprivate",b"a"*25000):
            with self.assertRaises(ValueError):
                email_note(data)

    def test_codex_minimizes_notification_and_replays(self):
        event={"type":"agent-turn-complete","thread-id":"abc","turn-id":"4","input-messages":["private"],
               "cwd":"/private/work","last-assistant-message":"revised"}
        data=event_data(event)
        self.assertEqual(data["summary"],"")
        self.assertNotIn("private",json.dumps(data))
        self.assertEqual(event_data(event,True)["summary"],"revised")
        a=self.client.post("/api/import/codex",json=data);b=self.client.post("/api/import/codex",json=data)
        self.assertEqual(a.status_code,200);self.assertEqual(a.json(),b.json())
        self.assertEqual(len(self.store.state()["letters"]),1)
        self.driver.send.assert_not_called()
        self.assertIsNone(event_data({"type":"other"}))
        with self.assertRaises(ValueError):
            event_data({"type":"agent-turn-complete"})

    def test_mail_and_calendar_reachable_from_studio(self):
        page=self.client.get("/").text
        for hook in ('id="mail-select"','id="mail-file"','href="/api/reminders.ics"'):
            self.assertIn(hook,page)
