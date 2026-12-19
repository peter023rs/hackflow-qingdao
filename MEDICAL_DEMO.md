# Medical note masking demo

**Use fictional examples only.** This is a local experiment with short plain-text excerpts. It is not a clinical system or a de-identification guarantee. No real patient records were used. The live edit sends the approved masked excerpt and fixed editing instructions to OpenAI through the signed-in Codex CLI. It uses account quota. The original and private mapping stay on your computer. Masking can miss identifying details. Keep this workspace, the model endpoint and any MCP client isolated from real data and untrusted code.

**New laptop?** Follow the [Mac and Windows quick start](README.md) first. The commands below the walkthrough are for starting the components manually.

## Study keyword bias in fictional notes

Open [Cohort study](http://127.0.0.1:8765/cohort.html) from the note workspace. Choose **Classify with Spark**. Each line is a separate fictional note. The local model labels the patient’s cough as current, denied, resolved, family only, uncertain or unmentioned. The keyword check counts literal English cough variants or 咳嗽 once per note.

Review the labels against the text and change any mistakes. The eight examples contain seven keyword hits and three current symptoms. Four keyword hits describe a denial, a resolved symptom, a relative or uncertainty. These are synthetic note counts. They do not establish clinical prevalence or classifier accuracy.

**Save counts** exports only the counts as JSON. No notes enter the PDF index. The optional **Preview for OpenAI** builds a fixed analysis prompt using aggregate counts alone. It asks for a comparison, limitations and a validation step. Check the prompt before approving. Small groups can be identifying, even in aggregate. A one-use ticket expires after three minutes. No cloud request is made on cancel. The local chart and counts work offline.

## Show a live cloud edit

Open [ResearchVault](http://127.0.0.1:8765/) and refresh if an older tab is open.

1. Choose **Follow-up visit** or **中文复诊记录**. Show how the local Spark scan and the rules replace names, dates, record numbers and facilities. Inspect the full copy for errors and indirect identifiers.
2. Tick the fictional-data checkbox and choose **Review & send to OpenAI**. The preview shows the selected model and the complete ResearchVault prompt. Point out the placeholders. **Cancel** makes no cloud call.
3. Select **Send once to OpenAI**. The local broker reads the approved text via MCP, passes it to OpenAI via Codex and submits the proposed revision through MCP. The app displays the response time and highlights wording changes. The prompt approval expires in three minutes and cannot be reused. The live demo uses the laptop’s signed-in Codex account, network settings and model access.
4. Choose **Restore locally**. Check the restored name, date, clinic and meaning. For the failure case, change one placeholder in the returned text and press **Restore locally** again. Restoration should be blocked.
5. If connectivity fails, use **Try a local edit**. This is a labeled simulation. A cloud failure never silently switches to local output or another provider. A timeout does not retract a request already sent.

The browser sends the private review to the loopback service to reconstruct the preview. A one-use ticket binds the prompt, provider and model. The local broker uses the existing masked-copy and submission tools. The Codex process receives the approved ResearchVault prompt over stdin in an empty temporary directory, without the mapping or MCP grant. It runs in ephemeral, read-only mode with shell, apps, plugins, web search and hooks disabled. Codex supplies its own system context and service metadata. The preview is the application prompt, not a capture of the full network transmission. This is not a guarantee of provider retention or clinical privacy.

Verified on this Mac with Codex CLI 0.177.4, ChatGPT sign-in and gpt-6.3-astra. Check the launcher's sign-in message before going on stage. No Claude account is required. The rehearsal screenshots show the [approval step](output/medical-demo/chinese-approval.png) and the [live return and local restoration](output/medical-demo/chinese-restored.png).

## Manual startup on the demo Mac

Use Python 3.12 and run `uv sync --locked` from the project root. With the model already downloaded, start the following in separate terminals. Skip a command if that component is already running and you have verified its identity.

```sh
cd "$HOME/Models/Spark-X2.6-4B"
./llama-b13435/llama-server -m Spark-X2.6-4B-Q4_K_M.gguf \
  --alias spark-x26 --host 127.0.0.1 --port 18088 --offline \
  --jinja --reasoning-format deepseek --ctx-size 8192 --parallel 1 --no-webui
```

```sh
# From the researchvault project root
uv run --locked --offline python -m researchvault.app
```

Open [the review workspace](http://127.0.0.1:8765/). Both servers listen on loopback. Stop each with Ctrl+C in its own terminal. Local processes can still access loopback, so use a trusted machine.

1. **Scan.** The first example automatically runs through Spark and local patterns. Pick “Address review” and check the name as well as the address. Add any missed exact text manually. All exact occurrences of the same text get the same placeholder. Resolve overlapping matches before proceeding. Only selected items will be replaced.
2. **Review.** Inspect the entire masked text. Changing the source or any selection invalidates the preview and any active grant. The checkbox enables copying, the cloud preview or a local MCP grant. It does not make the content anonymous. No approval is needed to test local restoration.
3. **Test an edit.** Click “Try a local edit” to apply an example wording change, or paste a proposed edit. Click “Restore locally”. Try changing a token, moving it to another line or altering a numeric value. The tool blocks those changes. Review all meaning, units and attribution manually. Saving the reviewed text creates a plaintext local file.
4. **Restart.** Use “Save encrypted review” with a unique passphrase of at least 12 characters. The .rvault file stores the original and selected replacements, not your pending edit. Store the edited masked paragraph separately. Restart the app, reopen the .rvault file, paste the edit and restore. The file uses scrypt and authenticated Fernet encryption. Do not send the file, password or restored text to an editor. Use a nonsynced download location. A lost passphrase cannot be recovered.

## Edit with AStudio

Use only fictional notes. AStudio may send the masked copy to its cloud model. The AStudio handoff is separate from **Review & send to OpenAI** and from the cohort study.

1. In the note workspace, scan an example and inspect the entire masked text. Resolve missed details and check the fictional-data box.
2. Expand **AStudio and local MCP** and choose **Approve for AStudio**. This grants one read and one submission for ten minutes. No token is needed in the chat.
3. In a new AStudio task choose `@researchvault-privacy` and request an edit. Back in the browser choose **Check for reply**, inspect the changes and choose **Restore locally**. Choose **Revoke** to cancel outstanding access. Revocation cannot recall a copy already read.

The bridge reads a temporary bearer key, local port and expiry metadata from `~/.researchvault/astudio-grant.json`. The file contains no note or mapping. The local service removes it on submission, revocation or expiry. An abrupt shutdown can leave an unusable key on disk. Any process with access to the key can use its limited grant, so use a trusted device. Only one AStudio approval can be pending at a time. For setup see the [AStudio instructions](README.md#use-researchvault-in-astudio).

## Test a restricted MCP exchange

Choose “Approve MCP access” after checking the preview. Configure a trusted local stdio test client with the absolute path to this project's `.venv/bin/python`, arguments `-m researchvault.bridge`, working directory set to the project root and the temporary grant in its `RV_GRANT` environment variable. Never paste the grant into a chat or commit it. One read and one submission are allowed for ten minutes, or until revoked or the local server stops. A grant is a bearer credential, not a client identity check.

The [privacy skill](skills/researchvault-privacy/SKILL.md) describes this one-use editing workflow for compatible clients. Only `get_masked_copy()` and `submit_edit(edit)` are exposed. The submitter receives a receipt. The author uses “Check for reply” in the browser, then checks and restores the text privately. The integration test below runs a real local stdio client with a simulated editor. It does not contact ChatGPT or Claude Code. MCP restrictions cannot constrain other filesystem, shell or network access a client has.

## Repeat the checks

```sh
uv run --locked python -m pytest -q tests/test_medical.py tests/test_medical_cloud.py
# With both local servers up
RUN_SPARK=1 uv run --locked python -m pytest -q tests/test_medical_stdio.py
uv run --locked python -m researchvault.evaluate
```

The evaluation overwrites `medical-evaluation.json` with the individual fictional cases and predictions. It runs separate tasks for verbatim identifier detection and classification of one target finding per note. Scoring counts unique exact strings per note, regardless of category. It does not validate real clinical accuracy. A failed model scan gets no model credit, and the UI blocks that preview. Rules can still be scored separately. These are small, author-written examples with no independent clinical validation.

The demo does not guarantee recognition of rare diagnoses, identifying combinations, aliases or semantic edits. Text, clipboard contents and downloads remain accessible to the local user. It handles plain-text excerpts only. Image redaction, full datasets and clinical deployments are outside this demo.

## Local test results, 18 December 2026

Tested Spark X2.6-4B Q4_K_M with llama.cpp b13435 on an Apple M5 Pro, 24 GB. Thinking was disabled, temperature was zero and schema-constrained JSON was required. There was one model call for extraction and one for contextual classification per note.

- The initial prompt on 20 fictional notes found 22 of 40 exact identifiers. Local patterns raised that count to 30. The model classified 19 of 20 findings correctly. See [baseline responses](medical-baseline.json).
- After reviewing those cases, the prompt was changed to include English and Chinese examples and the rules were extended for numeric sample IDs. On the same 20 notes, the revised model found 35 of 40, or 38 with local patterns. Both remaining name boundaries included the doctor’s title. This is a development result.
- Eight additional notes were first tested after selecting the new prompt. Spark found 13 of 16 exact identifiers. With local patterns, the tool found all 16 but also marked “Referral”. The context check got 6 of 8 right. It missed a relative’s asthma history and described a resolved fever as present. See the entries marked “fresh” in [the evaluation](medical-evaluation.json).
- Across the 28 notes, the final run gave 48/56 exact identifiers for Spark alone, 54/56 with rules and 25/28 finding statuses. Median model extraction time was 0.54 seconds. Exact match scoring penalizes an extra title even when the whole name is covered. The final rule cleanup removed a redundant substring inside an MRN. Rule results were recomputed from the saved notes without changing model answers.

These numbers describe the selected examples only. In particular, the absence of an exact-match miss on eight additional notes does not estimate the likelihood of leaking patient data. No patient chart, real institution, external editor, or clinical trial was involved.
