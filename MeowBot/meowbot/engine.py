import hashlib
import json
import re
import threading
import time
import uuid
from datetime import timedelta
from contextlib import nullcontext

from .clock import due_timestamp, local, natural_reminder, quiet, slots
from .device import queue, quota
from .render import receipt
from .persona import review
from .store import Store
from .types import Decision, Profile, Suggestion


class Conflict(ValueError):
    pass


PAUSE_COMMANDS={"今天别打扰我","今天先安静","今天别再来找我","今天先别打扰我"}


def fingerprint(*parts):
    return hashlib.sha256(json.dumps(parts,ensure_ascii=False).encode()).hexdigest()


class Engine:
    """One conversation owner per process. SQLite owns atomic effects and replay keys."""
    def __init__(self, store, model, driver, clock=time.time):
        self.store,self.model,self.driver,self.clock=store,model,driver,clock
        self.turn_lock=threading.RLock()

    @staticmethod
    def cached(c,key,sig):
        row=c.execute("SELECT signature,response FROM events WHERE key=?",(key,)).fetchone()
        if row:
            if row[0]!=sig:
                raise Conflict("同一个请求编号已用于不同内容")
            return json.loads(row[1])
        return None

    def turn(self,key,event,text="",voice_seconds=0):
        text=text.strip()
        sig=fingerprint(event,text,voice_seconds) if voice_seconds else fingerprint(event,text)
        urgent=event=="chat" and text.rstrip("。！! ") in PAUSE_COMMANDS
        with nullcontext() if urgent else self.turn_lock:
            now=self.clock()
            with self.store.db() as c:
                existing=self.cached(c,key,sig)
                if existing is not None:
                    return existing
                p=self.store.profile(c)
                history,memories=self.store.context(c,text)
            if event=="chat" and not text:
                raise ValueError("消息不能为空")
            if event=="task_done" and not text:
                raise ValueError("请提供任务完成摘要")
            raw_event=event
            # Explicit local commands take precedence over generative interpretation.
            with self.store.db(True) as c:
                existing=self.cached(c,key,sig)
                if existing is not None:
                    return existing
                found=self.command(c,text,p,now) if event=="chat" else None
                if found is not None:
                    self.store.say(c,"user",text,"tool",now,voice_seconds)
                    self.store.say(c,"assistant",found,"tool",now)
                    return self.finish(c,key,sig,{"reply":found,"state":"done"},now,"tool")
            if event=="chat" and re.match(r"^(?:请帮我|帮我|请|给我)?打印(?!机|纸多少钱|功能|设置)",text) and not re.search(r"[?？]|吗[。！]?$",text):
                event="letter"
            auto=event.startswith("auto_")
            with self.store.db() as c:
                if auto and not self.eligible(c,event,key,p,now):
                    with self.store.db(True) as w:
                        return self.finish(w,key,sig,{"state":"skipped"},now,"policy")
            result=review(self.model.decide(p,event,text,history,memories,local(now,p).isoformat(timespec="minutes")),event,history)
            png=None
            if result.note and event in ("letter","button","task_done","auto_paper") and not (auto and result.skip):
                png=receipt(result.note,p.name)
            with self.store.db(True) as c:
                now=self.clock()
                if auto and (result.skip or not self.eligible(c,event,key,self.store.profile(c),now)):
                    return self.finish(c,key,sig,{"state":"skipped"},now,"policy")
                response={"reply":result.reply,"state":"digital"}
                if raw_event=="chat" or (raw_event=="letter" and text):
                    self.store.say(c,"user",text,raw_event,now,voice_seconds)
                if result.suggestion and event=="chat":
                    self.propose(c,result.suggestion,response,now)
                if png:
                    lid=uuid.uuid4().hex
                    c.execute("INSERT INTO letters VALUES (?,?,?,?,?)",(lid,result.note.title,png,event,now))
                    self.store.index_note(c,lid,result.note)
                    response["letter"]=lid
                    if event in ("button","auto_paper") or (event=="letter" and raw_event=="chat"):
                        response["state"]=queue(c,self.store,self.driver,lid,event,now,slot=key if event=="auto_paper" else None)
                self.store.say(c,"assistant",response["reply"],event,now)
                return self.finish(c,key,sig,response,now,event)

    @staticmethod
    def eligible(c,event,key,profile,now):
        if c.execute("SELECT 1 FROM pauses WHERE until>?",(now,)).fetchone():
            return False
        if (event,key) not in set(slots(now,profile)):
            return False
        return event!="auto_paper" or quota(c,profile,now)

    def finish(self,c,key,sig,response,now,action):
        c.execute("INSERT INTO events VALUES (?,?,?,?)",(key,sig,json.dumps(response,ensure_ascii=False),now))
        self.store.audit(c,key,action,response["state"],now)
        return response

    def command(self,c,text,profile,now):
        if text.rstrip("。！! ") in PAUSE_COMMANDS:
            end=(local(now,profile)+timedelta(days=1)).replace(hour=0,minute=0,second=0,microsecond=0).timestamp()
            c.execute("INSERT OR REPLACE INTO pauses VALUES (1,?)",(end,))
            return "好，今天的主动聊天和递纸条都暂停了。你留的提醒还在。"
        if text.rstrip("。！! ")=="恢复主动互动":
            c.execute("DELETE FROM pauses")
            return "好，主动互动恢复到你设置的时间。"
        remember=re.fullmatch(r"(?:请|帮我)?(?:记住|记一下|记下)[：:,，\s]+(.{1,180})",text,re.S)
        forget=re.fullmatch(r"(?:请|帮我)?(?:忘记|忘掉|删除记忆)[：:,，\s]+(.{1,180})",text,re.S)
        change=re.fullmatch(r"把记忆[「“](.{1,180}?)[」”]改成[「“](.{1,180}?)[」”][。]?",text,re.S)
        if change:
            old,new=(v.strip() for v in change.groups())
            if not new:
                raise ValueError("新记忆不能为空")
            row=c.execute("SELECT id FROM memories WHERE text=?",(old,)).fetchone()
            if not row:
                return "记忆本里没有这句原话。你可以在设置里点开它修改。"
            if old!=new:
                c.execute("DELETE FROM memories WHERE id=?",(row[0],))
                self.store.remember(c,new,now)
                self.store.wipe_context(c)
            return "改好了。现在记的是："+new
        if remember:
            self.store.remember(c,remember[1].strip(),now)
            return "记在记忆本里了。你随时可以打开它改掉这条。"
        if forget:
            deleted=c.execute("DELETE FROM memories WHERE text=?",(forget[1].strip(),)).rowcount
            if deleted:
                self.store.wipe_context(c)
            return "已经从记忆本移除了。" if deleted else "没有找到完全相同的记忆。可以打开记忆本选中那一条。"
        if text in ("你记得什么","你记住了什么","我的记忆","你记得什么？"):
            entries=[r[0] for r in c.execute("SELECT text FROM memories ORDER BY updated DESC LIMIT 6")]
            return "你留给我的记忆：\n"+" \n".join(entries) if entries else "记忆本还是空的。有什么想让我记住的，可以说“记住：……” 。"
        alarm=natural_reminder(text,now,profile)
        if alarm:
            body,due=alarm
            self.add_alarm(c,body,due)
            return f"提醒已设好。{local(due,profile):%m月%d日 %H:%M}，{body}。"
        return None

    @staticmethod
    def add_alarm(c,body,due):
        if c.execute("SELECT COUNT(*) FROM reminders WHERE status='pending'").fetchone()[0]>=100:
            raise ValueError("待办提醒已满，请先整理")
        c.execute("INSERT INTO reminders(text,due,status) VALUES (?,?,'pending')",(body,due))

    def propose(self,c,suggestion,response,now):
        if suggestion.kind=="remind":
            try:
                due_timestamp(suggestion.due or "",now)
            except ValueError:
                response["reply"]="准备在哪一天、几点提醒你？"
                return
        ident=uuid.uuid4().hex
        c.execute("INSERT INTO suggestions VALUES (?,?,'pending')",(ident,suggestion.model_dump_json()))
        response.update(suggestion=ident,reply="我把这条拟好了。看看下面的内容和时间，合适就点「同意」。" if suggestion.kind=="remind" else "这条要存进记忆本吗？你可以先看看我理解得对不对。")

    def resolve(self,ident,accept):
        with self.turn_lock,self.store.db(True) as c:
            row=c.execute("SELECT * FROM suggestions WHERE id=?",(ident,)).fetchone()
            if not row:
                raise KeyError("找不到这条建议")
            if row["status"]!="pending":
                return
            suggestion=Suggestion.model_validate_json(row["payload"])
            if accept:
                if suggestion.kind=="remember":
                    self.store.remember(c,suggestion.text,self.clock())
                else:
                    self.add_alarm(c,suggestion.text,due_timestamp(suggestion.due or "",self.clock()))
            c.execute("UPDATE suggestions SET status=? WHERE id=?",("accepted" if accept else "dismissed",ident))
            self.store.audit(c,ident,"suggestion", "accepted" if accept else "dismissed")

    def reminder_tick(self):
        now=self.clock()
        with self.store.db(True) as c:
            profile=self.store.profile(c)
            if quiet(now,profile):
                return
            for r in c.execute("SELECT * FROM reminders WHERE status='pending' AND due<=? ORDER BY due LIMIT 20",(now,)).fetchall():
                self.store.say(c,"assistant","你留的提醒 · "+r["text"],"reminder",now)
                c.execute("UPDATE reminders SET status='delivered' WHERE id=?",(r["id"],))
                self.store.audit(c,str(r["id"]),"reminder.deliver","inbox",now)

    def auto_tick(self):
        with self.store.db() as c:
            p=self.store.profile(c)
        for event,key in slots(self.clock(),p):
            self.turn(key,event)

    def import_note(self,source,ident,note,origin=None):
        key=source+"-"+ident
        sig=fingerprint(source,note.model_dump(),origin) if origin else fingerprint(source,note.model_dump())
        with self.store.db(True) as c:
            existing=self.cached(c,key,sig)
            if existing is not None:
                return existing
            now=self.clock()
            png=receipt(note,self.store.profile(c).name)
            lid=uuid.uuid4().hex
            c.execute("INSERT INTO letters VALUES (?,?,?,?,?)",(lid,note.title,png,source,now))
            self.store.index_note(c,lid,note)
            if origin:
                c.execute("INSERT INTO letter_origins VALUES (?,?,?)",(lid,*origin))
            return self.finish(c,key,sig,{"letter":lid,"state":"digital"},now,source)

    def manual_print(self,lid):
        with self.store.db(True) as c:
            if not c.execute("SELECT 1 FROM letters WHERE id=?",(lid,)).fetchone():
                raise KeyError("找不到纸条")
            if not self.driver.ready:
                raise Conflict("小票已保存。请先在启动菜单绑定打印机。")
            return queue(c,self.store,self.driver,lid,"manual",self.clock())

    def resolve_job(self,jid,action,expected_attempt=None):
        with self.store.db(True) as c:
            r=c.execute("SELECT * FROM jobs WHERE id=?",(jid,)).fetchone()
            if not r:
                raise KeyError("找不到任务")
            saved=c.execute("SELECT attempt FROM print_retries WHERE job=?",(jid,)).fetchone()
            attempt=saved[0] if saved else 1
            if expected_attempt is not None and expected_attempt!=attempt:
                raise Conflict("任务已更新，请查看最新发送状态")
            if action=="confirm" and r["state"] in ("submitted","unknown","confirmed"):
                state,reason="confirmed","用户已确认看到出纸"
            elif action=="retry" and r["state"] in ("failed","expired","unknown","submitted","confirmed"):
                if not self.driver.ready or self.driver.target!=r["target"]:
                    raise Conflict("请连接原先绑定的打印机")
                c.execute("INSERT OR REPLACE INTO print_retries(job,attempt) VALUES (?,?)",(jid,attempt+1))
                state,reason="queued","用户请求重新发送"
            else:
                raise Conflict("任务状态已改变，请刷新")
            c.execute("UPDATE jobs SET state=?,detail=?,updated=?,created=?,source=? WHERE id=?",
                      (state,reason,self.clock(),self.clock() if state=="queued" else r["created"],"manual" if state=="queued" else r["source"],jid))
            self.store.audit(c,jid,"print."+action,state)
