"use strict";
let dataset,
  meta,
  sampleData = false;
function updateSummary() {
  const edits = replacements.filter(Boolean).length;
  const count = rows.flatMap((row) => row.checks || []).length;
  const quantity = (n, label) => n + " " + label + (n === 1 ? "" : "s");
  $("auditSummary").textContent = [
    quantity(rows.length, "original claim"),
    quantity(edits, "correction") + " applied",
    quantity(count, "data check"),
    dataset?.name,
  ]
    .filter(Boolean)
    .join(" · ");
  $("reviewData").textContent = dataset ? "Change dataset" : "Add CSV or XLSX";
}
function clearDataset() {
  dataset = meta = null;
  sampleData = false;
  $("dataNote").textContent = "";
  $("clearData").hidden = true;
  $("tryData").hidden = false;
  $("attach").textContent = "Add CSV or XLSX";
}
async function readDataset(file, sample = false) {
  if (!file) return;
  if (
    !$("results").hidden &&
    rows.some((r) => r.checks?.length) &&
    !confirm("Changing datasets will clear the data checks from this review. Continue?")
  )
    return;
  try {
    error("");
    const info = await request("data", { dataset: file });
    dataset = file;
    meta = info;
    sampleData = sample;
    $("dataNote").textContent =
      (sample ? "Synthetic · " : "") +
      file.name +
      " · " +
      meta.count +
      " rows. Select a number in the review to recalculate it.";
    $("clearData").hidden = false;
    $("tryData").hidden = true;
    $("attach").textContent = "Change dataset";
    if (!$("results").hidden) {
      rows.forEach((row) => delete row.checks);
      await refresh();
    }
  } catch (err) {
    error(err.message);
  }
}
$("clearData").onclick = clearDataset;
$("attach").onclick = $("reviewData").onclick = () => $("dataset").click();
$("dataset").onchange = (e) => {
  readDataset(e.target.files[0]);
  e.target.value = "";
};
$("tryData").onclick = async () => {
  try {
    const res = await fetch("roof-observations.csv");
    if (!res.ok) throw Error("Sample data unavailable.");
    await readDataset(new File([await res.blob()], "roof-observations.csv"), true);
  } catch (err) {
    error(err.message);
  }
};

function checkText(c) {
  const s = c.settings;
  return [
    c.file + (c.sheet ? " / " + c.sheet : "") + " · " + s.field + " · " + s.op,
    "Reported " + c.reported + " · Recalculated " + c.actual + " · Rounded " + c.rounded,
    c.formula + (s.group ? " · Filter " + s.group + " = " + s.equals : ""),
    c.used + " observations · " + c.blank + " blank · " + c.excluded + " filtered out",
  ];
}
function showCheck(panel, row) {
  const section = node("div", undefined, "dataCheck");
  panel.append(section);
  section.append(node("h3", "Check against raw data"));
  if (!dataset) {
    const attach = node("button", "Add CSV or XLSX");
    attach.onclick = () => $("dataset").click();
    section.append(attach);
    return;
  }
  for (const c of row.checks || []) {
    const card = node("div", undefined, "calculation");
    card.append(
      "Matches the reported value? ",
      node("b", c.yes ? "Yes" : "No", c.yes ? "yes" : "no"),
    );
    checkText(c).forEach((t) => card.append(node("p", t, "fine")));
    const details = node("details");
    details.append(
      node("summary", "Source rows and version"),
      "Rows " + c.rows,
      node("p", "SHA-256 " + c.sha256),
    );
    const remove = node("button", "Remove check");
    remove.onclick = () => {
      row.checks = row.checks.filter((v) => v !== c);
      refresh();
    };
    card.append(details, remove);
    section.append(card);
  }
  const pane = node("details");
  pane.open = !row.checks?.length;
  pane.append(node("summary", row.checks?.length ? "Add another calculation" : dataset.name));
  const form = node("div", undefined, "fields");
  section.append(pane);
  pane.append(form);
  function control(label, values) {
    const title = node("label", label);
    const input = node(values ? "select" : "input");
    input.setAttribute("aria-label", label);
    if (values)
      for (const v of values)
        input.add(Array.isArray(v) ? new Option(v[1], v[0]) : new Option(v, v));
    title.append(input);
    form.append(title);
    return input;
  }
  const sheet = meta.sheets.length ? control("Sheet", meta.sheets) : null;
  if (sheet) sheet.value = meta.sheet;
  const expected = control("Reported value", [...new Set(row.numbers)]);
  const field = control("Column", meta.fields);
  const op = control("Calculation", [
    ["mean", "Mean"],
    ["median", "Median"],
    ["sum", "Sum"],
    ["min", "Minimum"],
    ["max", "Maximum"],
    ["count", "Nonblank count"],
    ["rate", "Matching percentage"],
  ]);
  const scale = control("Source units", [
    ["units", "As reported"],
    ["fraction", "Fraction (0 to 1)"],
  ]);
  const value = control("Matching value");
  const group = control("Filter column", [["", "All rows"], ...meta.fields]);
  const equals = control("Equals");
  const message = node("p", null, "fine");
  const calculate = node("button", "Recalculate", "primary");
  pane.append(message, calculate);
  // Only preselect a field when it shares meaningful words with the sentence.
  const words = new Set(row.query.toLowerCase().match(/[a-z]{4,}/g) || []);
  for (const verb of ["reduced", "increased", "decreased", "changed", "measured", "reported"])
    words.delete(verb);
  const ranked = meta.fields
    .map((name) => ({
      name,
      score: (name.toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => words.has(w)).length,
    }))
    .sort((a, b) => b.score - a.score);
  if (ranked[0].score > (ranked[1]?.score || 0)) field.value = ranked[0].name;
  else {
    field.prepend(new Option("Choose a column", "", true, true));
    field.value = "";
  }
  if (/\bmedian\b/i.test(row.query)) op.value = "median";
  else if (/\btotal\b/i.test(row.query)) op.value = "sum";
  function sync() {
    equals.parentNode.hidden = !group.value;
    value.parentNode.hidden = op.value !== "rate";
    scale.parentNode.hidden = !expected.value.endsWith("%") || ["rate", "count"].includes(op.value);
  }
  sync();
  group.onchange = op.onchange = expected.onchange = sync;
  if (sheet)
    sheet.onchange = async () => {
      calculate.disabled = true;
      try {
        const next = await request("data", { dataset, sheet: sheet.value });
        if (!section.isConnected) return;
        meta = next;
        showCurrent();
      } catch (err) {
        message.textContent = err.message;
        sheet.value = meta.sheet;
        calculate.disabled = false;
      }
    };
  function showCurrent() {
    evidence();
    $("evidence").querySelector(".dataCheck")?.scrollIntoView({ block: "nearest" });
  }
  calculate.onclick = async () => {
    if (!field.value) {
      message.textContent = "Choose a column to check.";
      return;
    }
    const settings = {
      field: field.value,
      expected: expected.value,
      op: op.value,
      group: group.value,
      equals: equals.value,
      scale: scale.parentNode.hidden ? "units" : scale.value,
      value: value.value,
    };
    calculate.disabled = true;
    message.textContent = "Calculating…";
    const file = dataset;
    try {
      const check = await request("data", {
        dataset: file,
        sheet: sheet?.value || "",
        settings: JSON.stringify(settings),
      });
      if (file !== dataset || !rows.includes(row)) return;
      row.checks ??= [];
      row.checks.push(check);
      await refresh();
    } catch (err) {
      message.textContent = err.message;
    } finally {
      calculate.disabled = false;
    }
  };
}

$("report").onclick = () => {
  const doc = document.implementation.createHTMLDocument("ResearchVault audit");
  doc.documentElement.lang = "en";
  const charset = node("meta");
  charset.setAttribute("charset", "utf-8");
  doc.head.prepend(charset);
  const style = node(
    "style",
    `
    body{font:16px/1.55 system-ui;color:#102e41;margin:4% auto;padding:0 5%;max-width:860px;overflow-wrap:anywhere}
    h1,h2{font-family:Georgia,serif;font-weight:normal}h1{font-size:38px}
    section{border-top:1px solid #bbcfce;padding-bottom:1rem}
    blockquote{border-left:3px solid #007366;padding-left:1em;margin:1em 0;font-family:Georgia,serif}
    small,.fine{color:#425d68} .yes{color:#006557}.no{color:#982f19}li{margin:.6em 0}
    @media print{body{margin:0;padding:0;font-size:11pt}h2,h3{break-after:avoid}blockquote,li{break-inside:avoid}}
  `,
  );
  doc.head.append(style);
  const root = doc.body;
  root.append(
    node("small", "ResearchVault · " + new Date().toLocaleString() + " · Spark X2.6 4B"),
    node("h1", "Citation and data audit"),
    node(
      "p",
      (original?.name || "Working draft") +
        " · " +
        preview.style +
        " · " +
        papers.length +
        " indexed papers · " +
        retrieval,
    ),
    node("p", $("auditSummary").textContent + " · " + $("summary").textContent),
    node(
      "p",
      "Verdicts refer to the original statements. No can mean missing or contradictory evidence. Data checks apply only to the selected values. Use your browser’s Print command for a PDF.",
      "fine",
    ),
  );
  warnings.forEach((t) => root.append(node("p", t, "no")));
  root.append(node("h2", "Issues and changes"));
  const list = node("ol");
  rows.forEach((row, i) => {
    const findings = [];
    if (!row.yes) findings.push(row.reason);
    for (const c of row.checks || [])
      if (!c.yes) findings.push("Reported " + c.reported + ", recalculated " + c.rounded + ".");
    if (row.proposals.length && !accepted[i].length)
      findings.push("All suggested citations were removed.");
    if (!row.markers.length && row.yes && !row.proposals.length)
      findings.push("Check missing publication details.");
    if (findings.length) {
      const li = node("li");
      li.append(
        node("strong", "Claim " + (i + 1) + " · " + row.raw),
        node("div", findings.join(" ") + (replacements[i] ? " Revision applied to copy." : "")),
      );
      list.append(li);
    }
  });
  root.append(list.children.length ? list : node("p", "No issues flagged in this review."));
  root.append(node("h2", "Claim details"));
  rows.forEach((row, i) => {
    const section = node("section");
    section.append(
      node("h3", "Claim " + (i + 1) + " · " + row.finding, row.yes ? "yes" : "no"),
      node("p", row.raw),
      node("p", row.reason, "fine"),
    );
    if (row.correction)
      section.append(
        node(
          "p",
          "Suggested revision (" +
            (replacements[i] ? "applied" : "pending") +
            ") · " +
            row.correction.sentence +
            " [" +
            row.correction.sources.map((id) => papers[id].file).join(", ") +
            "]",
        ),
      );
    if (row.correction_error) section.append(node("p", row.correction_error));
    if (row.raw !== preview.previews[i])
      section.append(node("p", "Working copy · " + preview.previews[i]));
    for (const ev of row.evidence) {
      const p = papers[ev.paper];
      section.append(
        node("b", ev.kind + " · " + (p.title || p.file) + " · page " + ev.page),
        node(
          "p",
          [p.authors, p.year, p.revision_year && "arXiv revision " + p.revision_year, p.file, p.doi]
            .filter(Boolean)
            .join(" · "),
          "fine",
        ),
        node("blockquote", ev.quote),
      );
      if (ev.reason !== row.reason) section.append(node("p", ev.reason));
    }
    if (row.numbers.length && !row.checks?.length)
      section.append(node("p", "No raw-data calculation performed.", "fine"));
    for (const c of row.checks || []) {
      section.append(node("h3", "Data match: " + (c.yes ? "Yes" : "No"), c.yes ? "yes" : "no"));
      for (const line of checkText(c)) section.append(node("p", line));
      section.append(node("small", "Rows " + c.rows + " · SHA-256 " + c.sha256));
    }
    root.append(section);
  });
  if (preview.entries.length)
    root.append(node("h2", preview.preserve ? "Additional references" : "References"));
  preview.entries.forEach((t) => root.append(node("p", t)));
  const link = node("a");
  link.href = URL.createObjectURL(
    new Blob(["<!doctype html>", doc.documentElement.outerHTML], {
      type: "text/html;charset=utf-8",
    }),
  );
  link.download = "researchvault-audit.html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
