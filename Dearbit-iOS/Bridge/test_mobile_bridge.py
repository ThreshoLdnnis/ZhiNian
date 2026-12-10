"""Integration with the bundled contract of MeowBot 0.2. Set PYTHONPATH to that release."""
import io
import tempfile
import unittest
from unittest.mock import Mock, patch

import httpx
from fastapi.testclient import TestClient
from PIL import Image
from mobile_bridge import bridge
from meowbot.engine import Engine
from meowbot.model import Model
from meowbot.store import Store
from meowbot.web import create_app


class NativeGateway(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.key="test-only-token"
        m=Model();m.configure("","local")
        self.engine=Engine(Store(tmp.name),m,Mock(ready=True,target="fixture"))
        upstream=httpx.ASGITransport(app=create_app(engine=self.engine,workers=False))
        self.client=TestClient(bridge(self.key,upstream),headers={"Authorization":"Bearer "+self.key})
        self.addCleanup(self.client.close)

    def test_edited_voice_note_through_gateway(self):
        raw="外壳从四十改到四十五"
        payload={"raw":raw,"source":"voice","seconds":11,"request_id":"gateway-paper-01",
                 "note":{"title":"打样","blocks":[{"kind":"bar","text":"外壳","value":50}]}}
        saved=self.client.post("/api/letters/compose",json=payload)
        saved.raise_for_status()
        base="/api/letters/"+saved.json()["letter"]
        self.assertEqual(self.client.get(base+"/source").json(),{"raw":raw,"seconds":11})
        self.assertIn("50%",self.client.get("/api/state").json()["letters"][0]["body"])
        self.assertEqual(self.client.get(base+"/source",headers={"Authorization":"Bearer invalid"}).status_code,401)
        self.assertNotEqual(self.client.post("/api/letters/distill",json={"raw":raw}).status_code,403)

    def test_shell_to_memory_note_and_print(self):
        msg={"text":"记住：我喜欢短笺","event":"chat","request_id":"native-memory-1"}
        self.client.post("/api/turn",json=msg).raise_for_status()
        req={"text":"进度：外壳 30%、程序 70%","event":"letter","request_id":"native-note-1"}
        note=self.client.post("/api/turn",json=req).json()
        self.assertEqual(note,self.client.post("/api/turn",json=req).json())
        base="/api/letters/"+note["letter"]
        self.client.put(base+"/archive",json={"favorite":True,"pinned":True}).raise_for_status()
        saved=self.client.get("/api/state").json()["letters"][0]
        self.assertTrue(saved["pinned"] and saved["favorite"])
        self.assertIn("程序 70%",saved["body"])
        png=self.client.get(base+"/image")
        self.assertEqual(Image.open(io.BytesIO(png.content)).width,384)
        for _ in range(2):
            self.assertEqual(self.client.post(base+"/print").json()["state"],"queued")
        state=self.client.get("/api/state").json()
        self.assertEqual(len(state["letters"]),1)
        self.assertEqual(state["memories"][0]["text"],"我喜欢短笺")
        self.assertEqual(self.client.post("/api/jobs/"+state["letters"][0]["job"]+"/confirm").status_code,409)

    def test_actor_profile_and_remote_guard(self):
        p=self.client.get("/api/state").json()["profile"]
        p.update(breed="ginger", chat_times=["12:15"],paper_limit=1)
        self.client.put("/api/profile",json=p).raise_for_status()
        self.assertEqual(self.client.get("/api/state").json()["profile"],p)
        for target in ["/api/model","/api/import/mail","/api/letters/../../api/model"]:
            self.assertNotEqual(self.client.put(target,json={}).status_code,200)
        self.assertEqual(self.client.get("/api/state",headers={"Authorization":"Bearer wrong"}).status_code,401)
        self.assertEqual(self.client.get("/api/state",headers={"Origin":"https://unrelated.test"}).status_code,403)
        self.assertEqual(self.client.post("/api/turn",content=b"x"*32769).status_code,413)

    def test_pc_unavailable_and_device_unknown(self):
        def down(request):raise httpx.ConnectError("offline")
        with TestClient(bridge(self.key,httpx.MockTransport(down))) as client:
            self.assertEqual(client.get("/api/state",headers={"Authorization":"Bearer "+self.key}).status_code,502)
