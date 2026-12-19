"use strict";
const $ = (id) => document.getElementById(id);
function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
let example,
  files = [],
  original,
  ext,
  bib,
  rows,
  papers,
  accepted,
  selected,
  controller;
let version = 0,
  replacements = [],
  preview,
  warnings = [],
  retrieval = "";
const urls = new Map();
const error = (message) => ($("error").textContent = message);
function words() {
  $("words").textContent = ($("text").value.match(/\S+/g) || []).length + " words";
}
function draft(text, file) {
  resetWriting();
  original = file;
  ext = file ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : ".md";
  $("fileInfo").textContent = file?.name || "";
  $("text").value = text;
  $("text").setSelectionRange(0, 0);
  $("text").readOnly = ext === ".docx";
  $("bibrow").hidden = ext !== ".tex";
  $("bib").value = "";
  words();
}
function sourceLink(file, page) {
  if (!urls.has(file)) urls.set(file, URL.createObjectURL(file));
  const a = node("a", page ? "Open PDF · p. " + page : file.name);
  a.href = urls.get(file) + (page ? "#page=" + page : "");
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function library(list, sample = false) {
  resetIndex();
  $("saveLibrary").disabled = false;
  $("astudioTask").hidden = true;
  $("recorded").open = false;
  $("taskStatus").textContent = "";
  $("publicPaper").value = "*";
  urls.forEach((url) => URL.revokeObjectURL(url));
  urls.clear();
  files = Array.from(list).filter((f) => /\.pdf$/i.test(f.name));
  $("papers").replaceChildren();
  $("count").textContent = files.length + (files.length === 1 ? " paper" : " papers");
  $("sampleInfo").textContent = sample ? "Synthetic example" : "";
  $("chineseExample").hidden =
    !sample || !example.chinese || files.some((file) => file.name === "roof-study-zh.pdf");

  files.forEach((file, i) => {
    const line = node("div", undefined, "paper");
    const title = node("span");
    title.append(sourceLink(file));
    const remove = node("button", "Remove");
    remove.setAttribute("aria-label", "Remove " + file.name);
    remove.onclick = () =>
      library(
        files.filter((_, j) => i !== j),
        sample,
      );
    line.append(node("b", "PDF", "tag"), title, remove);
    $("papers").append(line);
  });
}
async function loadPublic(name, challenge = false) {
  const entries = example.collection.filter((entry) => name === "*" || entry.file === name);
  if (!entries.length) throw Error("The selected paper is unavailable.");
  const previous = files;
  $("setup").inert = true;
  $("example").disabled = true;
  $("libStatus").textContent = "Opening public PDFs…";
  try {
    const publicFiles = await Promise.all(
      entries.map(async ({ file }) => {
        const response = await post("public", { name: file });
        return new File([await response.blob()], file, { type: "application/pdf" });
      }),
    );
    if (files !== previous) return;
    if (challenge) {
      draft(example.challenge.claim);
      clearDataset();
    }
    library(publicFiles);
    $("publicPaper").value = name;
    $("libStatus").textContent =
      entries.length === 1
        ? entries[0].title + " · " + entries[0].year
        : "Search in English or Chinese. Manuscript checks use English papers only.";
    $("astudioTask").hidden = !challenge;
    $("sampleInfo").textContent = challenge ? "Public paper · Test claim" : "";
  } catch (err) {
    $("libStatus").textContent = "Could not load the selection. Check the public PDFs.";
    throw err;
  } finally {
    $("setup").inert = false;
    $("example").disabled = false;
  }
}
$("usePublic").onclick = () => {
  error("");
  loadPublic($("publicPaper").value).catch((err) => error(err.message));
};
$("copyTask").onclick = async () => {
  const task =
    "仅用 " +
    example.challenge.file +
    " 核查以下英文原句。检索原文，核查论断，回到 PDF 页验证引文。如有矛盾，请修改并复核，列出实际工具调用和证据。\n" +
    example.challenge.claim;
  try {
    await navigator.clipboard.writeText(task);
    $("taskStatus").textContent = "Copied. Paste into a new AStudio task.";
  } catch {
    $("taskStatus").textContent = task;
  }
};
$("recorded").ontoggle = async () => {
  const out = $("calls");
  if (!$("recorded").open || out.childElementCount) return;
  try {
    const response = await fetch("astudio-run.json");
    if (!response.ok) throw Error();
    const run = await response.json();
    out.replaceChildren(
      node("p", [run.recorded, run.client, run.model, run.mode].join(" · "), "fine"),
    );
    for (const { tool, arguments: args, result } of run.calls) {
      const row = node("details");
      const outcome =
        result.finding ??
        (result.hits
          ? result.hits.length + " passages"
          : (result.matched ? "Quote matched" : "No match") + " · p. " + result.page);
      const label = node("summary", outcome);
      label.append(node("code", tool));
      row.append(label, node("pre", JSON.stringify({ arguments: args, result }, null, 2)));
      out.append(row);
    }
    const link = node("a", "Download recorded calls");
    link.href = "astudio-run.json";
    link.download = "researchvault-astudio-run.json";
    out.append(link);
  } catch {
    out.textContent = "The recording could not be opened. Close and reopen to retry.";
  }
};
async function loadExample() {
  error("");
  if (example.judge) return loadPublic(example.challenge.file, true);
  const sampleFiles = await Promise.all(
    example.names.map(async (name) => {
      const response = await fetch("/papers/" + encodeURIComponent(name));
      if (!response.ok) throw Error("Could not open the sample PDFs.");
      return new File([await response.blob()], name, { type: "application/pdf" });
    }),
  );
  clearDataset();
  draft(example.text);
  library(sampleFiles, true);
}
$("chineseExample").onclick = async () => {
  const selected = files;
  $("chineseExample").disabled = true;
  try {
    const response = await fetch("/roof-study-zh.pdf");
    if (!response.ok) throw Error("Could not open the Chinese example paper.");
    const paper = new File([await response.blob()], "roof-study-zh.pdf", {
      type: "application/pdf",
    });
    if (files !== selected) return;
    library([...files, paper], true);
    $("query").value = "小雨期间屋顶花园保留了多少降雨量？";
    $("searchForm").requestSubmit($("ask"));
    $("query").focus({ preventScroll: true });
    $("searchForm").scrollIntoView({ block: "center" });
  } catch (err) {
    error(err.message);
  } finally {
    $("chineseExample").disabled = false;
  }
};
async function post(action, fields, signal) {
  const body = new FormData();
  for (const [key, val] of Object.entries(fields)) {
    for (const item of Array.isArray(val) ? val : [val]) body.append(key, item);
  }
  const response = await fetch("/api/" + action, {
    method: "POST",
    headers: { "X-RV": "local" },
    body,
    signal,
  });
  if (!response.ok) throw Error((await response.json()).error);
  return response;
}
$("import").onclick = () => $("draft").click();

$("draft").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    error("");
    const result = await (await post("read", { draft: file })).json();
    draft(result.text, file);
    if (sampleData) clearDataset();
    if ($("sampleInfo").textContent) {
      library([]);
      error("Choose the papers for your draft. The example papers were removed.");
    }
  } catch (err) {
    error(err.message);
  }
  e.target.value = "";
};
for (const id of ["files", "folder"]) {
  $(id + "Btn").onclick = () => $(id).click();
  $(id).onchange = (e) => {
    error("");
    library(e.target.files);
    e.target.value = "";
  };
}
function mode(state) {
  $("setup").hidden = state !== "setup";
  $("example").hidden = state !== "setup";
  $("report").hidden =
    $("back").hidden =
    $("download").hidden =
    $("results").hidden =
      state !== "results";
  $("progress").hidden = state !== "working";
  $("style").disabled = state === "working";
  $("intro").textContent =
    state === "results"
      ? "Select an original claim to check its sources and data."
      : example.judge
        ? "Change a number or the translation task, then check the claim against the PDF."
        : "Find sources for uncited claims and check the citations already in your draft.";
}
function edit() {
  version++;
  mode("setup");
  error("");
  $("warnings").replaceChildren();
}
$("back").onclick = edit;
$("cancel").onclick = () => {
  controller.abort();
  edit();
};
$("start").onclick = async () => {
  error("");
  if (!$("text").value.trim() || (!files.length && !dataset))
    return error("Add a manuscript and at least one paper or dataset.");
  resetWriting();
  $("warnings").replaceChildren();
  warnings = [];
  if (new Set(files.map((f) => f.name)).size !== files.length)
    return error("Two papers share a filename. Give each PDF a unique name.");
  controller = new AbortController();
  rows = [];
  selected = 0;
  mode("working");
  $("status").textContent = "Opening local files…";
  $("meter").removeAttribute("value");
  $("warnings").replaceChildren();
  const run = controller;
  try {
    bib = (await $("bib").files[0]?.text()) || "";
    const signal = run.signal;
    $("status").textContent = "Preparing reference library…";
    const index = files.length ? await ensureIndex() : null;
    if (signal.aborted) return;
    const response = await post(
      "review",
      {
        text: $("text").value,
        session: index?.session || "",
        dataOnly: String(!files.length),
        bib,
      },
      signal,
    );
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "",
      complete = false;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      const lines = (buffer + part.value).split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.error) throw Error(event.error);
        if (event.progress) $("status").textContent = event.progress;
        if (event.total) {
          $("meter").max = event.total;
          $("meter").value = rows.length;
        }
        if (event.papers) {
          papers = event.papers;
          retrieval = event.retrieval;
          warnings = event.warnings;
          event.warnings.forEach((w) => $("warnings").append(node("div", w)));
        }
        if (event.row) rows.push(event.row);
        if (event.done) complete = true;
      }
    }
    if (run.signal.aborted) return;
    if (!complete) throw Error("Review interrupted. Try again.");
    accepted = rows.map((r) => r.proposals.slice());
    replacements = rows.map(() => null);
    mode("results");
    await refresh();
  } catch (err) {
    if (run !== controller || run.signal.aborted) return;
    mode("setup");
    if (err.message.includes("expired")) indexPromise = null;
    if (err.name !== "AbortError") error(err.message);
  }
};
function evidence() {
  const row = rows[selected],
    panel = $("evidence");
  panel.replaceChildren();
  $("claimRevision").replaceChildren();
  panel.append(node("span", "Evidence · Claim " + (selected + 1), "kicker"));
  const title = node("div", undefined, "verdict");
  title.append(
    node("h2", "Supported by literature?"),
    node("b", row.yes ? "Yes" : "No", row.yes ? "yes" : "no"),
  );
  panel.append(title, node("strong", row.finding), node("p", row.reason));
  if (replacements[selected]) panel.append(node("p", "Original claim · " + row.raw, "fine"));
  if (row.markers.length && !replacements[selected])
    panel.append(
      node("p", "Original citation: " + row.markers.map((m) => m.text).join(", "), "fine"),
    );
  if (row.proposals.length) {
    const group = node("fieldset");
    group.append(node("legend", "Include in this citation"));
    for (const i of row.proposals) {
      const label = node("label", undefined, "choice"),
        check = node("input");
      check.type = "checkbox";
      check.checked = accepted[selected].includes(i);
      check.onchange = () => {
        accepted[selected] = row.proposals.filter(
          (_, j) => group.querySelectorAll("input")[j].checked,
        );
        refresh();
      };
      label.append(check, node("span", papers[i].title + " (" + papers[i].year + ")"));
      group.append(label);
    }
    panel.append(group);
  }
  if (row.correction) {
    const fix = row.correction;
    const card = node("div", undefined, "fix");
    card.append(
      node(
        "strong",
        fix.type === "attribution" ? "Suggested citation change" : "Suggested correction",
      ),
      node("p", fix.sentence),
    );
    for (const id of fix.sources) {
      const ev = row.evidence.find((e) => e.paper === id);
      card.append(node("div", papers[id].title + " · p. " + ev.page, "fine"));
    }
    const applied = !!replacements[selected];
    const toggle = node(
      "button",
      applied ? "Undo correction" : "Apply to copy",
      applied ? "" : "primary",
    );
    toggle.onclick = () => {
      replacements[selected] = applied ? null : fix.sentence;
      accepted[selected] = applied ? row.proposals.slice() : fix.sources.slice();
      refresh();
    };
    card.append(toggle);
    (example.judge ? $("claimRevision") : panel).append(card);
  }
  if (row.correction_error) panel.append(node("small", row.correction_error));
  if (row.numbers.length && !example.judge) showCheck(panel, row);
  for (const ev of row.evidence) {
    const p = papers[ev.paper],
      source = node("div", undefined, "source");
    const label = { supports: "Supports", contradicts: "Conflicts", partial: "Partial evidence" }[
      ev.kind
    ];
    source.append(
      node("span", label + (row.existing.includes(ev.paper) ? " · Cited paper" : ""), "kicker"),
      node("h3", p.title || p.file),
      node(
        "p",
        [p.authors, p.year, p.revision_year && "arXiv revision " + p.revision_year]
          .filter(Boolean)
          .join(" · "),
        "fine",
      ),
    );
    const quote = node("blockquote");
    const pos = ev.text.indexOf(ev.quote);
    quote.append(node("mark", ev.quote));
    const context = node("details");
    context.append(
      node("summary", "Surrounding text"),
      ev.text.slice(0, pos),
      node("mark", ev.quote),
      ev.text.slice(pos + ev.quote.length),
    );
    source.append(quote, context);
    if (row.reason !== ev.reason) source.append(node("p", ev.reason, "fine"));
    source.append(
      sourceLink(
        files.find((f) => f.name === p.file),
        ev.page,
      ),
    );
    panel.append(source);
  }
  if (!row.evidence.length)
    panel.append(
      node("p", "Check that the relevant paper is present and its text is searchable.", "fine"),
    );
  if (row.numbers.length && example.judge) showCheck(panel, row);
  panel.scrollTop = 0;
}
function formatFields(save = false) {
  const payload = {
    papers,
    accepted,
    replacements,
    bib,
    text: $("text").value,
    style: $("style").value,
  };
  if (save) payload.export = ext;
  const fields = { payload: JSON.stringify(payload) };
  if (save && ext === ".docx") fields.draft = original;
  return fields;
}
async function refresh() {
  const current = ++version;
  $("report").disabled = $("download").disabled = true;
  try {
    const data = await (await post("format", formatFields())).json();
    if (version !== current) return;
    preview = data;
    $("style").value = data.style;
    $("style").disabled = data.preserve;
    $("summary").textContent =
      "Literature · " +
      rows.filter((r) => r.yes).length +
      " yes · " +
      rows.filter((r) => !r.yes).length +
      " no";
    $("claims").replaceChildren();
    rows.forEach((r, i) => {
      const button = node("button", undefined, "claim" + (i === selected ? " active" : ""));
      button.setAttribute("aria-pressed", String(i === selected));
      const sentence = node("span", data.previews[i], "sentence");
      const label = replacements[i]
        ? "Correction applied · original verdict shown"
        : r.markers.length
          ? r.yes
            ? "Citation checked"
            : "Check citation"
          : accepted[i].length
            ? accepted[i].length === 1
              ? "Citation added"
              : accepted[i].length + " citations added"
            : r.proposals.length
              ? "Suggestion removed"
              : "Citation needed";
      sentence.append(node("small", label, r.yes ? "" : "issue"));
      if (r.checks?.length)
        sentence.append(
          node(
            "small",
            r.checks
              .map((check) => "Data " + check.reported + " · " + (check.yes ? "Yes" : "No"))
              .join("  /  "),
            r.checks.every((c) => c.yes) ? "" : "issue",
          ),
        );
      button.append(node("span", r.yes ? "Yes" : "No", r.yes ? "yes" : "no"), sentence);
      button.onclick = () => {
        selected = i;
        document.querySelectorAll(".claim").forEach((el, j) => {
          el.classList.toggle("active", i === j);
          el.setAttribute("aria-pressed", String(i === j));
        });
        evidence();
        if (matchMedia("(max-width:840px)").matches)
          $("evidence").scrollIntoView({ block: "start" });
      };
      $("claims").append(button);
    });
    $("references").replaceChildren();
    if (data.entries.length)
      $("references").append(node("h3", data.preserve ? "Additional references" : "References"));
    data.entries.forEach((item) => $("references").append(node("p", item)));
    $("exportNote").textContent =
      (data.preserve
        ? "Existing bibliography or unresolved citations preserved. New references use APA 7. "
        : "") +
      (ext === ".tex"
        ? "TeX export uses native citation keys and a BibTeX file. Your TeX style controls the final layout."
        : "Verdicts describe the original manuscript. The copy includes selected sources and applied corrections. Other flagged wording stays unchanged.");
    $("download").textContent =
      "Save " + (ext === ".tex" ? "TeX + BibTeX" : ext.slice(1).toUpperCase() + " copy");
    evidence();
    updateSummary();
    $("report").disabled = $("download").disabled = false;
  } catch (err) {
    error(err.message);
  }
}
$("style").onchange = () => {
  if (!$("results").hidden) refresh();
};
$("download").onclick = async () => {
  try {
    error("");
    const response = await post("format", formatFields(true));
    const link = node("a");
    link.download = "reviewed" + (ext === ".tex" ? ".zip" : ext);
    link.href = URL.createObjectURL(await response.blob());
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch (err) {
    error(err.message);
  }
};
$("example").onclick = () => {
  if (
    (($("text").value.trim() &&
      $("text").value !== (example.judge ? example.challenge.claim : example.text)) ||
      dataset) &&
    !confirm("Replace your current draft, library and data with the example?")
  )
    return;
  loadExample().catch((err) => error(err.message));
};
fetch("/example")
  .then((r) => r.json())
  .then((data) => {
    example = data;
    $("example").disabled = false;
    if (data.collection?.length) {
      $("publicPicker").hidden = false;
      $("publicPaper").add(new Option("All " + data.collection.length + " public PDFs", "*"));
      for (const entry of data.collection)
        $("publicPaper").add(new Option(entry.title + " (" + entry.year + ")", entry.file));
    }
    if (data.judge) {
      document.body.classList.add("judging");
      document.querySelector("h1").textContent = "Check a research claim";
      $("intro").textContent =
        "Change a number or the translation task, then check the claim against the PDF.";
      $("example").textContent = "Reset challenge";
      $("saveLibrary").hidden = true;
      $("live").checked = false;
    } else {
      $("savedControls").hidden = false;
      listLibraries().catch((err) => error(err.message));
    }
    data.styles.forEach((s) => $("style").add(new Option(s, s)));
    return loadExample();
  })
  .catch((err) => error(err.message));
