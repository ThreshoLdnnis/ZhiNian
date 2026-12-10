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

    def test_shell_to_memory_note_and_print(self):
        msg={"text":"记住：我喜欢短笺","event":"chat","request_id":"native-memory-1"}
        self.client.post("/api/turn",json=msg).raise_for_status()
        req={"text":"进度：外壳 30%、程序 70%","event":"letter","request_id":"native-note-1"}
        note=self.client.post("/api/turn",json=req).json()
        self.assertEqual(note,self.client.post("/api/turn",json=req).json())
        base="/api/letters/"+note["letter"]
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
