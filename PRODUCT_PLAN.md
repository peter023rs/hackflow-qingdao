# ResearchVault | HackFlows Qingdao product plan

**AI research and model evaluation · Five people**

ResearchVault helps AI researchers turn local benchmark results into a short paper. A researcher can select a claim, inspect the prompts behind it and see whether the conclusion changes when timed-out requests count as failures.

**The hackathon pitch** is to use ResearchVault to evaluate the model that helps write the paper. Aim to run Spark X2.6-4B alongside Llama 3.1 8B. Researchers can change the scoring rule and see which claims need revision.

## Three features to ship

### 1. Draft a short paper from local evidence

Import one benchmark CSV, a research question, experiment notes and up to five searchable reference PDFs. The author confirms the prompt ID, model, task category, outcome and scoring rule. An existing manuscript is optional.

Produce one editable Markdown draft with a working title, a cited background paragraph, a methods summary from the notes and a calculated Results paragraph. Link literature statements to quoted pages and numbers to a saved calculation. Leave a visible gap wherever evidence is missing. The author reviews every proposed sentence.

### 2. Verify a claim against the original records

Select a generated comparison or a sentence from one existing manuscript PDF. Show the exact source passage, applicable methods or notes, confirmed columns and filters, and correct/total counts by model and task. Let the author inspect individual prompts, responses, timeouts and excluded IDs locally.

Show **Supported**, **Contradicted** or **Insufficient evidence** for the selected comparison and sample. If a reported number disagrees with the calculation, display both. Changing a source file or mapping marks the check stale until rerun.

### 3. Test exclusions and revise the sentence

Keep the reported sample visible while the author switches to all records. Show how the rates and the percentage-point gap change, highlight the affected phrase and offer a replacement for approval. Preserve the original PDF and keep the baseline calculation unchanged.

Offer a count slider only when every excluded record has the same model, task category and known score under the alternative rule. Otherwise show the two complete samples. A tie no longer supports “higher” but is distinct from a reversal. The researcher decides which scoring rule the study requires.

## Technology and team ownership

**One local application.** AStudio provides the workspace. A Python process reads the project files and serves a self-contained interactive report. No hosted backend, account system or model training is required for the MVP.

### 1. Local AI and integration
Use an AStudio Skill to call fixed Python tools over local MCP (Model Context Protocol) via STDIO. Try Spark X2.6-4B first, with Llama 3.1 8B via Ollama as the fallback. Test each candidate on column mapping, a missing flag and unsupported claims. Keep the model choice provisional until it passes on the target laptop.

### 2. Document search and RAG
Extract text by page with PyMuPDF. Use local BGE-small-en-v1.5 embeddings and Chroma for retrieval-augmented generation (RAG) across the reference papers. Combine semantic retrieval with exact matching for quotes and numbers. Return file, page and verbatim passage for each citation. If indexing fails, fall back to keyword search and author-selected passages.

### 3. Data analysis and verification
Use DuckDB and Python for fixed queries, unique prompt-model pair and field checks, filters, counts and rate differences. Compare exact fractions before rounding. Save file hashes, confirmed mappings, filters and counts under a run ID. Block the affected calculation on duplicate pairs, missing attempts, unknown outcomes, empty comparison groups or a missing inclusion flag. Never guess a field or let the model execute generated SQL.

### 4. UI and full-stack development
Build one HTML/CSS/JavaScript report with a draft pane, an evidence pane and a scenario control. The Python backend supplies the baseline and valid scenarios as structured data. Update the local preview immediately as the slider moves. Show the old and proposed wording together and write an approved change only to a new Markdown version.

### 5. Drafting and evaluation
Use a fixed paper template. Let the local model suggest field mappings and draft prose from retrieved passages and notes. Render all numerical sentences from verified results. Require author confirmation of citation relevance. Omit causal, significance and novelty claims. Check synthetic cases against a separate answer key.

## The benchmark paper

**Working title** · How timeouts change the reported accuracy of local language models

**Why AI research first?** The team can produce its own experiment on a laptop, check each answer against a key and test whether the scoring rule changes the conclusion. The same workflow could later check manufacturing defect rates, educational pass rates or clinical recovery rates. Experimental physics would need additional support for continuous measurements and uncertainty.

**Run a real comparison.** Prepare 30 field-extraction prompts and 20 short reasoning questions with unambiguous answers. Freeze the answer key, prompt format, deadline and decoding settings before the run. Give both models the same prompts on the same laptop, one attempt per prompt. Record model version, quantization, runtime and hardware. Use a deterministic scorer and inspect mismatches manually.

**Keep one row per attempt.** Save prompt ID, model, task, expected answer, response, latency, status, correctness and inclusion flag. Distinguish recorded timeouts from missing logs. A missing row or unscorable response blocks the affected result. Keep the evidence local and record any manual correction.

**Report both denominators.** Show correct answers divided by completed responses and correct answers divided by all scheduled attempts, with documented timeouts scored as failures in the second metric. Show completion counts alongside accuracy. Intermediate slider positions illustrate sensitivity only. For the real experiment, show the observed result even if the ranking stays the same.

## Outside the MVP

- **Full paper automation.** Defer long literature reviews, Discussion and Conclusion generation, reviewer letters, journal formatting and Word or LaTeX export.
- **General statistics.** Limit this release to one binary score, two models and one task-category field. Defer multi-model rankings and automated benchmark orchestration, regression, significance tests, causal inference, imputation and predictive ML.
- **Broader ingestion.** Defer scanned PDFs, OCR, web literature search, spreadsheet joins, multilingual drafting and manuscript-wide claim detection.
- **Collaboration and deployment.** Defer cloud sync, shared accounts, automatic submission, anonymization and use with real sensitive data. Use team-authored, nonsensitive prompts and public references. Keep synthetic fixtures separate from measured runs.
