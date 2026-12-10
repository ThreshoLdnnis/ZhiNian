"""Exercise the installed server over TCP, with isolated data and an instrumented CLI."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path


class WorkstationProcess(unittest.TestCase):
    def test_real_http_queue_process_and_restart(self):
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp)
            with socket.socket() as sock:
                sock.bind(("127.0.0.1",0))
                port=sock.getsockname()[1]
            url=f"http://127.0.0.1:{port}"
            env=dict(os.environ, MEOWBOT_DATA=str(base/"db"),MEOWBOT_SERIAL="",DEEPSEEK_API_KEY="",TIMINI_CLI="",MEOWBOT_PRINTER="")
            if os.name!="nt":
                fake=base/"instrumented-cli"
                fake.write_text("#!"+sys.executable+"\nimport sys,os\nfrom pathlib import Path\nassert sys.argv[1:3]==['--bluetooth','instrument-only']\nassert Path(sys.argv[3]).read_bytes().startswith(b'\\x89PNG')\nwith open(os.environ['PROBE_OUT'],'a') as f: f.write('accepted\\n')\n")
                fake.chmod(0o700)
                env.update(TIMINI_CLI=str(fake),MEOWBOT_PRINTER="instrument-only",PROBE_OUT=str(base/"sent"))
            def call(path,body=None):
                data=json.dumps(body).encode() if body is not None else None
                req=urllib.request.Request(url+path,data=data,headers={"X-MeowBot":"studio","Content-Type":"application/json"})
                with urllib.request.urlopen(req,timeout=4) as r:
                    return r.read()
            def start():
                process=subprocess.Popen([sys.executable,"run.py","--no-browser","--port",str(port)],
                    cwd=Path(__file__).resolve().parents[1],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                for _ in range(100):
                    try:
                        call("/api/state")
                        return process
                    except OSError:
                        if process.poll() is not None:
                            self.fail("MeowBot server exited during startup")
                        time.sleep(.08)
                process.kill();process.wait()
                self.fail("Startup timed out")
            def stop(process):
                process.terminate()
                try:process.wait(8)
                except subprocess.TimeoutExpired:process.kill();process.wait()
            proc=start()
            try:
                self.assertIn("Dearbit",call("/").decode())
                call("/api/turn",{"request_id":"processmem","text":"记住：测试色是蓝色"})
                data={"request_id":"processbtn","event":"button"}
                made=json.loads(call("/api/turn",data))
                self.assertTrue(call("/api/letters/"+made["letter"]+"/image").startswith(b"\x89PNG"))
                if os.name!="nt":
                    for _ in range(80):
                        state=json.loads(call("/api/state"))
                        if state["letters"][0]["state"]=="submitted":break
                        time.sleep(.1)
                    self.assertEqual(state["letters"][0]["state"],"submitted")
                else:
                    self.assertEqual(made["state"],"digital")
            finally:
                stop(proc)
            proc=start()
            try:
                self.assertEqual(json.loads(call("/api/turn",data)),made)
                state=json.loads(call("/api/state"))
                self.assertEqual(len(state["letters"]),1)
                self.assertEqual(state["memories"][0]["text"],"测试色是蓝色")
                if os.name!="nt":
                    self.assertEqual((base/"sent").read_text().splitlines(),["accepted"])
            finally:
                stop(proc)
