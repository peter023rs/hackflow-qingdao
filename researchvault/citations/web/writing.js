"use strict";
// The browser retains an opaque key for the active index. No draft text is saved with it.
let indexPromise,
  activeLibrary = "",
  liveTimer,
  liveRun,
  liveRevision = 0;
const libraryHint = $("libStatus").textContent.trim();
function resetWriting() {
  liveRevision++;
  clearTimeout(liveTimer);
  liveRun?.abort();
  $("liveResult").replaceChildren(
    "Finish a sentence or place the cursor in one to find supporting papers.",
  );
}
function resetIndex() {
  resetWriting();
  if (indexPromise)
    indexPromise.then(({ session }) => request("release", { session })).catch(() => {});
  activeLibrary = "";
  $("mcpLibrary").hidden = true;
  $("libraryId").value = "";
  $("query").value = "";
  clearHits();
  indexPromise = null;
  $("libStatus").textContent = libraryHint;
}
async function request(action, fields = { request: "local" }) {
  return (await post(action, fields)).json();
}
function showIndexed(index, saved = false) {
  $("mcpLibrary").hidden = !activeLibrary;
  $("libraryId").value = activeLibrary;
  const chinese = index.papers.some((paper) => paper.language === "zh");
  $("libStatus").textContent = [
    saved ? "Saved locally." : activeLibrary ? "Opened saved index." : "Indexed locally.",
    index.retrieval + ".",
    ...(chinese ? ["Manuscript checks use English papers only."] : []),
    ...index.warnings,
  ].join(" ");
}
async function ensureIndex() {
  if (!files.length) throw Error("Choose a reference library first.");
  if (!indexPromise) {
    const pending = request("index", { papers: files });
    indexPromise = pending;
    $("libStatus").textContent = "Indexing papers locally…";
    try {
      const index = await pending;
      if (!index.retrieval)
        throw Error("Restart the citation server to use library search, then reload this page.");
      if (pending === indexPromise) showIndexed(index);
    } catch (err) {
      if (pending === indexPromise) {
        indexPromise = null;
        $("libStatus").textContent = err.message;
      }
      throw err;
    }
  }
  return indexPromise;
}
async function listLibraries(id = "") {
  const items = await request("libraries");
  $("saved").replaceChildren(
    new Option(items.length ? "Choose saved library" : "No saved libraries", ""),
  );
  for (const item of items) $("saved").add(new Option(item.name, item.id));
  $("saved").value = id;
  $("saved").onchange();
}
$("saved").onchange = () => {
  $("openLibrary").disabled = $("deleteLibrary").disabled = !$("saved").value;
};
$("saveLibrary").onclick = () => {
  if (!files.length) return error("Add PDFs before saving a library.");
  $("libName").value = "";
  $("saveStatus").textContent = "";
  $("saveDialog").showModal();
  $("libName").focus();
};
$("cancelSave").onclick = () => $("saveDialog").close();
$("nameForm").onsubmit = async (e) => {
  e.preventDefault();
  const button = $("confirmSave");
  button.disabled = true;
  $("saveStatus").textContent = "Preparing local index…";
  try {
    const index = await ensureIndex();
    if (!$("saveDialog").open) return;
    const saved = await request("save", { session: index.session, name: $("libName").value });
    await listLibraries(saved.id);
    if (index === (await indexPromise)) {
      activeLibrary = saved.id;
      showIndexed(index, true);
    }
    $("saveDialog").close();
  } catch (err) {
    $("saveStatus").textContent = err.message;
  } finally {
    button.disabled = false;
  }
};
$("openLibrary").onclick = async () => {
  const id = $("saved").value;
  $("setup").inert = true;
  try {
    error("");
    const result = await request("open", { id });
    const originals = [];
    for (const paper of result.papers) {
      const response = await post("pdf", { id, name: paper.file });
      originals.push(new File([await response.blob()], paper.file, { type: "application/pdf" }));
    }
    library(originals);
    activeLibrary = id;
    indexPromise = Promise.resolve(result);
    $("saveLibrary").disabled = true;
    showIndexed(result);
  } catch (err) {
    error(err.message);
  } finally {
    $("setup").inert = false;
  }
};
$("deleteLibrary").onclick = async () => {
  const id = $("saved").value;
  if (
    !confirm(
      "Delete the stored PDFs and index for " +
        $("saved").selectedOptions[0].text +
        "? Original files stay on disk.",
    )
  )
    return;
  try {
    await request("delete", { id });
    if (activeLibrary === id) library([]);
    await listLibraries();
    $("libStatus").textContent = "Saved library deleted.";
  } catch (err) {
    error(err.message);
  }
};
$("new").onclick = () => {
  if (
    $("text").value.trim() &&
    $("text").value !== example.text &&
    !confirm("Start a blank draft? Unsaved text will be cleared.")
  )
    return;
  draft("");
  clearDataset();
  $("text").focus();
};
async function suggest() {
  resetWriting();
  const editor = $("text");
  const text = editor.value;
  const rev = liveRevision;
  const cursor = Array.from(text.slice(0, editor.selectionStart).trimEnd()).length;
  if (!text.trim() || !files.length) {
    $("liveResult").textContent = !text.trim()
      ? "Write a sentence first."
      : "Choose a reference library first.";
    return;
  }
  const out = $("liveResult");
  liveRun = new AbortController();
  const signal = liveRun.signal;
  try {
    out.textContent = "Looking for supporting evidence…";
    const index = await ensureIndex();
    if (rev !== liveRevision) return;
    const response = await post(
      "review",
      { text, cursor, session: index.session, bib: (await $("bib").files[0]?.text()) || "" },
      signal,
    );
    const events = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    if (rev !== liveRevision) return;
    const failure = events.find((e) => e.error);
    if (failure) throw Error(failure.error);
    const row = events.find((e) => e.row)?.row;
    if (!row) {
      out.textContent = "Finish this sentence with punctuation to check it.";
      return;
    }
    out.replaceChildren(
      node("b", row.yes ? "Yes" : "No", row.yes ? "yes" : "no"),
      " " + row.reason,
    );
    for (const ev of row.evidence) {
      const p = index.papers[ev.paper];
      const detail = node("details");
      detail.append(
        node("summary", p.title + " · p. " + ev.page),
        node("blockquote", ev.quote),
        sourceLink(
          files.find((f) => f.name === p.file),
          ev.page,
        ),
      );
      out.append(detail);
    }
    if (row.label && ext !== ".docx" && ext !== ".tex") {
      const insert = node("button", "Insert " + row.label, "primary");
      insert.onclick = () => {
        if (rev !== liveRevision || editor.value !== text) return;
        const pos = Array.from(text).slice(0, row.insert).join("").length;
        editor.setRangeText(" " + row.label, pos, pos, "end");
        const end = Array.from(text).slice(0, row.end).join("").length + row.label.length + 1;
        editor.setSelectionRange(end, end);
        editor.focus();
        words();
        resetWriting();
        out.textContent = "Citation inserted. The review applies your selected style.";
      };
      out.append(insert);
    } else if (row.label)
      out.append(
        node("p", "Run the full review to insert " + row.label + " in the exported copy."),
      );
  } catch (err) {
    if (rev === liveRevision && !signal.aborted) {
      if (err.message.includes("expired")) indexPromise = null;
      out.textContent = err.message;
    }
  }
}
$("text").oninput = () => {
  words();
  resetWriting();
  const prefix = $("text").value.slice(0, $("text").selectionStart).trimEnd();
  if ($("live").checked && /[.!?]$/.test(prefix) && files.length)
    liveTimer = setTimeout(suggest, 850);
};
$("live").onchange = resetWriting;
$("checkNow").onclick = suggest;
$("bib").onchange = resetWriting;
listLibraries().catch((err) => error(err.message));

let searchVersion = 0;
function sourceLabel(source) {
  return [source.file, "p. " + source.page, source.section_title].filter(Boolean).join(" · ");
}
function clearHits() {
  searchVersion++;
  $("hits").replaceChildren();
  $("ask").disabled = $("search").disabled = false;
}
$("query").oninput = clearHits;
$("libraryId").onclick = () => $("libraryId").select();
$("searchForm").onsubmit = async (event) => {
  event.preventDefault();
  clearHits();
  const run = searchVersion;
  const out = $("hits");
  const query = $("query").value.trim();
  if (!query) return;
  $("ask").disabled = $("search").disabled = true;
  const ask = event.submitter === $("ask");
  out.textContent = ask ? "Looking for an answer in the papers…" : "Searching the selected papers…";
  try {
    const index = await ensureIndex();
    if (run !== searchVersion) return;
    const { hits, retrieval, answer } = await request(ask ? "ask" : "search", {
      session: index.session,
      query,
    });
    if (run !== searchVersion) return;
    out.replaceChildren(
      node(
        "small",
        retrieval +
          (hits.length
            ? " · Ranked passages. Check the source before citing."
            : " · No matching passages. Try different wording."),
      ),
    );
    if (ask) {
      const best = node("div", undefined, "quotation");
      if (answer) {
        best.append(node("b", "Spark selected this passage"), node("blockquote", answer.quote));
        for (const source of answer.sources) {
          const link = sourceLink(
            files.find((f) => f.name === source.file),
            source.page,
          );
          link.textContent = sourceLabel(source);
          best.append(link);
        }
      } else {
        best.append(node("b", "No exact answer found in the retrieved passages."));
      }
      out.prepend(best);
    }
    for (const [i, hit] of hits.entries()) {
      const item = node("details");
      item.open = i === 0 && !answer;
      const summary = node("summary", sourceLabel(hit));
      if (Number.isFinite(hit.score))
        summary.append(node("small", "Similarity " + hit.score.toFixed(3)));
      item.append(
        summary,
        node("blockquote", hit.text),
        sourceLink(
          files.find((f) => f.name === hit.file),
          hit.page,
        ),
      );
      out.append(item);
    }
  } catch (err) {
    if (run !== searchVersion) return;
    if (err.message.includes("expired")) indexPromise = null;
    out.textContent = err.message;
  } finally {
    if (run === searchVersion) {
      $("ask").disabled = $("search").disabled = false;
      if (
        document.activeElement === document.body ||
        $("searchForm").contains(document.activeElement)
      )
        out.scrollIntoView({ block: "nearest" });
    }
  }
};
