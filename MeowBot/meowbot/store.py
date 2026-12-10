import json
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from .types import Profile
from .recall import select


SCHEMA = """
CREATE TABLE IF NOT EXISTS workstation(id INTEGER PRIMARY KEY CHECK(id=1), uid TEXT NOT NULL);
INSERT OR IGNORE INTO workstation VALUES (1,lower(hex(randomblob(16))));
CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY CHECK(id=1), profile TEXT NOT NULL, context_floor INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS events(key TEXT PRIMARY KEY, signature TEXT NOT NULL, response TEXT NOT NULL, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, role TEXT NOT NULL, text TEXT NOT NULL, source TEXT NOT NULL, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS memories(id INTEGER PRIMARY KEY, text TEXT NOT NULL UNIQUE, updated REAL NOT NULL);
CREATE TABLE IF NOT EXISTS reminders(id INTEGER PRIMARY KEY, text TEXT NOT NULL, due REAL NOT NULL, status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS suggestions(id TEXT PRIMARY KEY, payload TEXT NOT NULL, status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pauses(id INTEGER PRIMARY KEY CHECK(id=1), until REAL NOT NULL);
CREATE INDEX IF NOT EXISTS reminders_due ON reminders(status,due);
CREATE TABLE IF NOT EXISTS letters(id TEXT PRIMARY KEY, title TEXT NOT NULL, png BLOB NOT NULL, source TEXT NOT NULL, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS letter_archive(
    letter TEXT PRIMARY KEY REFERENCES letters(id), body TEXT NOT NULL DEFAULT '',
    favorite INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS single_pinned ON letter_archive(pinned) WHERE pinned=1;
CREATE INDEX IF NOT EXISTS letter_date ON letters(created DESC,id DESC);
CREATE TABLE IF NOT EXISTS letter_origins(letter TEXT PRIMARY KEY REFERENCES letters(id),raw TEXT NOT NULL,seconds INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS message_voice(message INTEGER PRIMARY KEY REFERENCES messages(id),seconds INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, letter TEXT NOT NULL REFERENCES letters(id), state TEXT NOT NULL, source TEXT NOT NULL, detail TEXT NOT NULL, target TEXT NOT NULL, created REAL NOT NULL, updated REAL NOT NULL);
CREATE TABLE IF NOT EXISTS auto_dispatch_slots(job TEXT PRIMARY KEY REFERENCES jobs(id), slot TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS jobs_pending ON jobs(state,created);
CREATE UNIQUE INDEX IF NOT EXISTS one_dispatch_per_letter ON jobs(letter);
CREATE TABLE IF NOT EXISTS print_retries(job TEXT PRIMARY KEY REFERENCES jobs(id), attempt INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS action_log(id INTEGER PRIMARY KEY, event TEXT NOT NULL, action TEXT NOT NULL, outcome TEXT NOT NULL, created REAL NOT NULL);
"""


class Store:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.path = self.folder / "meowbot.sqlite3"
        with self.db() as c:
            c.execute("PRAGMA journal_mode=WAL")
            version = c.execute("PRAGMA user_version").fetchone()[0]
            if version not in (0, 1):
                raise RuntimeError("数据版本较新，请使用匹配的 MeowBot 版本")
            c.executescript(SCHEMA)
            c.execute("INSERT OR IGNORE INTO config VALUES (1,?,0)", (Profile().model_dump_json(),))
            c.execute("PRAGMA user_version=1")

    @contextmanager
    def db(self, write=False):
        c = sqlite3.connect(self.path, isolation_level=None, timeout=8)
        c.row_factory = sqlite3.Row
        try:
            c.execute("PRAGMA foreign_keys=ON")
            if write:
                c.execute("BEGIN IMMEDIATE")
            yield c
            if c.in_transaction:
                c.commit()
        except BaseException:
            if c.in_transaction:
                c.rollback()
            raise
        finally:
            c.close()

    @staticmethod
    def profile(c):
        return Profile.model_validate_json(c.execute("SELECT profile FROM config").fetchone()[0])

    def wipe_context(self, c):
        c.execute("UPDATE config SET context_floor=(SELECT COALESCE(MAX(id),0) FROM messages) WHERE id=1")

    def context(self, c, query):
        floor = c.execute("SELECT context_floor FROM config").fetchone()[0]
        history = [dict(x) for x in c.execute(
            "SELECT role,text FROM messages WHERE id>? AND source!='tool' ORDER BY id DESC LIMIT 14", (floor,))]
        recent = c.execute("SELECT text FROM memories ORDER BY updated DESC,id DESC LIMIT 256").fetchall()
        return history[::-1], select(query, [r["text"] for r in recent])

    @staticmethod
    def audit(c, event, action, outcome, now=None):
        c.execute("INSERT INTO action_log(event,action,outcome,created) VALUES (?,?,?,?)",
                  (event,action,outcome,time.time() if now is None else now))

    @staticmethod
    def say(c, role, text, source, now, voice_seconds=0):
        inserted=c.execute("INSERT INTO messages(role,text,source,created) VALUES (?,?,?,?)",(role,text,source,now))
        if voice_seconds:
            c.execute("INSERT INTO message_voice VALUES (?,?)",(inserted.lastrowid,voice_seconds))

    @staticmethod
    def remember(c, text, now):
        if not c.execute("SELECT 1 FROM memories WHERE text=?", (text,)).fetchone() and c.execute("SELECT COUNT(*) FROM memories").fetchone()[0] >= 256:
            raise ValueError("记忆本已满，请先整理旧记忆")
        c.execute("INSERT INTO memories(text,updated) VALUES (?,?) ON CONFLICT(text) DO UPDATE SET updated=excluded.updated", (text,now))

    @staticmethod
    def index_note(c, lid, note):
        def line(block):
            if block.kind == "bar":
                return f"{block.text} {block.value}%"
            return " ".join(part for part in (block.text, block.right) if part)
        body = "\n".join(line(block) for block in note.blocks)
        c.execute("INSERT INTO letter_archive(letter,body) VALUES (?,?)", (lid,body))

    def mark_letter(self, lid, favorite, pinned):
        if favorite is None and pinned is None:
            raise ValueError("请选择要更新的标记")
        with self.db(True) as c:
            if not c.execute("SELECT 1 FROM letters WHERE id=?", (lid,)).fetchone():
                raise KeyError("找不到这封信")
            c.execute("INSERT OR IGNORE INTO letter_archive(letter) VALUES (?)", (lid,))
            if pinned:
                c.execute("UPDATE letter_archive SET pinned=0 WHERE pinned=1 AND letter<>?", (lid,))
            c.execute("UPDATE letter_archive SET favorite=COALESCE(?,favorite), pinned=COALESCE(?,pinned) WHERE letter=?",
                      (favorite,pinned,lid))

    def state(self, full_archive=False):
        with self.db() as c:
            c.execute("BEGIN")
            def rows(sql):
                return [dict(row) for row in c.execute(sql)]
            return dict(profile=self.profile(c).model_dump(),
                        pause_until=c.execute("SELECT COALESCE(MAX(until),0) FROM pauses").fetchone()[0],
                        messages=rows("SELECT m.*,v.seconds voice_seconds FROM messages m LEFT JOIN message_voice v ON v.message=m.id ORDER BY m.id DESC LIMIT 80")[::-1],
                        memories=rows("SELECT * FROM memories ORDER BY updated DESC,id DESC"),
                        reminders=rows("SELECT * FROM reminders WHERE status='pending' ORDER BY due LIMIT 100"),
                        suggestions=[dict(id=r["id"],**json.loads(r["payload"])) for r in c.execute("SELECT * FROM suggestions WHERE status='pending' ORDER BY rowid DESC LIMIT 20")],
                        letters=[dict(row, favorite=bool(row["favorite"]), pinned=bool(row["pinned"])) for row in rows("""
                            SELECT l.id,l.title,l.source,l.created,j.id job,j.state,
                              CASE WHEN j.state='submitted' THEN '打印驱动已接收小票' ELSE j.detail END detail,
                              COALESCE(pr.attempt,1) attempt, COALESCE(a.body,'') body, a.favorite, a.pinned, o.seconds source_seconds
                            FROM letters l LEFT JOIN jobs j ON j.letter=l.id
                            LEFT JOIN letter_origins o ON o.letter=l.id LEFT JOIN print_retries pr ON pr.job=j.id LEFT JOIN letter_archive a ON a.letter=l.id
                            ORDER BY l.created DESC,l.id DESC""" + ("" if full_archive else " LIMIT 80"))])
