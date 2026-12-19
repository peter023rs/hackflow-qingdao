"""Install the optional Chinese encoder once. Search never downloads models."""

import os
from functools import lru_cache

import rag

from ..launcher import download, verify

SHA256 = {
    "1_Pooling/config.json": "aaa8861589f80c961a03cc86c7eeaef7605c1676b9ab55329d33a304738769c6",
    "config.json": "3853a7979202c348751b753e36f579c41d8da7d36af617d3d907e1fc9b441f2a",
    "config_sentence_transformers.json": "940d5f50db195fa6e5e6a4f122c095f77880de259d74b14a65779ed48bdd7c56",
    "model.safetensors": "354763b9b1357bc9c44f62c6be2276321081ed2567773608c0d0785b61d5a026",
    "modules.json": "84e40c8e006c9b1d6c122e02cba9b02458120b5fb0c87b746c41e0207cf642cf",
    "sentence_bert_config.json": "84e39fda68ccbff05bfa723ae9c0e70e23e2ec373b76e0f8c6e71af72a693cbf",
    "special_tokens_map.json": "b6d346be366a7d1d48332dbc9fdf3bf8960b5d879522b7799ddba59e76237ee3",
    "tokenizer.json": "48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26",
    "tokenizer_config.json": "e6f3b96db926a37d4039995fbf5ad17de158dfb8f6343d607e4dbaad18d75f5a",
    "vocab.txt": "45bbac6b341c319adc98a532532882e91a9cefc0329aa57bac9ae761c27b291c",
}


@lru_cache(maxsize=1)
def encoder():
    if rag.MODEL_DIR.is_dir():
        if not all(verify(rag.MODEL_DIR / name, digest) for name, digest in SHA256.items()):
            raise ValueError("BGE model verification failed")
    else:
        # Support the standalone retriever's existing Hugging Face cache offline.
        try:
            from huggingface_hub import try_to_load_from_cache
        except ImportError:
            return None
        if not isinstance(try_to_load_from_cache(rag.MODEL_NAME, "config.json"), str):
            return None
    return rag.load_embedding_function()


def build(chunks, warnings):
    if not chunks:
        return None
    try:
        return rag.LibraryIndex(chunks, encoder())
    except Exception as exc:
        # Model loading and Chroma can also raise native runtime errors.
        if isinstance(exc, MemoryError):
            raise
        warnings.append("BGE unavailable. Using Chinese TF-IDF. Check setup --rag.")
        return rag.LibraryIndex(chunks)


if __name__ == "__main__":
    for name, digest in SHA256.items():
        path = rag.MODEL_DIR / name
        path.parent.mkdir(parents=True, exist_ok=True)
        sources = [
            f"https://modelscope.cn/models/{rag.MODEL_NAME}/resolve/master/{name}",
            f"https://huggingface.co/{rag.MODEL_NAME}/resolve/main/{name}",
        ]
        if os.getenv("RV_MODEL_SOURCE") == "huggingface":
            sources.reverse()
        download(sources, path, digest)
    index = rag.LibraryIndex(rag.index_pages(["测试文献检索。"], 0), encoder())
    if not rag.retrieve("检索", index=index):
        raise RuntimeError("BGE search check failed")
    print("BGE and Chroma ready for offline Chinese PDF search.")
