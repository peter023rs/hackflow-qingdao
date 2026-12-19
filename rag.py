# ResearchVault 的“找证据”模块
# 索引函数负责读 PDF、切分段落并写入本地 Chroma
# 检索函数负责根据问题找出最相关的段落

import hashlib
import itertools
import math
import os
import re
import weakref
from collections import Counter
from pathlib import Path
from uuid import uuid4

# 关闭统计上报。论文正文只在本机计算，不发给这些服务
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")

# 向量库存在这个脚本旁边的 rag_store 文件夹里，数据不离开本机
STORE_DIR = Path(__file__).resolve().parent / "rag_store"
CHROMA_DIR = STORE_DIR / "chroma"

# 中文嵌入模型。建索引和检索必须始终使用同一个模型
MODEL_NAME = "BAAI/bge-small-zh-v1.5"
MODEL_DIR = (
    Path(os.environ.get("RV_MODEL_DIR", Path.home() / "Models" / "Spark-X2.6-4B")).expanduser()
    / "bge-small-zh-v1.5"
)

# 每段大约 300 到 500 个字，相邻两段重叠 50 个字
MIN_CHARS = 300
MAX_CHARS = 500
OVERLAP = 50

# 像“1.2 方法”“第三章”“摘要”这样的短行，当成章节标题
HEADING_RE = re.compile(
    r"^(第[0-9一二三四五六七八九十百]+[章节部分篇]|"
    r"\d+(?:\.\d+){0,3}[\s\u3000].+|"
    r"(摘要|引言|前言|方法|结果|讨论|结论|参考文献|"
    r"abstract|introduction|methods?|results?|discussion|conclusion|references))",
    re.IGNORECASE,
)


def index_pdf(pdf_path: str) -> int:
    """读取一篇 PDF，切成带页码和章节的段落，写入本地 Chroma。

    返回写入的段落数量。
    模型下不下来时，段落会改存到 rag_store/chunks.json，留给下一步用 TF-IDF 检索。
    """
    path = Path(pdf_path).expanduser().resolve()
    if not path.is_file():
        raise FileNotFoundError(f"找不到这个文件：{path}")
    if path.suffix.lower() != ".pdf":
        raise ValueError("index_pdf 只接受 PDF 文件")

    # 第 1 步：抽出每一块文字，并记下它在第几页、属于哪一章
    print("1/3 正在读取 PDF...")
    paragraphs = _extract_paragraphs(path)
    chunks = _make_chunks(paragraphs)
    if not chunks:
        raise ValueError("PDF 里没有读出文字。扫描版图片暂时不能处理，请换一份可以复制文字的 PDF。")
    # 从文件名提取顺序编号，给证据记录可读的来源标识。
    paper_match = re.match(r"paper(\d+)(?:[.-]|$)", path.stem, re.IGNORECASE)
    paper_number = int(paper_match.group(1)) if paper_match else None
    for chunk in chunks:
        chunk["source_file"] = path.name
        if paper_number is not None:
            chunk["paper"] = paper_number
    print(f"    共切出 {len(chunks)} 段")

    # 第 2 步：优先把段落变成向量，存进 Chroma
    print("2/3 正在生成本地嵌入并写入 Chroma...")
    try:
        count = _save_to_chroma(path, chunks)
    except Exception as exc:
        # 只有“模型下载或加载失败”才改走备用方案，其它错误照常抛出
        if not _is_model_download_error(exc):
            raise
        print("    嵌入模型下载失败，改用离线备用方案（TF-IDF）。")
        print(f"    原因：{exc}")
        count = _save_tfidf_backup(path, chunks)
        print("3/3 段落已保存到 rag_store/chunks.json")
        print("    下一步检索会用 TF-IDF，输入输出格式不变。")
        return count

    print("3/3 已写入本地 Chroma：", CHROMA_DIR)
    return count


def reindex_papers(papers_dir: str | Path | None = None) -> int:
    """按文件名顺序重建 papers 文件夹的 Chroma 索引并返回总 chunk 数。

    先解析全文并建临时集合，确认新索引成功后才替换旧 papers 集合。
    每段会保存论文编号、来源文件名、绝对路径、页码和章节标题。
    """
    import chromadb

    directory = Path(papers_dir or Path(__file__).resolve().parent / "papers").expanduser().resolve()
    if not directory.is_dir():
        raise FileNotFoundError(f"找不到论文文件夹：{directory}")
    files = sorted(
        directory.glob("*.pdf"),
        key=lambda path: (int(re.match(r"paper(\d+)", path.stem, re.IGNORECASE).group(1))
                          if re.match(r"paper(\d+)", path.stem, re.IGNORECASE) else 9999, path.name.lower()),
    )
    if not files:
        raise ValueError(f"{directory} 中没有 PDF 文件")

    # 先完整抽取并检查论文，失败时旧索引仍保持不变。
    all_chunks = []
    for paper_number, path in enumerate(files, start=1):
        chunks = _make_chunks(_extract_paragraphs(path))
        if not chunks:
            raise ValueError(f"PDF 没有可提取文字，未重建索引：{path.name}")
        for chunk in chunks:
            chunk["paper"] = paper_number
        all_chunks.append((path, chunks))

    # BGE 只加载一次。模型下好后本流程只从本地缓存计算，不走云端 API。
    embedding_fn = load_embedding_function()
    STORE_DIR.mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    staging_name = f"papers_stage_{uuid4().hex[:12]}"
    staging = client.create_collection(
        name=staging_name,
        embedding_function=embedding_fn,
        metadata={"hnsw:space": "cosine"},
    )
    try:
        for path, chunks in all_chunks:
            source = str(path)
            file_key = hashlib.sha1(source.encode("utf-8")).hexdigest()[:8]
            _add_chunks(
                staging,
                chunks,
                prefix=file_key + "-",
                source=source,
                source_file=path.name,
            )

        # 临时集合完整后，先在内存中备份当前集合，以便替换失败时恢复。
        previous = None
        try:
            old_collection = client.get_collection(name="papers")
            if old_collection.count():
                previous = old_collection.get(include=["documents", "metadatas", "embeddings"])
        except Exception:
            old_collection = None

        new_data = staging.get(include=["documents", "metadatas", "embeddings"])
        new_ids = new_data["ids"]
        new_documents = new_data["documents"]
        new_metadatas = new_data["metadatas"]
        new_embeddings = new_data["embeddings"]
        try:
            try:
                client.delete_collection(name="papers")
            except Exception:
                pass
            target = client.create_collection(
                name="papers",
                embedding_function=embedding_fn,
                metadata={"hnsw:space": "cosine"},
            )
            batch_size = 32
            for start in range(0, len(new_ids), batch_size):
                end = start + batch_size
                target.add(
                    ids=new_ids[start:end],
                    documents=new_documents[start:end],
                    metadatas=new_metadatas[start:end],
                    embeddings=new_embeddings[start:end],
                )
        except Exception:
            # 若新集合写入失败，恢复进入函数前的旧集合。
            try:
                client.delete_collection(name="papers")
            except Exception:
                pass
            if previous and previous["ids"]:
                restored = client.create_collection(
                    name="papers",
                    embedding_function=embedding_fn,
                    metadata={"hnsw:space": "cosine"},
                )
                for start in range(0, len(previous["ids"]), 32):
                    end = start + 32
                    restored.add(
                        ids=previous["ids"][start:end],
                        documents=previous["documents"][start:end],
                        metadatas=previous["metadatas"][start:end],
                        embeddings=previous["embeddings"][start:end],
                    )
            raise
        _write_mode("embedding")
        return len(new_ids)
    finally:
        client.delete_collection(name=staging_name)


def _extract_paragraphs(path: Path) -> list[dict]:
    """用 PyMuPDF 按版面块读取文字。返回列表，每项含 text / page / section。"""
    import pymupdf

    with pymupdf.open(path) as doc:
        return _paragraphs(
            (number, " ".join(block[4].splitlines()))
            for number, page in enumerate(doc, 1)
            for block in page.get_text("blocks")
            if block[6] == 0
        )


def index_pages(pages: list[str], paper: int) -> list[dict]:
    """为已在内存中读取的 PDF 切段。paper 是本次文献库内的编号，不是磁盘路径。"""
    blocks = ((number, line) for number, page in enumerate(pages, 1) for line in page.splitlines())
    return [dict(chunk, paper=paper) for chunk in _make_chunks(_paragraphs(blocks))]


def _paragraphs(blocks):
    paragraphs = []
    current_section = "正文"
    for page_number, block in blocks:
        text = _clean_text(block)
        if text:
            current_section = _heading_title(text) or current_section
            paragraphs.append({"text": text, "page": page_number, "section": current_section})
    return paragraphs


def _clean_text(text: str) -> str:
    """去掉多余空白。中文 PDF 常把“康复率”拆成“康 复 率”，这里把汉字之间的空格去掉。"""
    text = text.replace("\u00a0", " ")
    text = re.sub(r"(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])", "", text)
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def _heading_title(text: str) -> str | None:
    """只根据标题文字识别章节，避免把字号较大的正文误当作章节名。"""
    # 论文常把摘要标签和摘要正文排在同一个版面块里
    if re.match(r"^【\s*摘要\s*】", text):
        return "摘要"
    if re.match(r"^【\s*abstract\s*】", text, re.IGNORECASE):
        return "Abstract"
    if re.match(r"^【\s*(?:关键词|key\s*words)\s*】", text, re.IGNORECASE):
        return "关键词"

    # 短标题按常见中文、英文或数字章节编号识别
    if len(text) <= 40 and not text.endswith(("。", "！", "？")) and HEADING_RE.match(text):
        return text
    return None


def _make_chunks(paragraphs: list[dict]) -> list[dict]:
    """按页码和章节分别切块，后一块与前一块重叠 50 字。"""
    if not paragraphs:
        return []

    # 先把同一页、同一章节的小段落放在一起，防止片段跨出处边界
    groups = []
    for item in paragraphs:
        same_group = (
            groups
            and groups[-1]["page"] == item["page"]
            and groups[-1]["section"] == item["section"]
        )
        if not same_group:
            groups.append(
                {
                    "page": item["page"],
                    "section": item["section"],
                    "paragraphs": [],
                }
            )
        groups[-1]["paragraphs"].append(item["text"])

    chunks = []
    for i, group in enumerate(groups):
        # 章节标题之前完整重复的首页题头，不应归到上一页的最后一节。
        if (
            0 < i < len(groups) - 1
            and groups[0]["section"] == "正文"
            and groups[i - 1]["page"] != group["page"] == groups[i + 1]["page"]
            and group["paragraphs"] == groups[0]["paragraphs"]
        ):
            continue
        full_text = "\n".join(group["paragraphs"])
        start = 0
        while start < len(full_text):
            while start < len(full_text) and full_text[start].isspace():
                start += 1
            if start >= len(full_text):
                break

            end = _find_cut(full_text, start)
            chunk_text = full_text[start:end].strip()
            if chunk_text:
                chunks.append(
                    {
                        "text": chunk_text,
                        "page_number": group["page"],
                        "section_title": group["section"],
                    }
                )

            if end >= len(full_text):
                break
            # 下一段从本段结尾往回 50 字开始，保证段与段重叠
            start = max(end - OVERLAP, start + 1)

    return chunks


def _find_cut(full_text: str, start: int) -> int:
    """从 start 往后找一个不短于 300、不超过 500 的切点，尽量切在句号或换行处。"""
    remaining = len(full_text) - start
    if remaining <= MAX_CHARS:
        return len(full_text)

    window_start = start + MIN_CHARS
    window_end = start + MAX_CHARS
    window = full_text[window_start:window_end]
    for mark in ("\n", "。", "！", "？", "；", ".", "!", "?", ";", " "):
        pos = window.rfind(mark)
        if pos != -1:
            return window_start + pos + 1
    return window_end


def load_embedding_function():
    """只从本地缓存加载 BGE 中文模型，不让论文或问题发往网络。"""
    from chromadb.utils.embedding_functions import SentenceTransformerEmbeddingFunction

    embedding_fn = SentenceTransformerEmbeddingFunction(
        model_name=str(MODEL_DIR.resolve()) if MODEL_DIR.is_dir() else MODEL_NAME,
        device="cpu",
        normalize_embeddings=True,
        local_files_only=True,
    )
    # 用一句短文本确认本地模型可用，再开始处理论文
    embedding_fn(["本地模型测试"])
    return embedding_fn


def _save_to_chroma(path: Path, chunks: list[dict]) -> int:
    """把段落交给本地嵌入模型，再持久化到 Chroma。同一篇 PDF 重复索引会先删旧数据。"""
    import chromadb

    embedding_fn = load_embedding_function()

    STORE_DIR.mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    collection = client.get_or_create_collection(
        name="papers",
        embedding_function=embedding_fn,
        metadata={"hnsw:space": "cosine"},
    )

    source = str(path)
    old = collection.get(where={"source": source})
    if old["ids"]:
        collection.delete(ids=old["ids"])

    # 用文件路径的短哈希当编号，避免两篇同名 PDF 互相覆盖
    file_key = hashlib.sha1(source.encode("utf-8")).hexdigest()[:8]
    _add_chunks(collection, chunks, prefix=file_key + "-", source=source, source_file=path.name)
    _write_mode("embedding")
    return len(chunks)


def _add_chunks(collection, chunks, prefix="", **metadata):
    # 分批写入，避免一次塞太多
    batch_size = 32
    for offset in range(0, len(chunks), batch_size):
        batch = chunks[offset : offset + batch_size]
        collection.add(
            ids=[f"{prefix}{i}" for i in range(offset, offset + len(batch))],
            documents=[item["text"] for item in batch],
            metadatas=[{k: v for k, v in item.items() if k != "text"} | metadata for item in batch],
        )


def _save_tfidf_backup(path: Path, chunks: list[dict]) -> int:
    """模型不可用时，把段落原文和元数据存成 JSON。检索阶段再做 TF-IDF。"""
    import json

    STORE_DIR.mkdir(parents=True, exist_ok=True)
    backup_path = STORE_DIR / "chunks.json"
    source = str(path)

    saved = []
    if backup_path.exists():
        saved = json.loads(backup_path.read_text(encoding="utf-8"))
        # 同一篇 PDF 重新索引时，去掉它的旧段落
        saved = [item for item in saved if item.get("source") != source]

    file_key = hashlib.sha1(source.encode("utf-8")).hexdigest()[:8]
    for index, chunk in enumerate(chunks):
        saved.append(
            {
                "id": f"{file_key}-{index}",
                "text": chunk["text"],
                "page_number": chunk["page_number"],
                "section_title": chunk["section_title"],
                "source": source,
                "source_file": path.name,
                **({"paper": chunk["paper"]} if "paper" in chunk else {}),
            }
        )

    backup_path.write_text(
        json.dumps(saved, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    _write_mode("tfidf")
    return len(chunks)


def _write_mode(mode: str) -> None:
    """记下当前用的是向量检索还是 TF-IDF，下一步 retrieve 会读这个文件。"""
    STORE_DIR.mkdir(parents=True, exist_ok=True)
    (STORE_DIR / "mode.txt").write_text(mode, encoding="utf-8")


def _is_model_download_error(exc: Exception) -> bool:
    """判断是不是嵌入模型下载/加载失败。安装缺失或代码错误不走备用方案。"""
    if isinstance(exc, ModuleNotFoundError):
        return False
    if isinstance(exc, (OSError, ConnectionError, TimeoutError)):
        return True
    if type(exc).__name__ in {
        "HfHubHTTPError",
        "LocalEntryNotFoundError",
        "ConnectTimeout",
        "ReadTimeout",
        "ProxyError",
    }:
        return True
    text = str(exc).lower()
    keywords = (
        "huggingface",
        "hf_hub",
        "connect",
        "timed out",
        "timeout",
        "network",
        "getaddrinfo",
        "name resolution",
        "ssl",
        "certificate",
        "connection",
        "unreachable",
        "404",
        "403",
    )
    return any(word in text for word in keywords)


class LibraryIndex:
    """一个文献库独占的内存索引。浏览器和 MCP 不访问命令行的 rag_store。"""

    def __init__(self, chunks: list[dict], embedding_fn=None):
        self.embedding_fn = embedding_fn
        if embedding_fn is None:
            self.tfidf = _Tfidf(chunks)
            return

        import chromadb

        # Chroma 的内存客户端共享同一进程，不能复用集合名。
        client = chromadb.EphemeralClient()
        name = f"papers-{uuid4().hex}"
        self.collection = client.create_collection(
            name=name,
            embedding_function=embedding_fn,
            metadata={"hnsw:space": "cosine"},
        )
        release = weakref.finalize(self, client.delete_collection, name)
        try:
            _add_chunks(self.collection, chunks)
        except Exception:
            release()
            raise


def retrieve(
    query: str,
    top_k: int = 5,
    threshold: float = 0.60,
    *,
    index: LibraryIndex | None = None,
) -> list[dict]:
    """检索相关段落并保留相似度阈值。低于阈值时返回空列表。"""
    if not isinstance(query, str) or not query.strip():
        raise ValueError("query 不能为空，请输入一个问题")
    if not isinstance(top_k, int) or isinstance(top_k, bool) or top_k < 1:
        raise ValueError("top_k 必须是大于 0 的整数")
    if (
        isinstance(threshold, bool)
        or not isinstance(threshold, (int, float))
        or not -1 <= threshold <= 1
    ):
        raise ValueError("threshold 必须是 -1 到 1 之间的数字")

    if index is not None:
        if index.embedding_fn is None:
            results = index.tfidf.search(query, top_k)
        else:
            results = _query_chroma(index.collection, index.embedding_fn, query, top_k)
    else:
        # 索引阶段会记录使用的方式。没有记录时，按现有 Chroma 索引处理
        mode_file = STORE_DIR / "mode.txt"
        mode = mode_file.read_text(encoding="utf-8").strip() if mode_file.exists() else "embedding"
        if mode == "tfidf":
            results = _retrieve_tfidf(query, top_k)
        else:
            results = _retrieve_chroma(query, top_k)

    # 结果已按相似度降序排列，用第一条的原始分数决定是否返回结果
    if not results or results[0]["similarity"] < threshold:
        return []
    return results


def _retrieve_chroma(query: str, top_k: int) -> list[dict]:
    """从已有 Chroma 索引取回段落，并计算余弦相似度。"""

    # 查询必须使用和建索引完全相同的模型，这里只从本地缓存加载
    import chromadb

    embedding_fn = load_embedding_function()
    # 打开已有的本地集合，不创建新集合，也不重新索引论文
    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    collection = client.get_collection(
        name="papers",
        embedding_function=embedding_fn,
    )
    return _query_chroma(collection, embedding_fn, query, top_k)


def _query_chroma(collection, embedding_fn, query, top_k):
    total_chunks = collection.count()
    if total_chunks == 0:
        return []

    # 用同一个本地模型把问题变成向量，再让 Chroma 排序
    query_embedding = embedding_fn([query])[0].tolist()
    matches = collection.query(
        query_embeddings=[query_embedding],
        n_results=min(top_k, total_chunks),
        include=["documents", "metadatas", "distances"],
    )

    # Chroma 的 cosine distance 越小越相似，转换成越大越相似的分数
    results = []
    for text, metadata, distance in zip(
        matches["documents"][0],
        matches["metadatas"][0],
        matches["distances"][0],
    ):
        metadata = metadata or {}
        similarity = 1.0 - float(distance)
        results.append(
            {
                "text": text,
                "page_number": metadata.get("page_number"),
                "section_title": metadata.get("section_title", "正文"),
                "score": round(similarity, 4),
                "similarity": similarity,
                **({"paper": metadata["paper"]} if "paper" in metadata else {}),
                **({"source": metadata["source"]} if "source" in metadata else {}),
                **({"source_file": metadata["source_file"]} if "source_file" in metadata else {}),
            }
        )
    return results


def _retrieve_tfidf(query: str, top_k: int) -> list[dict]:
    """网络或模型不可用时，从本地 JSON 备用索引计算 TF-IDF 相似度。"""
    import json

    # 备用文件由 _save_tfidf_backup 写入，不需要访问网络或下载模型
    backup_path = STORE_DIR / "chunks.json"
    if not backup_path.is_file():
        return []
    chunks = json.loads(backup_path.read_text(encoding="utf-8"))
    return _Tfidf(chunks).search(query, top_k)


def _tokens(text):
    # 中文按单字和相邻双字切词，英文和数字按连续词语切词
    words = re.findall(r"[a-z0-9]+|[\u4e00-\u9fff]", text.lower())
    tokens = list(words)
    for left, right in itertools.pairwise(words):
        if re.fullmatch(r"[\u4e00-\u9fff]", left) and re.fullmatch(r"[\u4e00-\u9fff]", right):
            tokens.append(left + right)
    return tokens


class _Tfidf:
    """只在建库时计算一次文档词频和归一化权重。"""

    def __init__(self, chunks):
        self.chunks = chunks
        counts = [Counter(_tokens(item["text"])) for item in chunks]
        self.frequency = Counter()
        for count in counts:
            self.frequency.update(count.keys())
        self.weights = [self._normalize(count) for count in counts]

    def _normalize(self, counts):
        weights = {
            token: count * (math.log((len(self.chunks) + 1) / (self.frequency[token] + 1)) + 1)
            for token, count in counts.items()
        }
        length = math.sqrt(sum(weight * weight for weight in weights.values()))
        return {token: weight / length for token, weight in weights.items()}

    def search(self, query, top_k):
        query_weights = self._normalize(Counter(_tokens(query)))
        if not query_weights:
            return []
        ranked = []
        for item, weights in zip(self.chunks, self.weights):
            score = sum(w * weights.get(token, 0.0) for token, w in query_weights.items())
            if score > 0:
                ranked.append((score, item))

        ranked.sort(key=lambda result: result[0], reverse=True)
        return [
            {
                "text": item["text"],
                "page_number": item.get("page_number"),
                "section_title": item.get("section_title", "正文"),
                "score": round(score, 4),
                "similarity": score,
                **({"paper": item["paper"]} if "paper" in item else {}),
                **({"source": item["source"]} if "source" in item else {}),
                **({"source_file": item["source_file"]} if "source_file" in item else {}),
            }
            for score, item in ranked[:top_k]
        ]


if __name__ == "__main__":
    # 输入 --query 时，直接检索已有索引，不会重新处理 PDF
    import sys

    if len(sys.argv) >= 2 and sys.argv[1] == "--query":
        query_text = " ".join(sys.argv[2:]).strip()
        if not query_text:
            print("请在 --query 后面输入问题。")
            sys.exit(1)

        # 按相似度顺序打印检索到的段落和出处
        found_chunks = retrieve(query_text, top_k=5)
        if not found_chunks:
            # 证据不足时，命令行也显示空列表
            print("[]")
        else:
            for rank, chunk in enumerate(found_chunks, start=1):
                print(
                    f"\n结果 {rank} | 第 {chunk['page_number']} 页 | "
                    f"章节：{chunk['section_title']} | 相似度：{chunk['similarity']:.4f}"
                )
                print(chunk["text"])
    elif len(sys.argv) == 2:
        # 传入 PDF 路径时，沿用原来的索引入口
        total = index_pdf(sys.argv[1])
        print(f"索引完成，写入 {total} 段。")
    else:
        print("索引 PDF：py -3.12 rag.py 你的论文.pdf")
        print('检索问题：py -3.12 -X utf8 rag.py --query "康复率提高了多少"')
        sys.exit(1)
