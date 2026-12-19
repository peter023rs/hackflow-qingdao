"""Named, opt-in libraries. Only PDFs and their search indexes are persisted."""

import json
import os
import secrets
import sqlite3
import zlib
from collections import OrderedDict
from contextlib import closing
from pathlib import Path
from threading import Lock

from . import vectors
from .audit import Library, Paper, ReviewError

_active = OrderedDict()
_lock = Lock()


def database_path():
    return (
        Path(os.environ.get("RV_LIBRARY_DIR", Path.home() / ".researchvault")) / "libraries.sqlite3"
    )


def connection():
    path = database_path()
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    path.chmod(0o600)
    initialize(db)
    return db


def initialize(db):
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA secure_delete = ON")
    db.execute(
        "CREATE TABLE IF NOT EXISTS libraries (id TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, idx BLOB)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS papers (library TEXT REFERENCES libraries(id) ON DELETE CASCADE, name TEXT, pdf BLOB, PRIMARY KEY(library, name))"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS embeddings (library TEXT PRIMARY KEY REFERENCES libraries(id) "
        "ON DELETE CASCADE, model TEXT, vectors BLOB)"
    )


def remember(lib):
    key = secrets.token_urlsafe(24)
    with _lock:
        _active[key] = lib
        while len(_active) > 6:
            _active.popitem(last=False)
    return key


def release(key):
    with _lock:
        _active.pop(key, None)


def current(key):
    with _lock:
        if key not in _active:
            raise ReviewError(
                "This library session expired. Reopen the library or reload your PDFs."
            )
        _active.move_to_end(key)
        return _active[key]


def pack(lib):
    return zlib.compress(
        json.dumps(
            {
                "papers": [p.model_dump() for p in lib.papers],
                "passages": [(i, n, t, sorted(keys)) for i, n, t, keys in lib.passages],
                "chinese_chunks": lib.chinese_chunks,
                "warnings": lib.warnings,
            },
            ensure_ascii=False,
        ).encode()
    )


def unpack(data, snapshot=None):
    obj = json.loads(zlib.decompress(data))
    lib = Library()
    lib.papers = [Paper.model_validate(p) for p in obj["papers"]]
    lib.chinese_chunks = obj.get("chinese_chunks", [])
    lib.warnings = obj["warnings"]
    for i, n, t, keywords in obj["passages"]:
        lib.passages.append((i, n, t, set(keywords)))
        lib.frequency.update(keywords)
    lib.index(snapshot)
    return lib


def insert_library(db, key, name, lib, files):
    db.execute("INSERT INTO libraries VALUES (?,?,?)", (key, name, pack(lib)))
    if lib.vectors:
        db.execute(
            "INSERT INTO embeddings VALUES (?,?,?)",
            (key, vectors.VERSION, lib.vectors.snapshot()),
        )
    db.executemany(
        "INSERT INTO papers VALUES (?,?,?)",
        ((key, p.file, files[p.file]) for p in lib.papers),
    )


def save(name, lib, files):
    name = name.strip()
    if not name or len(name) > 80 or not lib.papers:
        raise ReviewError("Name the library and include at least one readable PDF.")
    key = secrets.token_urlsafe(24)
    try:
        with closing(connection()) as db, db:
            insert_library(db, key, name, lib, files)
    except sqlite3.IntegrityError as exc:
        raise ReviewError("This library name is taken. Choose another name.") from exc
    return key


def list_saved():
    with closing(connection()) as db:
        return [
            {"id": key, "name": name}
            for key, name in db.execute("SELECT id,name FROM libraries ORDER BY name")
        ]


def load(key):
    with closing(connection()) as db:
        row = db.execute(
            "SELECT l.idx, e.vectors FROM libraries l LEFT JOIN embeddings e "
            "ON e.library=l.id AND e.model=? WHERE l.id=?",
            (vectors.VERSION, key),
        ).fetchone()
        if not row:
            raise ReviewError("This library is no longer saved.")
    return unpack(*row)


def pdf(key, name):
    with closing(connection()) as db:
        row = db.execute(
            "SELECT pdf FROM papers WHERE library=? AND name=?", (key, name)
        ).fetchone()
        if not row:
            raise ReviewError("This paper is no longer available.")
        return row[0]


def delete(key):
    with closing(connection()) as db, db:
        db.execute("DELETE FROM libraries WHERE id=?", (key,))
