import os
import subprocess
import tempfile
import time
import uuid
from pathlib import Path

from .clock import local, quiet, slots


class TiMini:
    """Explicit target only. No shell, raw firmware commands or nearby-device fallback."""
    def __init__(self):
        self.exe=os.environ.get("TIMINI_CLI","").strip().strip('"')
        self.target=os.environ.get("MEOWBOT_PRINTER","").strip()
        if not self.exe:
            root=Path(__file__).resolve().parents[1]/"drivers"
            matches=list(root.glob("*Command*Line*.exe"))
            self.exe=str(matches[0]) if len(matches)==1 else ""

    @property
    def ready(self):
        return bool(self.target and not self.target.startswith("-") and self.exe and Path(self.exe).is_file())

    def send(self, png):
        with tempfile.TemporaryDirectory(prefix="meowbot-print-") as tmp:
            path=Path(tmp)/"letter.png"
            path.write_bytes(png)
            try:
                p=subprocess.run([self.exe,"--bluetooth",self.target,str(path)],shell=False,
                    stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                    timeout=65,env={k:v for k,v in os.environ.items() if k not in {"DEEPSEEK_API_KEY","OPENAI_API_KEY"}}|{"TIMINIPRINT_NO_UPDATE_CHECK":"1"})
            except (FileNotFoundError, PermissionError):
                return "failed","驱动未能启动，请检查 CLI 文件"
            except (subprocess.TimeoutExpired,OSError):
                return "unknown","发送中断，纸张状态不明，请查看设备"
        if p.returncode:
            return "unknown","驱动未成功退出，可能已部分出纸，请查看设备"
        return "submitted","驱动已接受，等待用户确认出纸"


def quota(c, profile, now):
    dt=local(now,profile)
    start=dt.replace(hour=0,minute=0,second=0,microsecond=0).timestamp()
    return c.execute("SELECT COUNT(*) FROM jobs WHERE source='auto_paper' AND created BETWEEN ? AND ? AND state NOT IN ('expired','failed')",(start,now)).fetchone()[0] < profile.paper_limit


def queue(c, store, driver, letter, source, now, slot=None):
    row=c.execute("SELECT id,state FROM jobs WHERE letter=?",(letter,)).fetchone()
    if row:
        return row["state"]
    if not driver.ready:
        return "digital"
    job=uuid.uuid4().hex
    c.execute("INSERT INTO jobs VALUES (?,?,?,?,?,?,?,?)",(job,letter,"queued",source,"等待驱动",driver.target,now,now))
    if source=="auto_paper" and slot:
        c.execute("INSERT INTO auto_dispatch_slots VALUES (?,?)",(job,slot))
    store.audit(c,letter,"print.queue","queued",now)
    return "queued"


class Dispatcher:
    def __init__(self,store,driver,clock=time.time):
        self.store,self.driver,self.clock=store,driver,clock

    def recover(self):
        with self.store.db(True) as c:
            c.execute("UPDATE jobs SET state='unknown',detail='发送期间程序退出，请查看设备',updated=? WHERE state='sending'",(self.clock(),))

    def once(self):
        now=self.clock()
        with self.store.db(True) as c:
            r=c.execute("SELECT j.*,l.png FROM jobs j JOIN letters l ON l.id=j.letter WHERE j.state='queued' ORDER BY j.created LIMIT 1").fetchone()
            if not r:
                return False
            p=self.store.profile(c)
            state,reason="sending","正在发送"
            if now-r["created"]>300:
                state,reason="expired","等待超过五分钟，已保留电子版"
            elif r["source"]=="auto_paper":
                dt=local(now,p)
                daily=c.execute("SELECT COUNT(*) FROM jobs WHERE source='auto_paper' AND state IN ('sending','submitted','confirmed','unknown') AND created BETWEEN ? AND ?",(dt.replace(hour=0,minute=0,second=0,microsecond=0).timestamp(),now)).fetchone()[0]
                paused=c.execute("SELECT 1 FROM pauses WHERE until>?",(now,)).fetchone()
                bound=c.execute("SELECT slot FROM auto_dispatch_slots WHERE job=?", (r["id"],)).fetchone()
                # Pre-0.2 queues lack a slot. Preserve the digital copy for manual printing.
                active=bound is not None and ("auto_paper",bound[0]) in set(slots(now,p))
                if paused or quiet(now,p) or daily>=p.paper_limit or not active:
                    state,reason="expired","当前时段或自动用纸设置已变化，电子版已保留"
            if state=="sending" and (not self.driver.ready or r["target"]!=self.driver.target):
                state,reason="failed","已绑定的打印机配置不可用"
            c.execute("UPDATE jobs SET state=?,detail=?,updated=? WHERE id=?",(state,reason,now,r["id"]))
        if state=="sending":
            try:
                state,reason=self.driver.send(r["png"])
            except Exception:
                state,reason="unknown","驱动连接中断，请查看设备"
            with self.store.db(True) as c:
                c.execute("UPDATE jobs SET state=?,detail=?,updated=? WHERE id=?",(state,reason,self.clock(),r["id"]))
                self.store.audit(c,r["letter"],"print.send",state)
        return True

