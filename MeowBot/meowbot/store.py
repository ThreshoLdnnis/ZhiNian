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
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, letter TEXT NOT NULL REFERENCES letters(id), state TEXT NOT NULL, source TEXT NOT NULL, detail TEXT NOT NULL, target TEXT NOT NULL, created REAL NOT NULL, updated REAL NOT NULL);
CREATE TABLE IF NOT EXISTS auto_dispatch_slots(job TEXT PRIMARY KEY REFERENCES jobs(id), slot TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS jobs_pending ON jobs(state,created);
CREATE UNIQUE INDEX IF NOT EXISTS one_dispatch_per_letter ON jobs(letter);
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
    def say(c, role, text, source, now):
        c.execute("INSERT INTO messages(role,text,source,created) VALUES (?,?,?,?)",(role,text,source,now))

    @staticmethod
    def remember(c, text, now):
        if not c.execute("SELECT 1 FROM memories WHERE text=?", (text,)).fetchone() and c.execute("SELECT COUNT(*) FROM memories").fetchone()[0] >= 256:
            raise ValueError("记忆本已满，请先整理旧记忆")
        c.execute("INSERT INTO memories(text,updated) VALUES (?,?) ON CONFLICT(text) DO UPDATE SET updated=excluded.updated", (text,now))

    def state(self):
        with self.db() as c:
            c.execute("BEGIN")
            def rows(sql):
                return [dict(row) for row in c.execute(sql)]
            return dict(profile=self.profile(c).model_dump(),
                        pause_until=c.execute("SELECT COALESCE(MAX(until),0) FROM pauses").fetchone()[0],
                        messages=rows("SELECT * FROM messages ORDER BY id DESC LIMIT 80")[::-1],
                        memories=rows("SELECT * FROM memories ORDER BY updated DESC,id DESC"),
                        reminders=rows("SELECT * FROM reminders WHERE status='pending' ORDER BY due LIMIT 100"),
                        suggestions=[dict(id=r["id"],**json.loads(r["payload"])) for r in c.execute("SELECT * FROM suggestions WHERE status='pending' ORDER BY rowid DESC LIMIT 20")],
                        letters=rows("SELECT l.id,l.title,l.source,l.created,j.id job,j.state,j.detail FROM letters l LEFT JOIN jobs j ON j.letter=l.id ORDER BY l.created DESC LIMIT 80"))
