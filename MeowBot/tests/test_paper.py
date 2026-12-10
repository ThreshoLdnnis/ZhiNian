"""A composed receipt keeps the edited contents separate from its transcript."""
import io
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import Mock, patch
from fastapi.testclient import TestClient
from PIL import Image

from meowbot.engine import Engine
from meowbot.model import Model
from meowbot.store import Store
from meowbot.types import Note
from meowbot.web import create_app


class PaperFlow(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        model = Model()
        model.configure("", "local")
        self.engine = Engine(Store(tmp.name),model,Mock(ready=True,target="test printer"))
        self.client = TestClient(create_app(engine=self.engine,workers=False),base_url="http://127.0.0.1:8765",
                                 headers={"X-MeowBot":"studio"})
        self.addCleanup(self.client.close)
        self.raw = "外壳 40%，改成 45%"
        self.note = {"title":"本周打样","blocks":[{"kind":"bar","text":"外壳","value":50}]}
        self.payload = {"request_id":"paper-test-01","raw":self.raw,"seconds":11,"source":"voice","note":self.note}

    def submit(self):
        result = self.client.post("/api/letters/compose",json=self.payload)
        result.raise_for_status()
        return result.json()["letter"]

    def test_edit_archive_and_print(self):
        lid = self.submit()
        base = "/api/letters/" + lid
        self.assertEqual(self.client.get(base+"/source").json(),{"raw":self.raw,"seconds":11})
        saved = self.client.get("/api/state").json()["letters"][0]
        self.assertEqual((saved["state"],saved["source_seconds"],saved["title"]),(None,11,"本周打样"))
        self.assertIn("50%",saved["body"])
        with Image.open(io.BytesIO(self.client.get(base+"/image").content)) as image:
            self.assertEqual((image.width,image.mode),(384,"1"))
        self.client.put(base+"/archive",json={"pinned":True,"favorite":True}).raise_for_status()
        for _ in range(2):
            self.assertEqual(self.client.post(base+"/print").json()["state"],"queued")
        with self.engine.store.db() as c:
            self.assertEqual(c.execute("SELECT COUNT(*) FROM jobs").fetchone()[0],1)

    def test_concurrent_save_and_conflicting_edit(self):
        with ThreadPoolExecutor(max_workers=2) as executor:
            self.assertEqual(len(set(executor.map(lambda _:self.submit(),range(2)))),1)
        self.payload["raw"]="不同原话"
        self.assertEqual(self.client.post("/api/letters/compose",json=self.payload).status_code,409)
        self.assertEqual(len(self.client.get("/api/state").json()["letters"]),1)

    def test_distill_has_no_side_effects(self):
        with patch.object(self.engine.model,"distill",return_value=Note(**self.note)) as distill:
            r=self.client.post("/api/letters/distill",json={"raw":self.raw})
            self.assertEqual(r.json()["blocks"][0]["value"],50)
            distill.assert_called_once_with(self.raw,[])
        self.assertFalse(self.client.get("/api/state").json()["letters"])
        self.assertNotEqual(self.client.post("/api/letters/distill",json={"raw":self.raw}).status_code,200)

    def test_invalid_and_voice_chat(self):
        self.payload["note"]["blocks"][0]["value"]=130
        self.assertEqual(self.client.post("/api/letters/compose",json=self.payload).status_code,422)
        self.assertFalse(self.client.get("/api/state").json()["letters"])
        msg={"event":"chat","text":"你好","request_id":"voice-chat-01","voice_seconds":12}
        self.client.post("/api/turn",json=msg).raise_for_status()
        lines=self.client.get("/api/state").json()["messages"]
        self.assertEqual(next(l for l in lines if l["role"]=="user")["voice_seconds"],12)
