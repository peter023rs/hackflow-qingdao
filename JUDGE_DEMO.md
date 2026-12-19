# ResearchVault | 让每个数字都能回到原文

**现场开场**　“41.8 这个数字确实出现在论文里，作者和年份也对。把它写成英译德的成绩，引用还成立吗？”

## Three-minute stage run

**0:00 to 0:25 · 抛出问题**　直接打开[评审页](http://127.0.0.1:8769/)。让评委先读英文原句。说明这是一句刻意放错翻译方向的测试稿，PDF 来自真实论文。可从会场按 **J** 进入引文挑战。

**0:25 to 1:20 · 看智能体怎样核查**　点击 **Copy public task**，在 AStudio 新建任务并选择 `@researchvault-public`，粘贴后运行。展示检索、核查、原页比对和改写复核的工具返回。现场账号不可用时，展开 **Inspect recorded AStudio CLI calls**，明确说这是之前的本地运行记录。点击 **Review with Spark** 仍可现场独立核查。

**1:20 to 2:05 · 打开原文**　用 **Open PDF** 展示[论文](papers/paper5-transformer-attention.pdf)第 8 页 6.1 节。第 1 页摘要也可对照两种翻译方向。英译德是 28.4 BLEU，41.8 属于英译法。2017 是会议年份，2023 是这份 arXiv 修订版的年份。点击 **Apply to copy**，再用 **Export audit** 保存证据。原始判断保留，修改写入副本。

**2:05 to 2:45 · 让评委改题**　点击 **Edit inputs**。请评委改数字、换一篇公开论文，或提供一页可搜索的英文 PDF。核对页码、条件和原句。如果没有证据，明确报告无法核实。切换论文后请同时替换测试句。**Copy public task** 只复制内置示例，手写内容不会自动发往 AStudio。

**2:45 to 3:00 · 收尾**　“研究者需要知道一句话有哪一页支持、哪一项需要改、哪一步还得自己验证。ResearchVault 把这些证据留在本地，最后由作者决定是否修改。” 有余时间再展示虚构病历脱敏和测量数据复算。

## Setup

- From a checkout, run `./start.sh --judge` or `.\start.cmd --judge`. First launch may download the 3.54 GB Spark model. For the same search engines as this Mac, first run `./setup.sh --semantic --rag` or `.\setup.cmd --semantic --rag`. Without optional models, search falls back to keywords and Chinese TF-IDF.
- Before going on stage run `./start.sh --judge --check` or `.\start.cmd --judge --check`. This sends the actual PDF and claim through the local review API and expects a contradiction supported by 28.4. The check exits and stops only services it started. Run the normal command for the live session.
- Use **Public collection** to choose from [16 PDFs](papers/README.md). The judge view blocks saved-library access. It still accepts manual uploads, so use only material suitable for projection. The [regular workspace](http://127.0.0.1:8766/) retains saved library access. Restart older citation servers to pick up the new backend.
- For a second challenge choose *TruthfulQA*, then try “The benchmark comprises 817 questions that span 38 categories.” Change 38 to 83 and compare the PDF. This example is in the development set. Invite the judge to choose a different sentence for a blind test.

## AStudio

1. The launcher writes `output/astudio/researchvault-public.json` with this machine's Python and repository paths. Import it in **插件 → 添加插件 → 配置 MCP 服务器**. Upload [the Skill ZIP](output/astudio/researchvault-public.zip) under **上传技能**. On the configured Mac these entries are already installed. Restart Desktop if it was open during installation.
2. Select `@researchvault-public` in a new task. Use **Copy public task** from the judge view. Desktop may use a cloud model and account credits. Keep private drafts, notes and data out of the task. The public server accepts only files from the checked catalog. Set its optional `RV_PUBLIC_PAPER` environment variable to one exact catalog filename to restrict the session further.
3. Expand the tool calls. `search_public_paper` retrieves leads. `verify_public_claim` checks a sentence against one selected paper. `confirm_public_quote` reopens the PDF and checks its text and page. The agent then calls `verify_public_claim` on the revised claim. For a different task, `list_public_papers` supplies available filenames. Chinese papers support search. English papers also support claim audits.
4. To repeat the local command-line run on Apple silicon, leave the judge server running and use `.venv/bin/python -m benchmarks.astudio_local` from the repository root. It requires AStudio's bundled `acode-darwin-arm64` client and memory for an additional local Spark context on port 18089. It uses an isolated temporary profile, one public PDF and an explicit workflow prompt. Watch actual tool outputs in the terminal. A different client version or model may make different choices.
5. The [recorded calls](researchvault/citations/web/astudio-run.json) came from AStudio's bundled CLI with local Spark, using the explicit prompt. They establish the MCP sequence. Desktop Skill selection and cloud authentication are separate checks. The [sample browser audit](output/astudio/transformer-audit.html) is an independent local review.

## Evidence and limits

Run `.venv/bin/python benchmarks/run.py` or `.venv\Scripts\python.exe benchmarks\run.py` with Spark running. The [18 labeled cases](benchmarks/claims.json) cover eight English PDFs, eight supported claims, eight contradictions, one missing attribution and one unsupported claim. The runner calls the public MCP server via stdio and reopens every quoted PDF page. A correct rejection without the expected contradictory evidence fails the case. Inspect each verdict, source page and elapsed time in the [result file](output/public-benchmark.json).

The recorded run passed 18 of 18 cases and matched 24 of 24 quotations. These cases guided development. A separate [eight-case set](benchmarks/holdout.json) covers engineering design, psychology, language benchmarks and medical imaging. Run the same command with `--holdout` to repeat it. The [first run](output/public-holdout.json) passed 8 of 8 cases with 11 of 11 quotes matched. Both sets are small, manually selected checks. They do not measure blind-test accuracy. A match confirms the location of words in a PDF. It cannot establish that the study was sound or independently reproduce the experiment. Scans, figures, complex tables, sentence boundaries and subtle scope changes still need human review.
