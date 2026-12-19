# ResearchVault citation review

Open [the local workspace](http://127.0.0.1:8766/) and choose **Review with Spark**. The initial draft and four English PDFs are fictional. The papers open from their filenames. Select any reviewed sentence to inspect the highlighted quotation, surrounding text and PDF page.

## Run locally

Follow [setup and launch](README.md#start-citation-review-with-semantic-search) for macOS or Windows. If Spark is already running on port 18088 and dependencies are installed, start just the citation server with `.venv/bin/python -m researchvault.citations` on macOS or `.venv\Scripts\python.exe -m researchvault.citations` on Windows.

## Ask the library

Choose **Try a Chinese question** in the example library. This adds a [fictional Chinese study](researchvault/citations/web/roof-study-zh.pdf) alongside the English examples and asks “小雨期间屋顶花园保留了多少降雨量？” The Chinese study reports 68% on page 2 in section 2.2. Click the source below the quote to check it. **Load example** restores the original English set.

Try **What portion of precipitation did the gardens hold back?** with the example papers and **Ask Spark**. With MiniLM enabled, the first result should point to Vega (2024), PDF page 2, reporting 62% rainfall retention during small storms. Try asking about hospitalizations to see how the app handles a missing answer.

**Search** retrieves passages without generating an answer. **Ask Spark** gives local Spark up to five retrieved passages. It shows a quotation only if the returned text occurs in a passage after whitespace normalization. The filename and page come from the PDF index. A verbatim quote can still omit context or answer the wrong question. Open the PDF before citing.

In a mixed library, queries with Chinese characters search the Chinese papers. Other queries search the English papers. Use the source language for best results. The app detects one language per PDF, so bilingual papers may be misclassified. Scans need a searchable text layer. **Review with Spark**, live citations and manuscript export still use English sources.

Chinese search uses [rag.py](rag.py) to split the extracted PDF text by page and section. It ranks passages with local BGE and Chroma when available, or TF-IDF otherwise. The similarity score measures relevance. Check the section label against the paper because the parser infers headings. The standalone `index_pdf(path)` and `retrieve(query, top_k=5)` functions still use `rag_store/`. The browser and MCP server use separate in-memory indexes and never read or write the command-line collection.

English search combines the nearest 40 MiniLM vector matches with weighted keyword overlap. The optional index uses 384-dimensional embeddings and cosine distance in sqlite-vec. The manuscript audit keeps a strong keyword candidate from each matching paper and considers a second ranked passage. Semantic similarity alone never authorizes adding a citation. Without the archive or native runtime, search falls back to keywords. No model is downloaded during review.

Each active library has its own memory index. **Save library** stores the PDFs, extracted passages, metadata and available English vectors in the local SQLite file `~/.researchvault/libraries.sqlite3` (or `RV_LIBRARY_DIR`). The file is unencrypted. Opening a library rebuilds the Chinese index from saved passages and can rebuild missing or incompatible English vectors in memory. Delete removes the saved snapshot and its vectors. Close active sessions and restart connected MCP clients to discard loaded copies. Drafts, questions, raw datasets and medical notes are excluded from saved libraries. The browser and OS may retain downloads or temporary files.

## Connect a local MCP client

Launch a stdio server with the absolute path to this checkout’s `.venv/bin/python` (Windows uses `.venv\Scripts\python.exe`), arguments `-m researchvault.citations.bridge`, and the project directory as the working directory. The Spark endpoint must be running for questions and checks. This generic configuration illustrates the default fictional library.

```json
{
  "mcpServers": {
    "researchvault-citations": {
      "command": "/absolute/path/to/hackflow-qingdao/.venv/bin/python",
      "args": ["-m", "researchvault.citations.bridge"],
      "cwd": "/absolute/path/to/hackflow-qingdao"
    }
  }
}
```

To work with one saved library, open it in the browser, expand **Use this library with MCP**, and set the server’s `RV_CITATION_LIBRARY` environment variable to its ID. Set `RV_LIBRARY_DIR` and `RV_MODEL_DIR` too if you customized those paths. Restart the client to change libraries. An invalid ID fails closed. The server cannot select a different library through its tools.

- `search_passages(query, limit=5)` returns up to ten ranked excerpts with filenames and pages. Chinese results include section titles and similarity scores.
- `ask_library(question)` returns an exact quote with sources or a null answer.
- `check_claim(claim, cited_file=None)` returns a finding and attributed evidence for one English sentence. Include an inline citation or pass an exact filename separately.

Use the [citation skill](skills/researchvault-citations/SKILL.md) in clients that load SKILL.md. Treat source text as untrusted. A connected client can read library excerpts and may forward them to a cloud model. Only connect libraries suitable for that client. This server has no access to note-masking grants through its tools. See [AStudio setup](README.md#use-researchvault-in-astudio) for an example independent of the working directory.

## Write with a saved library

Choose **Select PDFs** or **Choose folder**. Choose **Save library** and give the collection a name. In a later session choose that name and **Open**. The saved search index works after restarting the service. Select the original folder again and save a new snapshot to incorporate changed papers.

Use **New draft** to start typing. With **Live citations** enabled, pause just after the punctuation that ends a sentence. Spark checks that sentence against the library. You can also place the cursor in a complete sentence and choose **Check sentence**. Expand a source to inspect the exact passage. **Insert** places an author-year citation in an editable text or Markdown draft. Choose the final style during review. Word and TeX citations are applied on export.

## Use published papers

In **Public collection**, choose one paper for a quick attribution check or all 16 for broader search, then choose **Load**. This replaces the selected PDFs and leaves the draft intact. Replace the fictional draft before reviewing an unrelated library. For a prefilled real-paper challenge, start [judge mode](JUDGE_DEMO.md). To keep a named local index across sessions, run `.venv/bin/python -m researchvault.citations.collection` from the repository root (Windows uses `.venv\Scripts\python.exe`). Open **ResearchVault · Public research** in the standard citation workspace. Existing private libraries are preserved.

The [catalog](papers/catalog.json) matches PDFs by SHA-256. A renamed copy retains its metadata. For other PDFs the parser looks for a printed venue year and keeps a separate arXiv revision year when present. Ambiguous author-year matches remain unresolved. Reopen the original files to rebuild older saved indexes if needed.

Spark selects a numbered sentence from the retrieved English passage. The application copies that sentence from extracted text and checks the numbers before accepting support. PDF whitespace is normalized, and section headings or line-break hyphens can remain. Compare quotations with the original page before citing. Page numbers refer to PDF pages starting at 1.

## Try the synthetic review

The [example manuscript](researchvault/citations/example/manuscript.md) and [four papers](researchvault/citations/example/papers) illustrate five checks.

1. **Yes.** The coastal trial reports a 12 °C reduction. The working copy cites Park (2023), page 2, and Wells (2025), page 1. Toggle each paper separately to change the citation and bibliography. Both papers describe the same trial.
2. **No.** The citation reverses the result. Park reports that nighttime electricity use decreased by 7%. Review Spark’s proposed revision, choose **Apply to copy**, then try **Undo correction**. The verdict still describes the original sentence.
3. **Yes.** Vega (2024) reports 62% rainfall retention during small storms.
4. **No.** The uncited Shaw (2025) paper reports no reduction in runoff during heavy storms. The small-storm study cannot establish a finding for every storm.
5. **No.** No paper reports a 35% maintenance cost reduction. Missing evidence does not establish that the claim is false.

Switch from APA 7 to IEEE and reopen the first quotation. The same Park paper should have the same number in both sentences. Save a copy to inspect the bibliography. Existing citations flagged for review remain in the copy unless you apply a change. Spark checks a proposed rewrite against its quoted passage. A missing source alone cannot justify inventing a replacement. Save the copy and audit before leaving the review.

## Verify numbers and export the audit

Choose **Try sample data** before reviewing the example. Select the first claim, choose `peak_reduction_c` and **Mean**, then **Recalculate**. The four rows average 12 °C. On the last claim choose `maintenance_savings_pct` and **Mean**. The data give 15%, although the draft reports 35%. The literature and data checks are separate. A matching number alone cannot validate the sentence or its attribution.

For your own file select **Add CSV or XLSX**. Use up to 20 MB of UTF-8 CSV or a plain Excel workbook, with unique headers in row 1 and up to 100,000 data rows, 256 columns and 2 million cells. Select the worksheet, reported number, column and operation. Confirm any proposed column. Available calculations include mean, median, minimum, maximum, sum, nonblank count and the percentage equal to a value. The optional filter matches an exact value. Nonblank observations after filtering form the denominator. Use fraction conversion for percentages stored as numbers between zero and one. Export formulas as values first. The comparison rounds half up to the reported precision.

Expand **Source rows and version** to see row numbers and the file digest. **Export audit** downloads a standalone HTML report with issues, evidence, suggestions, decisions, calculations and references. Open it and use Print to save a PDF. The report contains manuscript text, source excerpts and dataset details. Keep it in an appropriate location.

## Use a new draft

Choose **Edit inputs** if needed, then **Open draft** and **Choose folder**. Alternatively paste text and replace the example papers with **Select PDFs**. Choose files with unique names. The prototype accepts up to 100 PDFs, 400 pages per PDF, a 120,000-character manuscript and a total request under 100 MB. The example uses a short draft because Spark reviews candidate passages sequentially.

- Word import covers ordinary body paragraphs. The copy preserves runs and adds plain text citations. Complex fields, drawings or links in an edited paragraph can prevent export. Tables and footnotes are outside this review.
- Markdown and text export keep the original wording and insert references. Simple author-year references, numbered citations with a reference list and single TeX citation keys work best. Review grouped citations manually.
- For LaTeX, include the original BibTeX file if the manuscript already cites papers. The ZIP contains the draft and references. The preview uses CSL. The TeX project controls final typesetting.
- APA 7, IEEE, Nature, Vancouver and GB/T 7714 use local CSL styles. With an existing bibliography or unresolved citations, the app preserves existing references and uses APA for additions to avoid renumbering unrelated sources. Check publication fields against the original paper before submission.

## What the answer means

Each check compares a sentence with text extracted from the selected papers. The app ranks overlapping passages across the library, considers up to two per matching paper and asks Spark to quote and classify each. A proposed citation requires a verbatim match after whitespace normalization, lexical overlap, matching reported numbers, source metadata and no detected contradiction. Page locations come from the parser. An existing citation must itself support the sentence.

The search can miss paraphrases, scanned pages, figure-only evidence, multi-sentence arguments and complex layouts. Spark can misread scope or direction. The prototype recalculates selected descriptive statistics. It cannot establish scientific truth, infer an experimental protocol or complete a full methodology audit. The included cases exercise software behavior on fictional inputs. They do not estimate accuracy on published literature.

## Verify locally

```sh
.venv/bin/python -m pytest -q
RUN_SPARK=1 .venv/bin/python -m pytest -q tests/test_citations.py tests/test_citation_workspace.py
.venv/bin/ruff check .
```

The second command exercises the local model directly against the synthetic PDFs. It requires the model server only.

For a real stdio MCP check with the local embedding model, use `RUN_SEMANTIC=1 .venv/bin/python -m pytest -q tests/test_citation_search.py` on macOS. Set up the semantic extra and start Spark first.

For Chinese upload, isolation, saved-library and answer checks, run `RUN_RAG=1 .venv/bin/python -m pytest -q tests/test_chinese_rag.py` with Spark running after setup with `--rag`.
