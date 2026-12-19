# ResearchVault

[中文项目介绍与技术架构](README.md) · LocalMind · HackFlows S1 Qingdao

[![The HackFlows Qingdao 3D hall, with sunlight falling across the desks and the main stage](output/visuals/hackflow-qingdao/07-Hall-preview.webp)](output/visuals/hackflow-qingdao/07-Hall.webp)

<p align="center">
  <a href="output/visuals/hackflow-qingdao/04-Entrance.webp"><img src="output/visuals/hackflow-qingdao/04-Entrance-preview.webp" width="32%" alt="The facade of the Qingdao Industrial Internet Convention and Exhibition Center and parked cars"></a>
  <a href="output/visuals/hackflow-qingdao/08-Sunset.webp"><img src="output/visuals/hackflow-qingdao/08-Sunset-preview.webp" width="32%" alt="Low evening light across the workstations"></a>
  <a href="output/visuals/hackflow-qingdao/09-Night.webp"><img src="output/visuals/hackflow-qingdao/09-Night-preview.webp" width="32%" alt="Stage and ceiling lights reflected in the central aisle at night"></a>
</p>

*The reconstructed HackFlows Qingdao venue. Below the main hall are the entrance, sunset and night views. Select any image for the full 4K render.*

[Watch the walkthrough](output/protocol-zero/venue-to-vault.webm) · [Explore the venue](#open-the-localmind-demo) · [Rendering notes](game/README.md#reference-material-and-rendering)

Three local workspaces share Spark X2.6-4B.

- [Citation review](CITATION_DEMO.md) searches Chinese and English PDFs and answers questions with source quotations. Manuscript checks use English drafts and English papers.
- [Privacy review](MEDICAL_DEMO.md) masks fictional notes for editing. Its cohort study compares keyword counts with reviewed symptom labels. Masking can miss sensitive details. Use fictional notes only.
- [Scientific analysis](SCIENTIFIC_DEMO.md) checks reported errors against CSV or XLSX measurements and plots local results. Run `.\start.cmd --scientific` on Windows or `./start.sh --scientific` on macOS.

## Run the public-paper challenge

Run `./start.sh --judge` on macOS or `.\start.cmd --judge` in PowerShell. The [judge view](http://127.0.0.1:8769/) opens a deliberately misattributed translation score from *Attention Is All You Need*. Choose **Review with Spark**, inspect the source, then apply the change to a copy. Saved libraries are inaccessible in this view. No account is required for the local review.

The [judge guide and Chinese pitch](JUDGE_DEMO.md) cover AStudio, the [16 public PDFs](papers/README.md), blind tests and the [benchmark](output/public-benchmark.json). The venue also starts this view. Press **J** and choose **Citation challenge**.

## Open the LocalMind demo

Run `./start.sh --game` on macOS or `.\start.cmd --game` in Windows PowerShell. This builds the [three-minute game](game/README.md), starts the three workspaces and opens [the venue](http://127.0.0.1:8767/venue.html). Install Node.js 22.12+ with npm and use a browser with WebGL 2. The first build downloads npm dependencies.

Choose **Play intro**, finish the LocalMind conversation or select **Skip to demo**. The laptop opens the [research workspace](http://127.0.0.1:8767/?from=venue). Select **Paper processing** to mask and edit the fictional note, or **Citation analysis** to check the two claims against the original PDFs. Complete both in either order to read the revised draft. Choose [Scientific analysis](http://127.0.0.1:8767/?from=venue&tool=science) to check the separate hardness example with Spark or open the CSV/XLSX workspace. See the [rehearsal guide](game/README.md#meet-localmind).

In the [standalone Protocol Zero game](http://127.0.0.1:8767/), press **E** to travel to the next objective and **E** again to interact. Press **G** for narrated architecture diagrams, **B** to inspect the demo database, or **P** for presenter controls. Choose **Simulate edit locally** for a rehearsal without a cloud call. The mission uses a fictional case and two synthetic studies. No document is published.

## Start the demo

Clone the repository or pull the latest `main`. The first launch installs the Python environment and native llama.cpp runtime, downloads the 3.54 GB Spark model, then opens [the local review screen](http://127.0.0.1:8765/). Allow at least 6 GB of free disk space and a reliable internet connection for setup. Docker is unnecessary.

**MacBook** · Double-click `start.command` from a Git checkout, or run in Terminal from the repository folder.

```sh
./start.sh
```

**Windows 10/11, 64-bit** · Double-click `start.cmd` or run in PowerShell from the repository folder.

```powershell
.\start.cmd
```

Keep the terminal open. Press Ctrl+C there to stop the services the launcher started. If you already have both services running, the launcher opens the browser and exits. For an offline rehearsal, select **Try a local edit** and **Restore locally**.

Choose **Cohort study** in the note workspace to try the eight-note study. Only the optional interpretation uses a cloud service. The preview contains fixed instructions and aggregate counts.

## Start citation review with semantic search

The commands below install both optional search models, then start [Citation review](http://127.0.0.1:8766/). On later runs use just the start command. Leave the first terminal open if the two apps share a running Spark process. Restart older workspaces after upgrading.

**macOS**

```sh
./setup.sh --semantic --rag
./start.sh --citations
```

**Windows PowerShell**

```powershell
.\setup.cmd --semantic --rag
.\start.cmd --citations
```

Choose **Try a Chinese question** in the example library. Spark should quote the fictional 68% result from page 2, section 2.2. For your own papers, choose **Select PDFs** and ask in the language of the source.

- `--rag` installs Chroma, Sentence Transformers, PyMuPDF and the checksum-verified Chinese BGE model (about 96 MB plus Python packages including PyTorch). Without it, Chinese search uses TF-IDF unless the same model and runtime are already cached.
- `--semantic` installs ONNX Runtime, sqlite-vec and a checksum-verified 83 MB MiniLM archive for English search. It needs native Python 3.12 wheels and SQLite extension loading. English search also works with keywords alone.

You can omit either or both setup flags. Check the active mode beside your indexed papers. See [the citation walkthrough](CITATION_DEMO.md) for storage, MCP setup and limitations.

## Use ResearchVault in AStudio

The [AStudio plugin center](https://agent.xfyun.cn/studio-guide/features#插件中心) supports local stdio MCP servers and Skill ZIPs. On the configured Mac, restart AStudio after configuration changes and sign in. In a new task type `@` and select a ResearchVault Skill. Only connect data appropriate for the client and its cloud model.

- **Citation review** uses `researchvault-citations`. Start Spark and try “用 ResearchVault 查询示例文献，屋顶花园在小雨中保留了多少雨水？请给出英文原句、文件名和页码。” The example answer is 62% from Vega-2024.pdf, page 2. The example papers are fictional. See [library selection](CITATION_DEMO.md#connect-a-local-mcp-client) to switch to an approved saved library.
- **Masked editing** uses `researchvault-privacy`. First [approve one fictional excerpt locally](MEDICAL_DEMO.md#edit-with-astudio). In AStudio ask “请润色刚刚授权的虚构脱敏病历，保留所有占位符并提交修改。” Return to the browser to check the reply and restore the text locally.
- **Public paper audit** uses the [public Skill](skills/researchvault-public/SKILL.md) with a separate, read-only MCP server. See [setup and evidence](JUDGE_DEMO.md#astudio). It never opens the private library or the fictional note service.

For another computer, install the local model and Python dependencies first. Under **插件 → 添加插件 → 上传技能**, import the [citation ZIP](output/astudio/researchvault-citations.zip) and [privacy ZIP](output/astudio/researchvault-privacy.zip) separately. Under **配置 MCP 服务器**, use the JSON below with this computer’s absolute Python and checkout paths. On Windows use `.venv/Scripts/python.exe` and forward slashes in the paths. Keep the checkout in a trusted directory. Never put a grant, an original note or login credentials in the config.

```json
{
  "mcpServers": {
    "researchvault-citations": {
      "command": "/path/to/hackflow-qingdao/.venv/bin/python",
      "args": ["-P", "-m", "researchvault.citations.bridge"],
      "env": {"PYTHONPATH": "/path/to/hackflow-qingdao"}
    },
    "researchvault-privacy": {
      "command": "/path/to/hackflow-qingdao/.venv/bin/python",
      "args": ["-P", "-m", "researchvault.bridge"],
      "env": {"PYTHONPATH": "/path/to/hackflow-qingdao", "RV_ASTUDIO": "1"}
    }
  }
}
```

The skills are in [skills](skills/). To refresh a ZIP after editing its Skill, archive that folder’s `SKILL.md` at the root of the ZIP. To disconnect, remove the two ResearchVault entries in AStudio and revoke any outstanding approval in the browser.

## Enable optional OpenAI editing and cohort interpretation

This is optional. Run setup with `--cloud` to install the native Codex CLI if needed and sign in with **your own account**. Restart the app afterwards. A sign-in only proves authentication. Your account must also have access to the configured model.

**macOS**

```sh
./setup.sh --cloud
./start.sh
```

**Windows PowerShell**

```powershell
.\setup.cmd --cloud
.\start.cmd
```

Check the masked preview carefully before clicking **Review & send to OpenAI**. Only **Send once to OpenAI** requests a live edit. The approved excerpt goes to a cloud service and consumes account quota. Keep original notes, private review files and credentials off GitHub. See the [demo guide](MEDICAL_DEMO.md) for the full walkthrough, MCP and limitations.

## Installation details

- Apple Silicon uses the Metal build. On Intel Macs, install [Homebrew](https://brew.sh/) first or supply a Spark-compatible `llama-server` on PATH. Setup uses Homebrew if needed.
- Windows uses a CPU build for x64 or ARM64, without a CUDA dependency. It requires Windows PowerShell and curl.exe. If the runtime reports missing MSVC DLLs, install the [Microsoft Visual C++ Redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist) for the machine.
- Setup uses [uv](https://docs.astral.sh/uv/) to install Python 3.12 if missing and synchronize `uv.lock` into `.venv`. It uses a private copy of uv if there is none on PATH. Run `./setup.sh` or `.\setup.cmd` after pulling dependency changes or to resume a failed install.
- Model assets stay under `~/Models/Spark-X2.6-4B` or `%USERPROFILE%\Models\Spark-X2.6-4B`. To change this, set `RV_MODEL_DIR` before both setup and launch. The installer checks the SHA-256 of the [Spark GGUF](https://huggingface.co/XHToken/Spark-X2.6-4B-GGUF) downloaded from ModelScope or Hugging Face. For a slow connection, copy the verified `Spark-X2.6-4B-Q4_K_M.gguf` file there in advance. Do not copy another person's Codex configuration or credentials.
- If ModelScope is slow, run `RV_MODEL_SOURCE=huggingface ./setup.sh` or set `$env:RV_MODEL_SOURCE="huggingface"` before setup in PowerShell. Both sources use the same expected SHA-256.
- For limited or virtual GPU support, stop any existing model server and use `./start.sh --cpu` or `.\start.cmd --cpu`. A slow scan can take up to three minutes.
- Run `./start.sh --check` or `.\start.cmd --check` after setup to start the local servers, request a synthetic Spark scan and exit. This does not make a cloud edit. Use `--no-browser` for a normal launch without opening a tab. The local web app uses port 8765 and Spark uses 18088. Stop unrelated processes on those ports before starting.
- The [manual platform check](https://github.com/peter023rs/hackflow-qingdao/actions/workflows/native-demo.yml) runs on clean macOS and Windows hosts. It downloads real weights and makes no cloud edit.
