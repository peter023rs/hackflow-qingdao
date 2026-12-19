"""Optional local MiniLM encoder and a private sqlite-vec index per reference library."""

import sqlite3
import tarfile
from functools import lru_cache
from threading import Lock

from ..launcher import STORE, download, verify

ARCHIVE = STORE / "minilm" / "onnx.tar.gz"
URL = "https://chroma-onnx-models.s3.amazonaws.com/all-MiniLM-L6-v2/onnx.tar.gz"
SHA256 = "913d7300ceae3b2dbc2c50d1de4baacab4be7b9380491c27fab7418616a16ec3"
VERSION = f"{SHA256}:mean-256-v1"
DIMENSIONS = 384
WIDTH = DIMENSIONS * 4


@lru_cache(maxsize=1)
def encoder():
    import onnxruntime as ort
    from tokenizers import Tokenizer

    if not verify(ARCHIVE, SHA256):
        raise ValueError("MiniLM archive failed verification")
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    with tarfile.open(ARCHIVE) as model:
        tokenizer = Tokenizer.from_buffer(model.extractfile("onnx/tokenizer.json").read())
        tokenizer.enable_truncation(max_length=256)
        tokenizer.enable_padding()
        session = ort.InferenceSession(
            model.extractfile("onnx/model.onnx").read(),
            sess_options=options,
            providers=["CPUExecutionProvider"],
        )
    return tokenizer, session


def embed(texts):
    """Mean-pool real tokens only, then normalize each 384-dimensional passage."""
    import numpy as np

    tokenizer, session = encoder()
    tokens = tokenizer.encode_batch(texts)
    ids = np.asarray([item.ids for item in tokens], dtype=np.int64)
    mask = np.asarray([item.attention_mask for item in tokens], dtype=np.int64)
    inputs = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
    hidden = session.run(None, inputs)[0]
    pooled = (hidden * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
    vectors = pooled / np.linalg.norm(pooled, axis=1, keepdims=True)
    if vectors.shape != (len(texts), DIMENSIONS) or not np.isfinite(vectors).all():
        raise ValueError("Invalid embedding")
    return [row.tobytes() for row in vectors.astype("<f4")]


class VectorIndex:
    def __init__(self, passages, snapshot=None):
        import sqlite_vec

        self.lock = Lock()
        self.db = sqlite3.connect(":memory:", check_same_thread=False)
        self.db.enable_load_extension(True)
        try:
            sqlite_vec.load(self.db)
        finally:
            self.db.enable_load_extension(False)
        self.db.execute(
            f"CREATE VIRTUAL TABLE passages USING vec0(embedding float[{DIMENSIONS}] distance_metric=cosine)"
        )
        if snapshot is None or len(snapshot) != WIDTH * len(passages):
            snapshot = b"".join(
                vector
                for start in range(0, len(passages), 32)
                for vector in embed([p[2] for p in passages[start : start + 32]])
            )
        self.db.executemany(
            "INSERT INTO passages(rowid, embedding) VALUES (?, ?)",
            ((i, snapshot[i * WIDTH : (i + 1) * WIDTH]) for i in range(len(passages))),
        )
        self.db.commit()

    def snapshot(self):
        with self.lock:
            return b"".join(
                row[0] for row in self.db.execute("SELECT embedding FROM passages ORDER BY rowid")
            )

    def nearest(self, query, limit):
        vector = embed([query])[0]
        with self.lock:
            return {
                i: max(0.0, min(1.0, 1 - distance))
                for i, distance in self.db.execute(
                    "SELECT rowid, distance FROM passages WHERE embedding MATCH ? AND k = ? ORDER BY distance",
                    (vector, limit),
                )
            }


def build(passages, warnings, snapshot=None):
    # Indexing or querying PDFs never initiates a download.
    if not passages or not ARCHIVE.is_file():
        return None
    try:
        encoder()
        return VectorIndex(passages, snapshot)
    except Exception as exc:
        # ONNX Runtime and tokenizers also raise native, nonstandard exception types.
        if isinstance(exc, MemoryError):
            raise
        warnings.append(
            "Semantic search unavailable. Using keywords. Check the MiniLM installation."
        )
        return None


if __name__ == "__main__":
    ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
    download([URL], ARCHIVE, SHA256)
    index = VectorIndex([(0, 1, "A local search test.")])
    if not index.nearest("search", 1):
        raise RuntimeError("MiniLM search check failed")
    print("MiniLM and sqlite-vec ready for offline citation review.")
