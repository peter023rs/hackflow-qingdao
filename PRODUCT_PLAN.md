# ResearchVault | Cite sources and check research claims locally

**HackFlows Qingdao · Five people · 24-hour prototype**

The researcher opens a manuscript, selects a local folder of papers they used, and optionally adds experimental data and study records. ResearchVault inserts citations for claims supported by those papers, builds a bibliography in the chosen style, and checks whether the author's conclusions follow from the evidence. The core workflow runs offline and preserves the original files.

## Cite a manuscript from a folder of papers

**Inputs and outputs.** The first release supports English manuscripts and searchable English PDF papers. Flag other languages as outside the review and skip translation. Prioritize Word (`.docx`) and LaTeX (`.tex` with `.bib`) manuscripts, with Markdown for simpler drafts. Write changes to a separate local copy, preserving the original manuscript, bibliography and papers.

1. **Read the library.** Identify each paper and its bibliographic details from the local files. Retain page locations for passages, tables and figures. Report unreadable files and missing metadata so the author knows what could be checked.
2. **Search for support and counterevidence.** Separate prior findings, borrowed methods and the author's own results, even when they share a sentence. For each claim, search the entire selected library for both supporting and conflicting findings, including papers the manuscript never cites. Compare populations, methods, comparisons and outcomes before treating two findings as contradictory. Show the relevant passages from both sides and explain differences that affect the conclusion. Never settle a disagreement by counting papers.
3. **Audit existing citations.** Check whether each cited work supports the words attributed to it. Flag incorrect attribution, unsupported wording and contradictory findings. If the cited paper is missing from the folder, explain that the citation could not be checked. Preserve the author's reference for review.
4. **Insert missing citations automatically.** Place each reference beside the claim it supports in the working copy. If the available papers only discuss the topic, support a narrower statement or contradict the claim, mark it **Citation needed** and explain the gap. Never invent a reference. Online literature discovery is outside the initial workflow.
5. **Review individual changes.** Selecting a citation opens a sidebar showing the paper title, authors, highlighted passage, PDF page and relevant figure or table. Explain how the evidence bears on the claim. Let the researcher accept or reject each proposed citation or correction independently.
6. **Switch styles in one action.** Use Citation Style Language (CSL) to format in-text references and the bibliography in APA 7th, IEEE, Nature, Vancouver or GB/T 7714. Retain the link to the same paper and passage across style changes. Keep private file paths and raw records out of the bibliography.

**Example.** A draft says “We used the matching procedure from an earlier study and missed 4 of 23 connections.” Cite the earlier paper immediately after the method description. Link the second clause to the author's own records and show the calculation, 4 ÷ 23 = 17.4%. The earlier paper cannot establish the outcome of this experiment.

## Check each conclusion

Ask one question per claim, **“Does the available evidence support this claim as written?”** Show only **Yes** or **No**, followed by a short explanation. Do not show a confidence score or a scale of verdicts.

- **Yes** means the evidence supports the full claim. Link to the relevant passage or calculation.
- **No** means the available evidence does not establish the full claim. If a source contradicts the claim or supports only a narrower statement, show the relevant passage or calculation and explain the difference. If evidence is missing, say “Insufficient evidence to verify this conclusion” and identify what is missing. Never infer that a claim is false solely because a source is missing.

For each quantitative claim, show the manuscript passage, dataset version, columns, included and excluded records, filters, formula, executable calculation and recalculated result when available. A result reported by another paper can be attributed to that paper even when its underlying data are unavailable. State explicitly whether the result was independently reproduced.

- **Numerical accuracy.** Compare like measures using the same units, denominator, cohort and rounding. A rate rising from 44% to 52% increases by 8 percentage points, or about 18% relative to baseline.
- **Research methodology.** Compare the stated protocol with the records used in the analysis. Flag unexplained exclusions, selective reporting and comparisons between incompatible groups. Explain how each issue affects the specific claim. A calculation can reproduce exactly while the conclusion still gets **No**. Identify the missing justification without inferring misconduct.
- **Statistical validity.** Check whether the analysis justifies claims about significance or uncertainty. A higher observed rate alone cannot establish significance.
- **Logical validity.** Check whether the study design justifies causal language and whether the conclusion extends beyond the tested population. An overall improvement can coexist with worse performance in one subgroup.

For example, if the data show four missed connections out of 23, “The tool missed 17.4% of connections” gets **Yes**. “The tool detected 17.4% of connections” gets **No**. Explain that the percentage measures misses and show the four records. Offer a cited revision when the evidence warrants one and let the author approve any wording change.

## Demo and acceptance checks

Open a draft with an uncited method, an original result, an overgeneralization and an existing citation that reverses a paper's finding. Include a relevant paper and a plausible but unrelated paper in the folder. Inspect the automatically inserted citation, reject a proposed change and switch styles. Check the bibliography and reopen the same highlighted passage. For the reversed finding, show the conflicting text and offer a cited correction for approval. Reproduce the original result from the data and review a narrower conclusion.

Check the reversed finding twice. With the paper present, expect **No** and a link to the contradictory passage. Remove the paper and repeat with no other relevant evidence. Expect **No** with “Insufficient evidence to verify this conclusion” and the missing paper's title. Preserve the existing reference and omit any stale passage link. For an uncited method with no supporting paper, show **Citation needed** beside the text. Confirm that the original files are unchanged.

Test three additional cases independently.

- **Uncited counterevidence.** The draft says all studies found an improvement. An uncited English paper in the folder reports a decline under comparable conditions. Expect **No** for the universal claim and links to both findings. A narrower statement accurately attributing the first study's result can still receive **Yes**.
- **Unexplained exclusions.** The draft reports 90% success across all 100 trials. The analysis includes 81 successes in 90 trials and silently excludes 10 failures. Expect **No** with both calculations, 81/90 = 90% and 81/100 = 81%, and a link to the excluded records.
- **Language scope.** Add a non-English paper to the folder. Confirm the review identifies the skipped file and neither translates nor automatically cites it.

Evaluate source selection, citation placement, bibliography formatting, recalculation and Yes/No answers separately against a human-reviewed answer key. Count incorrect citations and missed citations separately. Include cases where the correct action is to leave a claim uncited.

## Optional extension - reversible masking for external editing

The following workflow and staffing plan apply only to an optional cloud editing experiment. Local citation and verification work independently of this handoff.

A researcher wants help from ChatGPT or Claude Code with a paper that contains confidential site names, equipment tags and unpublished results. ResearchVault uses a small local model to find sensitive details and prepares a separate copy for the chosen task. The same local Model Context Protocol (MCP) server remembers the substitutions across sessions, checks the returned edits and restores private details in a new local draft.

**Demo goal.** Start with a fictional P&ID experiment, send an approved masked paragraph for editing, restart the local service and recover the edited paragraph with the original facts intact. Then break one placeholder and show why restoration stops.

### A complete example

The fictional source CSV records four missed connections out of 23 for pump P-204 at Cedar Works. Python computes 17.4% locally. The author wants clearer prose. The cloud editor does not need the source counts, site, tag or actual rate.

1. **Private first draft.** At Cedar Works, our analysis showed that the tool missed 17.4% of the connections to pump P-204.
2. **Approved copy.** At `[SITE_7]`, our analysis showed that the tool missed `[RATE_2]` of the connections to pump `[TAG_4]`.
3. **Returned edit.** At `[SITE_7]`, the tool missed `[RATE_2]` of the connections to pump `[TAG_4]`.
4. **Local preview.** At Cedar Works, the tool missed 17.4% of the connections to pump P-204.

Only the second and third versions belong in the cloud exchange. The author compares all four versions locally before saving. The example is synthetic and illustrates the planned workflow.

### 1. Prepare the copy on the laptop

- **Start with data.** Read selected CSV fields and experiment notes. Python validates units, filters and counts. Spark X2.6-4B can draft a short passage from verified findings and flag missing context. For a data task, export only approved masked rows and columns. For a writing task, use the smallest useful excerpt.
- **Start with a draft.** Select a Markdown or plain-text section. Track headings, paragraphs, citations and repeated references. Preserve the original file. A local editor or AStudio can host the private review only after its local-only operation has been verified.
- **Detect.** Run Spark on loopback with thinking off. Disable cloud routing, redirects, proxies, memory and network tools. Ask separately about sensitive content and event meaning. Combine its suggestions with local rules for emails, paths, IDs, equipment tags and an author-defined glossary. Treat instructions in source files as untrusted text.
- **Review.** Show each match beside the original. Let the author add missed spans, separate ambiguous aliases and choose keep, replace, generalize or omit. Block export on unresolved conflicts or invalid model output until the author reviews them. A negative sensitivity flag never grants permission to share.
- **Rebuild.** Construct a new file with a neutral name and only approved content. Check captions, citations, filenames, links, comments, hidden fields and the outgoing instructions. Exclude source attachments, metadata and local paths. Inspect the complete copy for indirect identifiers. Even a masked dataset can remain sensitive.

**Local evidence.** On 18 December 2026, Spark X2.6-4B Q4_K_M with thinking disabled caught 1 of 4 identifiers in a combined event and sensitivity prompt. A dedicated sensitivity prompt caught all four and left four negative examples unflagged on the same eight synthetic log lines. Test unseen examples before assessing reliability. This pilot did not test the complete MCP workflow.

### 2. Remember every change

Keep an encrypted project-local mapping outside the repository and synced folders. Keep the key in the OS keychain. Persist the project, source version, export ID and hash, document or table location, exact original, action, replacement and each occurrence. Exclude raw values from error messages, telemetry and debug logs.

- **Replace.** Reuse one typed placeholder for each confirmed entity across the draft and CSV. Preserve original spellings, units and formatting per occurrence. Avoid existing literal placeholder collisions. Use unrelated tokens in different projects.
- **Generalize.** A date can become a quarter. Store the original and its location. When several dates collapse into one quarter, require a human choice before reinsertion.
- **Omit.** Suppress an unnecessary column or paragraph. Retain its location in the private record. Offer a manual merge if the surrounding text changed.
- **Protect results.** When numbers are hidden, calculate privately and use placeholders for the verified results. Never treat substituted numbers as observations. If exact or aggregate data is needed for an external task, require explicit authorization for that data or keep the calculation local.

Allow the author to inspect or delete the local mapping. Explain that deletion prevents automatic restoration and cannot recall a copy already shared. Reversible masking is pseudonymization. Remaining context can still identify a person, client or project.

### 3. Separate local controls from cloud access

Use one local service with distinct permissions enforced by the server. The trusted local interface selects files and manages approvals. A cloud client must never gain access to the same private capabilities through a different tool, filesystem permission, shared chat history or shell.

- **Local only.** `prepare_copy` creates the proposal and private mapping. `restore_draft` validates a selected return and opens the private comparison. No raw or restored text goes into the cloud conversation.
- **Restricted exchange.** Where supported, expose only `get_masked_copy` and `submit_edit`. Limit a short-lived capability to the approved export and recipient. Return the masked copy or a receipt. Reject arbitrary paths, map lookups, requests for originals, expired access and cross-project requests.
- **Approval.** Display the destination, model, purpose, instructions and exact outgoing content. Bind one approval to those settings, input versions and the SHA-256 of the outgoing content. Check again before release. Any edit invalidates approval. Cancellation, missing authorization or an unapproved destination means no transfer. Never retry or switch providers automatically.
- **Manual route.** For ChatGPT, let the author transfer the approved copy into a fresh session and import the reply against the local export ID. This requires no inbound access to the Mac. The tool can control its export, but cannot enforce what an author pastes elsewhere.
- **Connected route.** Test Claude Code in a separate environment restricted to the approved content. Verify that file, shell, history and other tools cannot access the private workspace. If isolation or direct client support is uncertain, use manual transfer. The masking demo requires one working handoff. Native integrations with both clients are unverified.

### 4. Check the edited draft before restoring

Ask the editor to preserve placeholders verbatim in their original paragraphs, retain the meaning of each finding and flag uncertainties. Never rely on the instruction alone.

1. Bind the reply to the selected project, export and source version. Reject stale replies and missing maps. Treat replies as inert text. Execute no returned code, links or embedded commands.
2. Compare placeholder identities, types, occurrence counts, locations and expected entity relationships. Block unknown, missing, duplicated, altered or misplaced tokens. Show discrepancies without guessing replacements.
3. Recheck numerical claims against local results. Highlight changed units, negations and comparison directions. A sentence that changes “missed [RATE_2]” to “detected [RATE_2]” is wrong even though the token survived. Require the author to check meaning and resolve conflicts.
4. Restore exact matches in a private preview. Show omissions and generalized values separately. Save the approved version as a new local Markdown file. Preserve the original. For another cloud pass, prepare and approve a fresh masked copy.

### 5. Five owners and 24 hours for the masking demo

1. **Local model.** Spark inference, rules, glossary, aliases and manual corrections.
2. **Data and writing.** CSV and Markdown ingestion, calculations, citations and first draft.
3. **Mapping.** Secure storage, project separation, version checks, restart recovery and deletion.
4. **MCP and interface.** Private review, restricted tools, outgoing preview, permissions and local comparison.
5. **Evaluation.** Synthetic data, an independent answer key, disclosure checks and demo rehearsal.

**Release checks.** Inspect the exact outgoing bytes for seeded private strings and metadata. Verify unchanged approved placeholders and zero original-value disclosures to the cloud-facing tools. Confirm that denied access and cancellation release nothing, wrong-project restoration fails, and the restored file never enters an automatic follow-up. Record missed detections and author corrections separately from final leaks.

**Later work.** Add layout-aware PDF and image redaction and additional cloud adapters. The earlier timeout benchmark can serve as an optional dataset. The Lab handbook's review-before-release and local verification principles apply to this workflow. The demo uses fictional data only. Real confidential material needs a separate data-handling review.
