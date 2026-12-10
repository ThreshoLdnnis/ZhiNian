"""Integration contract for the 0.3.1 desk, using a private temporary store."""
import io
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from meowbot.engine import Engine
from meowbot.model import Model
from meowbot.store import Store
from meowbot.web import create_app


class OfflinePrinter:
    ready = False
    target = ""


class DeskTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.client = self.open()

    def open(self):
        model = Model()
        model.configure("", "deepseek-flash")
        engine = Engine(Store(self.directory.name), model, OfflinePrinter())
        cli = TestClient(create_app(engine=engine, workers=False), base_url="http://127.0.0.1:8765",
                         headers={"X-MeowBot": "studio"})
        self.addCleanup(cli.close)
        return cli

    def turn(self, event, text, key):
        resp = self.client.post("/api/turn", json={"event": event, "text": text, "request_id": key})
        self.assertEqual(resp.status_code, 200, resp.text)
        return resp.json()

    def test_station_ui_preserves_home_and_inbox_navigation(self):
        root = self.client.get("/desk/")
        self.assertEqual(root.status_code, 200)
        self.assertIn('data-runtime="station"', root.text)
        for script in ("agent.js", "app.js", "pocket.js", "persona-lines.js"):
            self.assertEqual(self.client.get("/desk/" + script).status_code, 200)
        js = self.client.get("/desk/app.js").text
        self.assertNotIn("latestSlot", js)
        self.assertNotIn("最近一封", js)
        self.assertIn("openLetter(letter.id)", js)
        self.assertIn("renderLettersShell()", js)
        self.assertEqual(self.client.get("/desk/assets/cats/cow-sit.png").status_code, 200)

    def test_memory_recalled_after_restart_and_reminder_can_be_cancelled(self):
        self.turn("chat", "记住：我下午只喝无糖茶", "remember001")
        self.client = self.open()
        self.assertIn("我下午只喝无糖茶", self.turn("chat", "你记得什么", "remember002")["reply"])
        self.turn("chat", "十分钟后提醒我喝水", "reminder001")
        pending = self.client.get("/api/state").json()["reminders"]
        self.assertEqual([r["text"] for r in pending], ["喝水"])
        self.assertEqual(self.client.delete("/api/reminders/" + str(pending[0]["id"])).status_code, 200)
        self.assertEqual(self.client.get("/api/state").json()["reminders"], [])

    def test_receipt_is_replay_safe_and_no_printer_is_reported(self):
        input_text = "进度：外壳 30%、程序 70%"
        first = self.turn("letter", input_text, "receipt001")
        self.assertEqual(first, self.turn("letter", input_text, "receipt001"))
        state = self.client.get("/api/state").json()
        self.assertFalse(state["device"]["ready"])
        self.assertEqual(len(state["letters"]), 1)
        letter = state["letters"][0]
        self.assertEqual((letter["title"], letter["state"]), ("进度手记", None))
        response = self.client.get("/api/letters/" + first["letter"] + "/image")
        with Image.open(io.BytesIO(response.content)) as image:
            self.assertEqual((image.format, image.mode, image.width), ("PNG", "1", 384))
        self.assertEqual(self.client.post("/api/letters/" + first["letter"] + "/print").status_code, 409)

    def test_index_and_atomic_pin_survive_reopen(self):
        a=self.turn("letter","进度：外壳 30%、程序 70%","archive-test-01")["letter"]
        b=self.turn("letter","清单：寄信、薄荷","archive-test-02")["letter"]
        def mark(lid, **flags):
            return self.client.put(f"/api/letters/{lid}/archive",json=flags)
        mark(a,favorite=True,pinned=True).raise_for_status()
        mark(b,pinned=True).raise_for_status()
        mark(b,pinned=True).raise_for_status()
        self.client=self.open()
        notes={l["id"]:l for l in self.client.get("/api/state?full_archive=true").json()["letters"]}
        self.assertTrue(notes[a]["favorite"])
        self.assertFalse(notes[a]["pinned"])
        self.assertTrue(notes[b]["pinned"])
        self.assertFalse(notes[b]["favorite"])
        self.assertIn("程序 70%",notes[a]["body"])
        self.assertIn("薄荷",notes[b]["body"])
        mark(b,pinned=False).raise_for_status()
        self.assertFalse(any(l["pinned"] for l in self.client.get("/api/state").json()["letters"]))
        self.assertEqual(mark(a).status_code,422)
        self.assertEqual(mark("missing",pinned=True).status_code,404)

    def test_pre_archive_letters_remain_searchable_by_title_beyond_80(self):
        store=Store(self.directory.name)
        with store.db(True) as c:
            c.executemany("INSERT INTO letters VALUES (?,?,?,?,?)",[(str(i),"历史纸条"+str(i),b"png","letter",i) for i in range(90)])
        self.assertEqual(len(store.state()["letters"]),80)
        store.mark_letter("0",True,True)
        old=self.client.get("/api/state?full_archive=true").json()["letters"][-1]
        self.assertEqual((old["title"],old["body"],old["favorite"],old["pinned"]),("历史纸条0","",True,True))
