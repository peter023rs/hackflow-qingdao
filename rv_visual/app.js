"use strict";
const $ = (id) => document.getElementById(id),
  all = (s) => [...document.querySelectorAll(s)];
let result,
  revision,
  ticket,
  kind,
  epoch = 0;
const tell = (s, warn = false) => {
  $("notice").textContent = s;
  $("notice").className = warn ? "warn" : "";
};
async function api(action, data = {}) {
  const response = await fetch("/api/" + action, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Session": document.body.dataset.session,
      "x-rv": "local",
    },
    body: JSON.stringify(data),
  });
  const obj = await response.json();
  if (obj.sent) $("sent").textContent = obj.sent;
  if (!response.ok)
    throw Error(obj.error || "会话过期或操作被拒绝，请刷新后重新导入");
  return obj;
}
window.onunhandledrejection = (e) => {
  tell(e.reason.message, true);
  $("approval").hidden = true;
};
$("engine").value = document.body.dataset.engine;
function connection() {
  $("connection").textContent =
    $("engine").value === "rules"
      ? "规则模式 · 未连接模型"
      : "真实 E2 · " + $("engine").value + " 待验证";
}
connection();
function reset() {
  connection();
  epoch++;
  result = null;
  revision = null;
  for (const id of ["results", "audit", "exclusion"]) $(id).hidden = true;
  $("source").textContent = "待复算";
  tell("请核对字段、问题与单位，然后复算。");
  revoke();
}
function revoke() {
  grantEpoch++;
  $("approval").hidden = true;
  $("payload").textContent = "";
  if (ticket) {
    ticket = null;
    return api("cancel");
  }
}
let publicSource = false,
  inputs = [],
  grantEpoch = 0;
function mode() {
  revoke();
  const m = $("mode").value;
  const allowed = publicSource && result?.task === "compare";
  $("cloud").hidden = m === "local";
  $("items").hidden = m !== "data" || !allowed;
  all("#items input").forEach((e) => {
    e.checked = false;
    e.onchange = revoke;
  });
  $("plan").hidden = m === "data" && !allowed;
  $("boundary").textContent =
    m === "data"
      ? allowed
        ? "仅限预核准公开夹具。逐项选择两组均值、单位和计数，组合信息可能暴露差异，仅本机模拟。"
        : "普通输入和 E2 派生统计均禁止发布。可选择公开合成批次演示。"
      : "仅规划元数据，不发送任何数值。任务可能泄露研究意图。审批有效 60 秒。";
}
function setTask() {
  const task = $("task").value;
  $("engine").disabled = task !== "paired_error";
  if ($("engine").disabled) $("engine").value = "rules";
  reset();
  const cols = all("#fields select");
  const selected = inputs.findIndex((f) => f.choice === "measurement");
  cols.forEach((el, i) => {
    const f = inputs[i];
    el.value =
      task === "paired_error"
        ? f.choice
        : task === "compare" && f.group
          ? "group"
          : i === selected
            ? f.choice
            : "";
    el.disabled = f.group ? task !== "compare" : !f.options.length;
  });
}
$("task").onchange = setTask;
$("batch").onclick = () => load("batch");
$("reverse").onclick = () => load("reverse");
$("mode").onchange = mode;
$("engine").onchange = () => {
  reset();
  connection();
};
for (const id of ["unit", "question", "exclude"])
  $(id).oninput = () => {
    const checked = $("exclude").checked;
    reset();
    $("exclude").checked = id === "exclude" && checked;
    if (id === "exclude") $("exclusion").hidden = false;
  };
async function load(sample, sheet = "") {
  reset();
  const tag = epoch;
  $("run").disabled = true;
  $("exclude").checked = false;
  $("fields").replaceChildren();
  if (!sheet) {
    $("sheet").hidden = true;
    $("unit").value = "";
    $("question").value = "";
    $("info").textContent = "正在读取";
  }
  let data;
  if (sample) {
    $("file").value = "";
    publicSource = sample !== true;
    data = await api(publicSource ? sample : "sample");
  } else {
    publicSource = false;
    const f = $("file").files[0];
    if (!f || f.size > 4000000) throw Error("请选择不超过 4 MB 的文件");
    const bytes = new Uint8Array(await f.arrayBuffer());
    let str = "";
    for (let i = 0; i < bytes.length; i += 8192)
      str += String.fromCharCode(...bytes.subarray(i, i + 8192));
    data = await api("load", {
      fmt: f.name.split(".").pop().toLowerCase(),
      data: btoa(str),
      sheet,
    });
  }
  if (tag !== epoch) return;
  if (data.sheets) {
    $("sheet").replaceChildren(
      new Option("请选择工作表", ""),
      ...data.sheets.map((t) => new Option(t, t)),
    );
    $("sheet").hidden = false;
    $("info").textContent = "检测到多个工作表";
    return;
  }
  $("info").textContent =
    (sample ? "虚构材料硬度" : "本地表格") +
    " · " +
    data.count +
    " 行 · " +
    data.fields.length +
    " 列" +
    (data.suspect.length
      ? "　疑似指令已隔离，行 " + data.suspect.join(",")
      : "");
  if (sample) {
    $("unit").value = "HV";
    $("question").value = data.question;
  }
  for (const f of data.fields) {
    const row = document.createElement("div"),
      label = document.createElement("span"),
      select = document.createElement("select");
    row.className = "row";
    label.textContent = f.name + " · " + f.role;
    select.add(new Option("排除", ""));
    if (f.group) select.add(new Option("本地分组", "group"));
    for (const v of f.options)
      select.add(new Option(v === "measurement" ? "本地实测" : "本地预测", v));
    select.value = f.choice;
    select.disabled = !f.options.length;
    select.onchange = () => {
      reset();
      $("exclude").checked = false;
    };
    select.setAttribute("aria-label", f.name + " 的用途");
    row.append(label, select);
    $("fields").append(row);
  }
  inputs = data.fields;
  $("task").value = publicSource ? "compare" : "paired_error";
  setTask();
  $("run").disabled = false;
}
$("sample").onclick = () => load(true);
$("file").onchange = () => load(false);
$("sheet").onchange = () => load(false, $("sheet").value);
function draw(k) {
  kind = k;
  $("chart").innerHTML = result.charts[k];
  all("[data-kind]").forEach((b) =>
    b.classList.toggle("active", b.dataset.kind === k),
  );
}
all("[data-kind]").forEach((b) => (b.onclick = () => draw(b.dataset.kind)));
$("run").onclick = async () => {
  reset();
  const tag = epoch;
  $("run").disabled = true;
  $("stop").hidden = false;
  tell(
    $("task").value === "paired_error"
      ? "正在运行 E2 工具链…"
      : "正在进行本机规则统计…",
  );
  const engine = $("engine").value;
  try {
    const task = $("task").value;
    const pair = task === "paired_error";
    const x = await api(pair ? "analyze" : "statistics", {
      question: $("question").value,
      unit: $("unit").value,
      choices: all("#fields select").map((el) => el.value),
      ...(pair ? { engine } : { task }),
      exclude: $("exclude").checked,
    });
    if (tag !== epoch) return;
    result = x.result;
    revision = x.revision;
    const l = result.lines;
    $("audit").hidden = false;
    $("lines").textContent =
      "缺失 " +
      (l.missing.join(",") || "无") +
      " · 无效 " +
      (l.invalid.join(",") || "无") +
      " · 有效 " +
      l.valid.join(",");
    $("exclusion").hidden = !l.invalid.length;
    if (result.review) return tell(result.reason, true);
    const m = result.metrics;
    if (engine !== "rules")
      $("connection").textContent =
        "真实 E2 已验证 · " +
        (engine === "18088" ? "spark-x26" : "Spark-X2.6-4B");
    $("source").textContent =
      (engine === "rules"
        ? "本地规则"
        : "E2 · " +
          engine +
          " · 排队 " +
          result.timing.queue_ms +
          " ms / 推理 " +
          result.timing.inference_ms +
          " ms") +
      (pair ? " / 7 步通过" : " / " + $("task").selectedOptions[0].text);
    tell(
      "有效 " +
        m.n +
        " 对　·　缺失 " +
        m.missing +
        "　·　无效 " +
        m.invalid +
        "　·　输入与输出 " +
        m.unit +
        (pair ? "（R² 无量纲）" : ""),
    );
    $("stats").replaceChildren();
    for (const [key, name] of Object.entries(
      pair
        ? {
            mae: "MAE",
            rmse: "RMSE",
            bias: "Bias",
            r2: "R²",
          }
        : { mean: "均值", median: "中位数", sd: "标准差", n: "有效样本" },
    )) {
      const div = document.createElement("div"),
        v = document.createElement("b");
      div.textContent = name;
      v.textContent =
        m[key] === null ? "不可计算" : Number(m[key].toPrecision(6)).toString();
      div.append(v);
      $("stats").append(div);
    }
    $("claim").textContent = result.claim + "\n" + result.basis;
    $("results").hidden = false;
    const labels = {
      scatter: "实测与预测",
      residual: "残差图",
      histogram: "误差分布",
      distribution: "单变量分布",
      groups: "组间比较",
    };
    document.querySelector(".tabs").replaceChildren(
      ...Object.keys(result.charts).map((k) => {
        const btn = document.createElement("button");
        btn.textContent = labels[k];
        btn.dataset.kind = k;
        btn.onclick = () => draw(k);
        return btn;
      }),
    );
    $("why").textContent = pair
      ? "实测对预测用于核对一致性，残差零线便于识别偏差，分布展示频数。"
      : "任务由本地规则工具完成，切图沿用同一批有效样本。";
    draw(
      pair && !/残差|误差分布/.test($("question").value)
        ? "scatter"
        : result.focus,
    );
    mode();
  } catch (e) {
    if (tag !== epoch) return;
    if (engine !== "rules") $("connection").textContent = "E2 未通过验证";
    tell(e.message, true);
  } finally {
    $("run").disabled = !$("fields").children.length;
    $("stop").hidden = true;
  }
};
$("stop").onclick = async () => {
  reset();
  await api("cancel");
  tell("已取消，可重新复算");
};
$("clear").onclick = async () => {
  await api("clear");
  location.reload();
};
$("plan").onclick = async () => {
  const tag = epoch;
  const seq = ++grantEpoch;
  const approved = all("#items input:checked").map((e) => e.value);
  const r = await api("advise", { mode: $("mode").value, approved });
  if (tag !== epoch || seq !== grantEpoch) return api("cancel");
  $("payload").textContent =
    JSON.stringify(r.request, null, 2) + "\nSHA-256 " + r.digest;
  ticket = r.ticket;
  $("approval").hidden = false;
};
$("cancel").onclick = revoke;
$("send").onclick = async () => {
  const tag = epoch;
  const data = { ticket, approved: true };
  ticket = null;
  $("approval").hidden = true;
  const seq = grantEpoch;
  const r = await api("approve", data);
  if (tag === epoch && result && seq === grantEpoch) {
    draw(r.chart);
    $("why").textContent =
      "建议图表 · " + r.labels.join("、") + " · " + r.summary;
    tell(
      "本地校验通过 · " +
        r.steps.join(" → ") +
        " · " +
        ($("mode").value === "plan"
          ? "仅规划元数据"
          : "模拟批准两组均值和计数"),
    );
  }
};
$("local").onclick = () => {
  $("mode").value = "local";
  mode();
  tell("保留本机复算结果，可自行切换图表。");
};
const dialog = document.querySelector("dialog");
$("close").onclick = () => dialog.close();
$("preview").onclick = async () => {
  const { html } = await api("preview", { revision, chart: kind });
  const doc = new DOMParser().parseFromString(html, "text/html");
  $("paper").replaceChildren(...doc.body.childNodes);
  dialog.showModal();
};
all("[data-ext]").forEach(
  (b) =>
    (b.onclick = async () => {
      const ext = b.dataset.ext;
      const data = await api("save", {
        revision,
        chart: kind,
        permission: "save_local",
      });
      let blob =
        ext === "json"
          ? new Blob([data.config], { type: "application/json" })
          : ext === "html"
            ? new Blob([data.html], { type: "text/html" })
            : new Blob([data.svg], { type: "image/svg+xml" });
      if (ext === "png") {
        const image = new Image();
        image.src = URL.createObjectURL(blob);
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 1520;
        canvas.height = 840;
        canvas.getContext("2d").drawImage(image, 0, 0, 1520, 840);
        URL.revokeObjectURL(image.src);
        blob = await new Promise((resolve) => canvas.toBlob(resolve));
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "ResearchVault-" + kind + "." + ext;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      await api("preview", { revision, chart: kind });
    }),
);
