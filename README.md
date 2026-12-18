# ResearchVault

Mask a fictional medical note with Spark X2.6-4B, review the exact text an editor would receive, and restore the approved changes locally. Use synthetic examples only. Masking can miss sensitive details.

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

## Enable live OpenAI editing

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
