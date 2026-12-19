"use strict";
const $ = (id) => document.getElementById(id);
const labels = {
  present: "Current",
  absent: "Denied",
  resolved: "Resolved",
  family: "Family only",
  uncertain: "Uncertain",
  unmentioned: "Unmentioned",
};
const example = $("notes").value;
let rows = [],
  summary,
  revision = 0,
  ticket,
  busy = false;
const lines = () =>
  $("notes")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
function element(tag, text) {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
}
async function post(action, data) {
  const res = await fetch("/local/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-RV": "local" },
    body: JSON.stringify(data),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
function count() {
  const n = lines().length;
  $("status").textContent = n + (n === 1 ? " note" : " notes") + " · Local only";
  $("run").disabled = n < 2 || n > 30;
}
function controls() {
  $("cloud").disabled = busy || !summary || !$("confirm").checked;
}
function invalidate() {
  revision++;
  summary = null;
  $("error").textContent = $("message").textContent = $("response").textContent = "";
  $("confirm").checked = false;
  $("results").hidden = $("answer").hidden = true;
  controls();
}
function edit() {
  invalidate();
  rows = [];
  $("records").replaceChildren();
  $("sourceHeading").textContent = "Fictional notes";
  $("input").hidden = $("run").hidden = $("reset").hidden = $("empty").hidden = false;
  $("review").hidden = $("editNotes").hidden = $("stop").hidden = true;
  $("notes").readOnly = false;
  count();
}
$("reset").onclick = () => {
  $("notes").value = example;
  count();
};
$("notes").oninput = count;
$("editNotes").onclick = $("stop").onclick = edit;
$("run").onclick = async () => {
  invalidate();
  const notes = lines(),
    run = revision;
  if (notes.some((n) => n.length > 4000)) {
    $("error").textContent = "Shorten each note to 4,000 characters or fewer.";
    return;
  }
  $("run").hidden = $("reset").hidden = $("notes").readOnly = true;
  $("stop").hidden = false;
  const observations = [];
  try {
    for (const note of notes) {
      $("status").textContent =
        "Reading note " + (observations.length + 1) + " of " + notes.length + "…";
      observations.push(await post("cohort-classify", { note }));
      if (run !== revision) return;
    }
    rows = observations;
    $("input").hidden = $("empty").hidden = true;
    $("editNotes").hidden = $("review").hidden = false;
    $("sourceHeading").textContent = "Review " + notes.length + " labels";
    notes.forEach((note, i) => {
      const row = element("div", "");
      row.className = "record";
      const label = element("label", "");
      for (const [j, part] of note.split(/(\bcough(?:s|ed|ing)?\b|咳嗽)/gi).entries())
        label.append(j % 2 ? element("mark", part) : part);
      const select = element("select", "");
      label.htmlFor = select.id = "note" + i;
      for (const [key, value] of Object.entries(labels)) select.add(new Option(value, key));
      const initial = rows[i].status;
      const change = element("small", "");
      label.append(change);
      select.value = initial;
      select.onchange = () => {
        rows[i].status = select.value;
        change.textContent =
          initial === select.value ? "" : "Spark suggested “" + labels[initial] + "”";
        calculate();
      };
      row.append(label, select);
      $("records").append(row);
    });
    await calculate();
  } catch (err) {
    if (run !== revision) return;
    edit();
    $("error").textContent = err.message;
  }
};
async function calculate() {
  invalidate();
  const run = revision;
  try {
    const data = await post("cohort-summary", { rows });
    if (run !== revision) return;
    summary = data;
    $("chart").replaceChildren();
    const status = data.reviewed_status;
    for (const [name, count] of [
      ["Keyword hits", data.keyword_hits],
      ["Current cough", status.present],
    ]) {
      const heading = element("div", "");
      heading.className = "method";
      heading.append(
        element("span", name),
        element(
          "b",
          count +
            " / " +
            data.notes +
            " · " +
            Number(((100 * count) / data.notes).toFixed(1)) +
            "%",
        ),
      );
      const bar = element("progress", "");
      bar.max = data.notes;
      bar.value = count;
      bar.setAttribute("aria-label", name);
      $("chart").append(heading, bar);
    }
    const missed = status.present - data.keyword_hits_with_current_cough;
    const extra = data.keyword_hits - data.keyword_hits_with_current_cough;
    $("chart").append(
      element(
        "p",
        data.keyword_hits
          ? extra + " of " + data.keyword_hits + " keyword hits did not describe a current cough."
          : "No notes contained the keyword.",
      ),
    );
    if (missed)
      $("chart").append(element("p", "Current cases missed by keyword search: " + missed));
    $("breakdown").replaceChildren();
    for (const [key, name] of Object.entries(labels)) {
      const line = element("div", "");
      line.className = "category";
      line.append(element("span", name), element("b", status[key]));
      $("breakdown").append(line);
    }
    $("results").hidden = false;
  } catch (err) {
    if (run === revision) $("error").textContent = err.message + " Change a label to retry.";
  }
}
$("save").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ study: "Fictional cough notes", ...summary }, null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "cohort-counts.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
$("confirm").onchange = controls;
$("cloud").onclick = async () => {
  if (busy || !$("confirm").checked || !summary) return;
  const run = revision;
  busy = true;
  controls();
  try {
    const preview = await post("cohort-preview", { rows });
    if (run !== revision || !$("confirm").checked) {
      await post("cloud-cancel", { ticket: preview.ticket });
      return;
    }
    ticket = preview.ticket;
    $("destination").textContent = preview.provider + " · " + preview.model;
    $("outgoing").textContent = preview.prompt;
    $("preview").showModal();
    $("preview").scrollTop = 0;
  } catch (err) {
    if (run === revision) $("message").textContent = err.message;
  } finally {
    busy = false;
    controls();
  }
};
$("cancel").onclick = () => $("preview").close();
$("preview").onclose = () => {
  $("outgoing").textContent = "";
  if (!ticket) return;
  post("cloud-cancel", { ticket }).catch(() => {});
  ticket = null;
  $("message").textContent = "Cancelled. No cloud request was sent.";
};
$("send").onclick = async () => {
  if (!ticket || !$("confirm").checked || busy) return;
  const run = revision,
    approved = ticket;
  ticket = null;
  $("preview").close();
  busy = true;
  $("confirm").checked = false;
  controls();
  $("answer").hidden = true;
  $("message").textContent = "Waiting for OpenAI…";
  try {
    const result = await post("cohort-send", { rows, ticket: approved, approved: true });
    if (run !== revision) return;
    $("message").textContent = "Received from " + result.model;
    $("response").textContent = result.analysis;
    $("answer").hidden = false;
  } catch (err) {
    if (run === revision) $("message").textContent = err.message;
  } finally {
    busy = false;
    controls();
  }
};
count();
