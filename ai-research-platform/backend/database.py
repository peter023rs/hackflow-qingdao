"""本地数据库：SQLite（data/research.db），资料、模型、审计、通知全部落盘本机。"""
import os
import sqlite3
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
DB_PATH = os.path.join(DATA_DIR, "research.db")
UPLOAD_DIR = os.path.join(DATA_DIR, "uploads")


def get_conn():
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    conn = get_conn()
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS files(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL, type TEXT, size INTEGER, level TEXT DEFAULT '公开',
        project TEXT, status TEXT DEFAULT '已入库', parsed_text TEXT,
        created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS models(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL, mode TEXT, endpoint TEXT, runtime TEXT,
        ctx TEXT DEFAULT '16K', temperature REAL DEFAULT 0.7,
        ready INTEGER DEFAULT 0, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        time TEXT NOT NULL, action TEXT, target TEXT, result TEXT
    );
    CREATE TABLE IF NOT EXISTS notices(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        time TEXT NOT NULL, type TEXT, title TEXT, msg TEXT
    );
    """)
    conn.commit()
    conn.close()


def now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def audit(action, target, result):
    conn = get_conn()
    conn.execute("INSERT INTO audit(time,action,target,result) VALUES(?,?,?,?)",
                 (now(), action, target, result))
    conn.commit()
    conn.close()


def notify(ntype, title, msg):
    conn = get_conn()
    conn.execute("INSERT INTO notices(time,type,title,msg) VALUES(?,?,?,?)",
                 (now()[11:16], ntype, title, msg))
    conn.commit()
    conn.close()
