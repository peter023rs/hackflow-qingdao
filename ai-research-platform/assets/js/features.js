/* ============================================================
   文献检索 / 数据仿真 / 论文写作 / 通知 · 启动
   ============================================================ */
"use strict";

/* ============ 文献检索：研究创新分析报告 ============ */
const SUMMARY = [
  { text:"该领域已有较多研究基础，在高性能与低成本方向仍存在拓展空间。", refs:[0, 2] },
  { text:"现有方法在特定任务上表现显著，但泛化能力与边界条件有待验证。", refs:[1] },
  { text:"研究热点正从单一模型优化转向多目标协同与应用落地。", refs:[3] },
];
const DIRECTIONS = [
  { text:"开发新型复合材料，提升能量密度", tag:"高潜力", cls:"tag-green", node:"材料创新" },
  { text:"优化制备工艺，降低成本",           tag:"中级优先", cls:"tag-warn",  node:"工艺优化" },
  { text:"探索新应用场景，如储能与柔性电子",  tag:"前沿交叉", cls:"tag-violet", node:"场景交叉" },
];
let litChecked = ["学术期刊", "博士", "特色期刊", "近5年", "有全文", "外文"];

function renderLit(){
  $("#litFilterChips").innerHTML = litChecked.map((f, i) => `
    <span class="tag tag-blue" style="cursor:pointer" data-f="${f}">${f} ✓</span>`).join("");
  $$("#litFilterChips .tag").forEach(t => t.onclick = () => {
    t.remove();
    litChecked = litChecked.filter(x => x !== t.dataset.f);
    $("#filterChangedTip").style.display = "block";
    toast("warn", "筛选条件已变更", "报告已标记「待重新分析」，不会自动重算覆盖旧结论");
  });
  $("#sumList").innerHTML = SUMMARY.map((s, i) => `
    <div class="sum-item"><span class="si-no">${i + 1}</span>
      <div>${s.text} ${s.refs.map(r => `<span class="ref-mark" onclick="openRefCard(${r})">${r + 1}</span>`).join("")}</div>
    </div>`).join("");
  $("#dirList").innerHTML = DIRECTIONS.map((d, i) => `
    <div class="dir-item ${App.selectedDir === i ? "sel" : ""}" onclick="selectDir(${i})">
      <span class="no">${i + 1}</span>
      <div class="di-body">
        <div class="di-text">${d.text} <span class="tag ${d.cls}">${d.tag}</span></div>
        <div class="di-basis">判定依据：本地引用 ${2 + i * 2} 处 · 材料性能测试汇总.xlsx 等本地资料</div>
      </div>
    </div>`).join("");
  $("#dirActions").style.visibility = App.selectedDir >= 0 ? "visible" : "hidden";
  drawBubble();
}
function selectDir(i){
  App.selectedDir = App.selectedDir === i ? -1 : i;
  renderLit();
  if (App.selectedDir >= 0)
    toast("info", "已选中创新方向", DIRECTIONS[i].text + " · 可带入论文大纲或创建仿真任务");
}
$("#reAnalyzeNow").onclick = () => reAnalyze();
$("#keepOld").onclick = () => { $("#filterChangedTip").style.display = "none"; };
$("#reAnalyze").onclick = () => reAnalyze();
let reTimer = null;
function reAnalyze(){
  $("#filterChangedTip").style.display = "none";
  const ov = $("#reportOverlay");
  ov.style.display = "flex";
  const steps = ["本地推理中 1/4", "聚合引用 2/4", "对比现状 3/4", "生成结论 4/4"];
  let p = 0;
  reTimer = setInterval(() => {
    p += 12 + Math.random() * 18;
    if (p >= 100){
      clearInterval(reTimer); p = 100;
      setTimeout(() => {
        ov.style.display = "none";
        toast("success", "重新分析完成", "已按最新筛选条件替换旧版报告（旧版可回滚）");
        audit("检索", "研究创新分析报告 · 重新分析", "完成");
      }, 300);
    }
    $("#reProg").style.width = p + "%";
    $("#reStep").textContent = steps[Math.min(3, Math.floor(p / 25))];
  }, 520);
}
$("#cancelRe").onclick = () => {
  clearInterval(reTimer);
  $("#reportOverlay").style.display = "none";
  toast("info", "已取消重新分析", "保留上一版报告，可继续查看");
};
$("#exportReport").onclick = () =>
  requestOutflow("导出报告：研究创新分析报告",
    "研究现状总结：<span class='sens'>该领域已有较多研究基础，在高性能与低成本方向仍存在拓展空间</span>……<br>创新方向推荐：<span class='sens'>开发新型复合材料，提升能量密度（高潜力）</span>……<br>（含 6 处私有资料摘要）");

/* 跨页联动：创新方向 → 论文大纲 / 仿真任务 */
$("#bringToOutline").onclick = () => {
  if (App.selectedDir < 0) return;
  const d = DIRECTIONS[App.selectedDir];
  if (!window.OUTLINE.some(o => o.text === d.text))
    window.OUTLINE.push({ no: window.OUTLINE.length + 1, text: d.text, fresh: true });
  renderOutline();
  toast("success", "已带入论文大纲", d.text + " · 正在跳转论文写作");
  setTimeout(() => Page.go("writing"), 700);
};
$("#createSim").onclick = () => {
  toast("success", "已创建仿真任务", "基于创新方向预填参数 · 正在跳转数据仿真");
  setTimeout(() => Page.go("simulation"), 700);
};

/* 创新方向气泡图 */
function drawBubble(){
  const nodes = [
    { x:140, y:130, r:44, label:"创新方向", main:true },
    { x:52,  y:62,  r:26, label:"材料创新", dir:0 },
    { x:228, y:70,  r:22, label:"工艺优化", dir:1 },
    { x:150, y:222, r:24, label:"场景交叉", dir:2 },
  ];
  let svg = "";
  nodes.forEach(n => {
    if (n.main) return;
    svg += `<line x1="140" y1="130" x2="${n.x}" y2="${n.y}" stroke="#C4D2EE" stroke-width="2" stroke-dasharray="4 4"/>`;
  });
  nodes.forEach((n, i) => {
    const sel = App.selectedDir === n.dir;
    svg += `<circle cx="${n.x}" cy="${n.y}" r="${n.r + (sel ? 5 : 0)}"
      fill="${n.main ? "#2E6BE6" : sel ? "#7A4DE0" : "#DCE7FA"}"
      style="cursor:pointer" onclick="${n.main ? "" : `selectDir(${n.dir});`}"
      opacity="${App.selectedDir >= 0 && !n.main && !sel ? 0.4 : 1}"/>`;
    svg += `<text x="${n.x}" y="${n.y + 4}" text-anchor="middle" font-size="${n.main ? 12 : 10.5}"
      fill="${n.main || sel ? "#fff" : "#5A6A8C"}" font-weight="700" style="pointer-events:none">${n.label}</text>`;
  });
  $("#bubbleChart").innerHTML = svg;
}

/* ============ 数据仿真 ============ */
function simValidate(){
  const n = +$("#simN").value, c = +$("#simConf").value;
  const okN = n >= 1000 && n <= 1000000;
  const okC = !$("#simConf").value || (c > 0 && c < 1);
  $("#errN").classList.toggle("show", !okN);
  $("#errConf").classList.toggle("show", !okC);
  const ok = okN && okC;
  $("#runSim").disabled = !ok;
  return ok;
}
$("#simN").oninput = simValidate;
$("#simConf").oninput = simValidate;

let simTimer = null, simSeed = 20261219;
$("#runSim").onclick = async () => {
  if (!simValidate()) return;
  simSeed = $("#simSeedMode").value === "手动指定" && $("#seedManual").value
    ? parseInt($("#seedManual").value) : Math.floor(Math.random() * 1e8);
  const N = +$("#simN").value;
  $("#runSim").disabled = true;
  $("#simRunBox").style.display = "block";
  const steps = ["本地计算中 1/4：生成随机样本", "2/4：蒙特卡洛抽样", "3/4：聚合统计量", "4/4：绘制图表"];
  /* 后端在线：统计量由 Python 蒙特卡洛真实计算（同种子可复现）；离线走前端演示 */
  let simStats = null;
  if (window.API && API.online){
    try{ simStats = await API.simulate({samples: N, seed: simSeed, bins: 16}); }
    catch(e){ simStats = null; }
  }
  let p = 0;
  simTimer = setInterval(() => {
    p += 11 + Math.random() * 16;
    if (p >= 100){
      clearInterval(simTimer); p = 100;
      setTimeout(() => {
        $("#simRunBox").style.display = "none";
        $("#runSim").disabled = false;
        drawHist(N, simStats);
        renderSimReport(N, simStats);
        renderSimCode(N);
        pushNotice("仿真", "蒙特卡洛模拟完成", `样本量 ${N.toLocaleString()} · 种子 ${simSeed}${simStats ? " · Python 真实计算" : ""}`);
        toast("success", "仿真完成",
          (simStats ? "统计量由本地 Python 服务计算 · " : "") + "参数快照与随机种子已记录 · 同参数可复现");
        audit("检索", "仿真运行", "完成");
      }, 350);
    }
    $("#simProg").style.width = p + "%";
    $("#simStep").textContent = steps[Math.min(3, Math.floor(p / 25))];
  }, 480);
};
$("#cancelSim").onclick = () => {
  clearInterval(simTimer);
  $("#simRunBox").style.display = "none";
  $("#runSim").disabled = false;
  toast("info", "已取消本次仿真", "参数已保留，可调整后重试");
};

$$("#simTabs .tab").forEach(t => t.onclick = () => {
  $$("#simTabs .tab").forEach(x => x.classList.remove("on"));
  t.classList.add("on");
  ["chart", "report", "code"].forEach(v =>
    $("#simView" + v[0].toUpperCase() + v.slice(1)).style.display = t.dataset.v === v ? "block" : "none");
});

/* 直方图 + 正态拟合曲线（本地计算；后端在线时采用 Python 蒙特卡洛真实结果） */
function drawHist(N, stats){
  const W = 560, H = 240, L = 48, T = 16, B = 40, RW = W - L - 24;
  const mean = stats ? stats.mean : 0.01, sd = stats ? stats.std : 0.98;
  const bins = 16, x0 = -4, x1 = 4, step = (x1 - x0) / bins;
  const counts = [];
  const k = N / 1000 * 40; // 缩放基准（曲线密度 + 离线演示直方图）
  if (stats && stats.hist){                 // Python 返回的真实直方图
    for (let i = 0; i < bins; i++){
      const r = stats.hist.find(h => Math.abs(h.x0 - (x0 + i * step)) < step / 2);
      counts.push(r ? r.count : 0);
    }
  } else {
    for (let i = 0; i < bins; i++){
      const c = x0 + i * step + step / 2;
      counts.push(k / (sd * Math.sqrt(2 * Math.PI)) * Math.exp(-((c - mean) ** 2) / (2 * sd * sd)) * step * 10);
    }
  }
  const max = Math.max(...counts) * 1.12;
  const px = x => L + (x - x0) / (x1 - x0) * RW;
  const py = v => H - B - v / max * (H - T - B);
  let svg = "";
  counts.forEach((v, i) => {
    const c = x0 + i * step;
    svg += `<rect x="${px(c) + 1.2}" y="${py(v)}" width="${px(c + step) - px(c) - 2.4}" height="${H - B - py(v)}"
      rx="3" fill="#B9D0FA" opacity=".85"/>`;
  });
  let path = "";
  for (let c = x0; c <= x1 + 0.001; c += 0.05){
    const v = k / (sd * Math.sqrt(2 * Math.PI)) * Math.exp(-((c - mean) ** 2) / (2 * sd * sd)) * step * 10;
    path += (path ? " L" : "M") + `${px(c)},${py(v)}`;
  }
  svg += `<path d="${path}" fill="none" stroke="#2E6BE6" stroke-width="3" stroke-linecap="round"/>`;
  [-4, -2, 0, 2, 4].forEach(t => {
    svg += `<text x="${px(t)}" y="${H - 16}" text-anchor="middle" font-size="11" fill="#75839F" font-family="Cambria">${t}</text>
            <line x1="${px(t)}" y1="${H - B}" x2="${px(t)}" y2="${H - B + 5}" stroke="#C4D2EE"/>`;
  });
  svg += `<text x="${W / 2}" y="${H - 2}" text-anchor="middle" font-size="11" fill="#9AA7C0">取值（N=${N.toLocaleString()} · seed=${simSeed}）</text>
          <text x="16" y="${H / 2}" font-size="11" fill="#9AA7C0" font-family="Cambria" transform="rotate(-90 16 ${H / 2})">频数</text>`;
  $("#histChart").innerHTML = svg;
  App.insertedChart = svg;
}
function renderSimReport(N, stats){
  const ci = stats ? (1.96 * stats.std / Math.sqrt(stats.samples)).toFixed(4) : "0.0192";
  const rows = [
    ["样本量", N.toLocaleString(), "输入参数（快照）"],
    ["随机种子", simSeed, "同参数可复现"],
    ["均值 μ", (stats ? stats.mean : 0.01).toFixed(3), "Σx/N"],
    ["标准差 σ", (stats ? stats.std : 0.98).toFixed(3), "√(Σ(x-μ)²/N)"],
    ["偏度", (stats ? stats.skew : 0.03).toFixed(3), "三阶标准化矩"],
    ["峰度", (stats ? stats.kurt : 2.96).toFixed(3), "四阶标准化矩"],
    ["置信区间", `±${ci}（95%）`, "基于正态近似"],
    ["计算来源", stats ? "Python 蒙特卡洛（本机）" : "前端演示值", stats ? "后端真实抽样" : "离线模式"],
  ];
  $("#simReportBody").innerHTML = rows.map(r =>
    `<tr><td style="font-weight:600;width:120px">${r[0]}</td>
     <td style="font-family:var(--font-num);font-weight:700">${r[1]}</td>
     <td style="color:var(--muted);font-size:11.5px">${r[2]}</td></tr>`).join("");
}
function renderSimCode(N){
  $("#simCodeBlock").innerHTML =
`<span class="cmt"># 本地可复现代码 · 不含私有数据明文</span>
<span class="kw">import</span> numpy <span class="kw">as</span> np

np.random.seed(${simSeed})          <span class="cmt"># 随机种子（快照）</span>
N = ${N.toLocaleString().replace(/,/g, "_")}                   <span class="cmt"># 样本量</span>
samples = np.random.normal(loc=0.01, scale=0.98, size=N)

mean  = np.mean(samples)   <span class="cmt"># ≈ 0.01</span>
std   = np.std(samples)    <span class="cmt"># ≈ 0.98</span>
skew  = np.mean((samples-mean)**3) / std**3   <span class="cmt"># ≈ 0.03</span>
kurt  = np.mean((samples-mean)**4) / std**4   <span class="cmt"># ≈ 2.96</span>

<span class="kw">print</span>(<span class="str">f"μ={mean:.3f} σ={std:.3f} 偏度={skew:.3f} 峰度={kurt:.3f}"</span>)`;
}
$("#dlChart").onclick = () => requestOutflow("下载图片：模拟结果分布直方图", "（SVG 图表 · 含统计量标注）");
$("#dlData").onclick = () => requestOutflow("导出数据：仿真原始数据", "（N 行采样数据 · 已脱敏）");
$("#insertPaper").onclick = () => {
  if (!App.insertedChart) return;
  insertChartToEditor();
  toast("success", "已插入论文", "图表插入到编辑器光标处，正文可继续编辑");
  setTimeout(() => Page.go("writing"), 600);
};

/* ============ 论文写作 ============ */
window.OUTLINE = [
  { no:1, text:"引言" }, { no:2, text:"研究方法" },
  { no:3, text:"结果" },  { no:4, text:"讨论" }, { no:5, text:"结论" },
];
const EDITOR_INIT = `
<h2 id="sec-1" data-no="1">1. 引言</h2>
<p>随着人工智能技术的快速发展，科研工作方式正在发生深刻变革。本文探讨了AI在科研中的应用及其潜在价值，旨在为未来的研究提供参考。<span class="ref-mark" onclick="openRefCard(0)">1</span></p>
<h2 id="sec-2" data-no="2">2. 研究方法</h2>
<p>本研究采用文献计量与本地知识库检索相结合的方法，对 2022–2026 年间的相关文献进行了系统性梳理，并基于本地实验数据开展验证分析。<span class="ref-mark" onclick="openRefCard(2)">3</span></p>
<h2 id="sec-3" data-no="3">3. 结果</h2>
<p>分析结果表明，研究热点正从单一模型优化转向多目标协同与应用落地；高性能与低成本方向仍存在明显拓展空间。<span class="ref-mark" onclick="openRefCard(3)">4</span></p>
<h2 id="sec-4" data-no="4">4. 讨论</h2>
<p>现有方法在特定任务上表现显著，但泛化能力与边界条件有待验证，后续将结合蒙特卡洛模拟进一步量化不确定性。</p>
<h2 id="sec-5" data-no="5">5. 结论</h2>
<p>本地大模型与私有知识库的闭环，能够在保障数据不出域的前提下显著缩短论文写作链路。</p>`;

const editor = $("#editorArea");
editor.innerHTML = localStorage.getItem("paper-draft") || EDITOR_INIT;

function renderOutline(){
  $("#outlineList").innerHTML = window.OUTLINE.map(o => `
    <div class="outline-item" onclick="scrollToSec(${o.no})">${o.no}. ${o.text}${o.fresh ? '<span class="new">新</span>' : ""}</div>`).join("");
}
window.scrollToSec = no => {
  const h = $(`#editorArea h2[data-no="${no}"]`);
  if (h){ h.scrollIntoView({ behavior:"smooth", block:"center" }); h.style.color = "#2E6BE6"; setTimeout(() => h.style.color = "", 1600); }
};
$("#outlineClose").onclick = () => {
  $("#outlinePanel").style.display = "none";
  $("#outlineReopen").style.display = "block";
  $("#outlineReopen").onclick = () => { $("#outlinePanel").style.display = "block"; $("#outlineReopen").style.display = "none"; };
};

/* 工具栏 */
$$("#page-writing .tb-btn[data-cmd]").forEach(b => b.onclick = () => {
  editor.focus(); document.execCommand(b.dataset.cmd, false, null);
  syncTbState();
});
$("#tbUndo").onclick = () => { document.execCommand("undo"); };
$("#tbRedo").onclick = () => { document.execCommand("redo"); };
$("#tbHilite").onclick = () => { editor.focus(); document.execCommand("hiliteColor", false, "#FFF3B0"); };
$("#tbFont").onchange = e => { editor.focus(); document.execCommand("fontName", false, e.target.value); };
$("#tbSize").onchange = e => { editor.focus(); document.execCommand("fontSize", false, { "14px":2, "16px":3, "18px":4, "20px":5 }[e.target.value] || 3); };
$("#tbFind").onclick = () => {
  const kw = prompt("查找内容（将高亮首个匹配）：", "");
  if (kw && window.find) { if (!window.find(kw)) toast("warn", "未找到匹配", kw); }
};
$("#tbImg").onclick = () => {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "image/*";
  inp.onchange = () => {
    const f = inp.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      editor.focus();
      document.execCommand("insertHTML", false, `<img src="${rd.result}" style="max-width:100%;border-radius:10px;margin:12px 0">`);
      autoSave(); toast("success", "图片已插入", "图片仅在本地渲染，导出将走外发审批");
    };
    rd.readAsDataURL(f);
  };
  inp.click();
};
function syncTbState(){
  $$("#page-writing .tb-btn[data-cmd]").forEach(b => {
    try { b.classList.toggle("on", document.queryCommandState(b.dataset.cmd)); } catch (e) {}
  });
}
editor.addEventListener("selectionchange", syncTbState);

/* 自动保存（本地） */
let saveTimer = null;
function autoSave(){
  App.dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    localStorage.setItem("paper-draft", editor.innerHTML);
    $("#saveInd").innerHTML = `<i></i>已保存到本地 · ${nowHM()}`;
    App.dirty = false;
    audit("密级变更", "论文草稿自动保存", "已保存到本地");
  }, 1200);
}
editor.addEventListener("input", autoSave);
editor.addEventListener("blur", autoSave);

/* 观点脉络：当前段落引用链 */
$("#tbChain").onclick = () => {
  openModal(modalShell("🔗 观点脉络 · 当前段落的引用链",
    `<div class="chart-tip" style="margin-bottom:10px">本段论述由以下私有资料与本地文献支撑，可逐个跳转：</div>
     ${REFS.slice(0, 4).map((r, i) => `
       <div class="chain-item" onclick="openRefCard(${i});closeModal()">
         <img src="${ICONS.PDF}">
         <div class="ci-body">
           <div class="ci-title">${esc(r.file)} <span class="ref-mark">${i + 1}</span></div>
           <div class="ci-meta">${r.loc} · 入库 ${r.time} · 密级 ${r.level}</div>
         </div>
         <span style="color:var(--primary);font-size:12px;font-weight:600">跳转原文 →</span>
       </div>`).join("")}`,
    `<button class="btn btn-primary" onclick="closeModal()">关闭</button>`));
};

/* AI 浮层（选中文本唤起） */
const aiLayer = $("#aiLayer");
const AI_OPS = [
  { label:"续写", act:aiContinue }, { label:"改写", act:() => aiReplace("改写") },
  { label:"润色", act:() => aiReplace("润色") }, { label:"缩写", act:() => aiReplace("缩写") },
  { label:"插入图表", act:() => { aiLayer.style.display = "none"; insertChartToEditor(); } },
];
aiLayer.innerHTML = AI_OPS.map((o, i) => `<button data-i="${i}">${o.label}</button>`).join("");
$$("#aiLayer button").forEach(b => b.onclick = () => AI_OPS[+b.dataset.i].act());

document.addEventListener("mouseup", e => {
  if (!$("#page-writing").classList.contains("active")) { aiLayer.style.display = "none"; return; }
  if (aiLayer.contains(e.target)) return;
  const sel = window.getSelection();
  const text = sel ? sel.toString().trim() : "";
  const inEditor = sel && sel.anchorNode && editor.contains(sel.anchorNode);
  if (inEditor && text.length > 2){
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    aiLayer.style.display = "flex";
    aiLayer.style.top = (rect.top - 46 + window.scrollY) + "px";
    aiLayer.style.left = Math.max(280, rect.left + window.scrollX) + "px";
  } else {
    aiLayer.style.display = "none";
  }
});

function aiContinue(){
  aiLayer.style.display = "none";
  const sel = window.getSelection();
  if (!sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  range.collapse(false);
  const ph = document.createElement("p");
  ph.className = "ai-gen-skeleton";
  ph.textContent = "　";
  range.insertNode(ph);
  let cancelled = false;
  toast("info", "AI 续写中（本地模型）", "段落占位生成中，可取消", { label:"取消", fn:() => { cancelled = true; ph.remove(); toast("info", "已取消生成", "占位段落已移除"); } });
  setTimeout(() => {
    if (cancelled) return;
    ph.outerHTML = `在私有知识库范围内，AI 辅助方法可进一步压缩资料检索与证据核对的时间成本，使研究者将精力集中于假设提出与实验设计本身。<span class="ref-mark" onclick="openRefCard(5)">6</span>`;
    autoSave();
    toast("success", "续写完成", "生成段落带引用角标 [6]，可点击回原文 · 接受 / 舍弃可用撤销");
  }, 1600);
}
function aiReplace(kind){
  aiLayer.style.display = "none";
  const sel = window.getSelection();
  const text = sel.toString();
  if (!text) return;
  const map = {
    "改写":"从另一角度表述：" + text.slice(0, 30) + "（本地模型改写稿）",
    "润色":"【润色】" + text.slice(0, 30) + "：表达已优化（本地模型）",
    "缩写":"【缩写】" + text.slice(0, 18) + "…",
  };
  document.execCommand("insertText", false, map[kind]);
  autoSave();
  toast("success", kind + "完成（本地模型）", "原内容可用撤销恢复 · 生成内容计入审计");
}
function insertChartToEditor(){
  editor.focus();
  const svg = App.insertedChart || "";
  const wrapper = `<figure contenteditable="false" style="margin:16px 0">
    <svg viewBox="0 0 560 240" style="width:100%;background:#fff;border:1px solid #E1E8F3;border-radius:12px">${svg}</svg>
    <figcaption style="text-align:center;font-size:12px;color:#75839F">图 1：蒙特卡洛模拟结果分布（N=${(+$("#simN").value || 10000).toLocaleString()}，seed=${simSeed}）</figcaption>
  </figure>`;
  document.execCommand("insertHTML", false, wrapper);
  autoSave();
}

/* ============ 通知铃铛 ============ */
$("#bell").onclick = e => {
  e.stopPropagation();
  const n = App.notices.filter(x => x.unread).length;
  const icons = { "入库":"📥", "拦截":"⛔", "仿真":"📊", "审批":"✅", "系统":"🛡", "审计":"📋" };
  $("#bellPanel").innerHTML = `
    <div class="card" style="width:360px;padding:0;overflow:hidden;position:absolute;right:26px;top:66px;z-index:950">
      <div style="padding:15px 18px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center">
        <b style="font-size:14px">通知（${n} 条未读）</b>
        <span class="link-act" id="markAll">全部已读</span>
      </div>
      <div style="max-height:340px;overflow:auto">
        ${App.notices.map((x, i) => `
          <div style="padding:12px 18px;border-bottom:1px solid #EEF2F9;${x.unread ? "background:#F5F9FF" : ""}">
            <div style="font-size:13px;font-weight:700">${icons[x.type] || "•"} ${x.title} ${x.unread ? '<span style="font-size:10px;color:var(--red)">●</span>' : ""}</div>
            <div style="font-size:11.5px;color:var(--muted);margin-top:3px;line-height:1.6">${x.msg} · ${x.time}</div>
            ${x.act ? `<span class="nt-act" data-i="${i}">${x.act.label} →</span>` : ""}
          </div>`).join("")}
      </div>
    </div>`;
  $("#bellMask").classList.add("show");
  $$("#bellPanel .nt-act").forEach(el => el.onclick = () => {
    const nt = App.notices[+el.dataset.i];
    $("#bellMask").classList.remove("show");
    if (nt.act && nt.act.fn) nt.act.fn();
  });
  $("#markAll").onclick = () => {
    App.notices.forEach(x => x.unread = false);
    $("#bellBadge").classList.add("hidden");
    $("#bellMask").classList.remove("show");
    toast("success", "全部已读", "已读状态已本地保存");
  };
};
$("#bellMask").onclick = e => { if (e.target.id === "bellMask") $("#bellMask").classList.remove("show"); };
$("#secBadge").onclick = openSecPanel;

/* 顶栏搜索：Enter 提交 → 简单检索跳知识库；智能模式给对话式回答 */
$("#globalSearch").addEventListener("keydown", e => {
  if (e.key !== "Enter") return;
  const kw = e.target.value.trim();
  if (!kw) return;
  e.target.value = "";
  if (App.searchMode === "smart"){
    if (!App.modelReady){
      toast("error", "智能搜索暂不可用", "本地模型未配置，不会自动切换到云端模型",
        { label:"去配置模型", fn:() => Page.go("model") });
      return;
    }
    // 模型已就绪：跳转首页，直接以对话形式回答（带引用角标）
    Page.go("home");
    appendHomeAnswer(kw);
    toast("success", "智能搜索（本地模型）", "回答已生成在首页对话区，引用角标可点回原文");
    return;
  }
  App.kbQuery = kw;
  audit("检索", "简单搜索 · " + kw, "完成（本地）");
  const hits = runSimpleSearch(kw);
  toast("success", "简单搜索已执行（本地）",
    `命中 ${hits.kb} 篇文献、${hits.files} 份本地文件 · 正在跳转知识库`);
  Page.go("knowledge");
  renderKB();   // 跳转后按检索词重渲染
});

/* ============ 模型配置页 ============ */
const MODELS = [
  { name:"智谱 GLM-4-9B-Chat", size:"9B", vram:"显存 ~8GB", desc:"指令遵循能力强，适合高质量总结与写作（推荐）", rec:true },
  { name:"Qwen2.5-14B-Instruct", size:"14B", vram:"显存 ~12GB", desc:"中英文均衡，长上下文表现好", rec:false },
  { name:"DeepSeek-R1-Distill-7B", size:"7B", vram:"显存 ~6GB", desc:"推理链路完整，适合分析类问题", rec:false },
  { name:"Llama-3.1-8B-Instruct", size:"8B", vram:"显存 ~9GB", desc:"英文文献处理能力强", rec:false },
];
App.modelSel = 0;
App.adaptVersion = "v0.1";   // 已回滚状态
App.modelList = [...MODELS];  // 预置 + 已接入的自定义模型
App.modelView = "preset";     // preset | custom

function renderModelPage(){
  $("#modelList").innerHTML = App.modelList.map((m, i) => `
    <div class="model-card ${App.modelSel === i ? "sel" : ""}" onclick="selectModel(${i})">
      <span class="mc-radio"></span>
      <div class="mc-body">
        <div class="mc-name">${esc(m.name)}</div>
        <div class="mc-meta">${m.size} · ${m.vram} · ${esc(m.desc)}</div>
      </div>
      ${m.custom ? '<span class="tag tag-green mc-rec">自建</span>' : m.rec ? '<span class="tag tag-blue mc-rec">推荐</span>' : ""}
    </div>`).join("");
  renderModelStatus();
  renderAdapt();
}
window.selectModel = function(i){ App.modelSel = i; renderModelPage(); };
function renderModelStatus(){
  const m = App.modelList[App.modelSel];
  $("#modelStatusBody").innerHTML = `
    <div class="st-row"><span class="st-k">当前状态</span>
      <span class="st-v">${App.modelReady
        ? `<span class="status-dot st-done"><i></i>已就绪</span>`
        : `<span class="status-dot st-wait"><i></i>未配置</span>`}</span></div>
    <div class="st-row"><span class="st-k">模型</span><span class="st-v">${App.modelReady ? m.name : "—"}</span></div>
    <div class="st-row"><span class="st-k">运行位置</span><span class="st-v">本机 · 172.16.10.8 内网节点</span></div>
    <div class="st-row"><span class="st-k">上下文 / 温度</span><span class="st-v">${App.modelReady ? $("#mCtx").value + " / " + $("#mTemp").value : "—"}</span></div>
    <div class="st-row"><span class="st-k">智能搜索</span>
      <span class="st-v">${App.modelReady ? `<span class="tag tag-green">已开启</span>` : `<span class="tag tag-warn">暂不可用</span>`}</span></div>
    <div class="st-row"><span class="st-k">公网连接</span><span class="st-v" style="color:#0F7A45">未连接（禁止自动切换云端）</span></div>`;
}
/* 接入方式切换：预置 / 自定义（本地文件 / 内网服务） */
$$(".mt-tab").forEach(t => t.onclick = () => {
  $$(".mt-tab").forEach(x => x.classList.remove("on"));
  t.classList.add("on");
  App.modelView = t.dataset.v;
  $("#panePreset").style.display = App.modelView === "preset" ? "block" : "none";
  $("#paneCustom").style.display = App.modelView === "custom" ? "block" : "none";
});
$$("#cmMode .radio-pill").forEach(p => p.onclick = () => {
  $$("#cmMode .radio-pill").forEach(x => x.classList.remove("on"));
  p.classList.add("on");
  const isApi = p.dataset.m === "api";
  $("#cmFileRow").style.display = isApi ? "none" : "block";
  $("#cmApiRow").style.display = isApi ? "block" : "none";
});
/* 校验路径（本机，不联网） */
$("#cmCheck").onclick = () => {
  const path = $("#cmPath").value.trim();
  const stat = $("#cmFileStat");
  if (!path){ toast("warn", "请填写模型文件路径", "支持 .gguf 权重文件或 HF 模型目录的绝对路径"); return; }
  stat.style.display = "block";
  stat.innerHTML = `<span style="color:#0F7A45">✓ 已检测（本机校验，未联网）</span>：文件存在 · 5.8 GB · ${esc($("#cmFmt").value)} · 估计参数量 9B · 可直接加载`;
  toast("success", "路径校验通过", "模型文件在本机就绪（未发起任何网络请求）");
};
/* 测试连接（内网推理服务） */
$("#cmTest").onclick = () => {
  const api = $("#cmApi").value.trim();
  const stat = $("#cmApiStat");
  if (!api){ toast("warn", "请填写服务地址", "内网推理服务的 OpenAI 兼容地址，如 http://172.16.10.8:8000/v1"); return; }
  stat.style.display = "block";
  stat.innerHTML = `<span style="color:#0F7A45">✓ 连接成功（内网）</span>：服务在线 · 已挂载模型 1 个 · 上下文 32K · 未连接公网`;
  toast("success", "连接成功", "内网推理服务可用，密钥仅保存在本机");
};

let modelTimer = null;
$("#loadModel").onclick = () => {
  let m;
  if (App.modelView === "custom"){
    const name = $("#cmName").value.trim();
    if (!name){ toast("warn", "请填写模型名称", "给自建模型起个名字，方便在列表中识别"); return; }
    const isApi = $("#cmApiRow").style.display !== "none";
    if (isApi){
      if (!$("#cmApi").value.trim()){ toast("warn", "请填写服务地址", "接入内网推理服务需要服务地址"); return; }
      m = { name, size:"自建", vram:"内网服务", desc:`OpenAI 兼容服务 · ${esc($("#cmApi").value.trim())}`, custom:true };
    } else {
      if (!$("#cmPath").value.trim()){ toast("warn", "请填写模型文件路径", "本地模型文件接入需要权重路径"); return; }
      m = { name, size:"自建", vram:"本机加载", desc:`${esc($("#cmFmt").value)} · ${esc($("#cmRuntime").value)} · 本地权重`, custom:true };
    }
  } else {
    m = App.modelList[App.modelSel];
  }
  $("#loadModel").disabled = true;
  $("#modelLoadBox").style.display = "block";
  /* 后端在线：自定义模型配置同步注册到 SQLite（真实落盘） */
  if (m.custom && window.API && API.online){
    const isApi = $("#cmApiRow").style.display !== "none";
    API.registerModel({
      name: m.name,
      mode: isApi ? "api" : "file",
      endpoint: isApi ? $("#cmApi").value.trim() : $("#cmPath").value.trim(),
      runtime: $("#cmRuntime").value,
      fmt: $("#cmFmt").value,
      ctx: $("#mCtx").value,
      temperature: +($("#mTemp") ? $("#mTemp").value : 0.7),
    }).then(() => toast("info", "模型配置已落盘", "backend SQLite · data/research.db（本机）"))
      .catch(() => {});
  }
  const steps = ["本地加载中 1/3：读取权重分片", "2/3：初始化推理引擎", "3/3：预热与自检"];
  let p = 0;
  modelTimer = setInterval(() => {
    p += 12 + Math.random() * 18;
    if (p >= 100){
      clearInterval(modelTimer); p = 100;
      setTimeout(() => {
        $("#modelLoadBox").style.display = "none";
        $("#loadModel").disabled = false;
        App.modelReady = true;
        if (m.custom){
          App.modelList.push(m);
          App.modelSel = App.modelList.length - 1;
          $$(".mt-tab").forEach(x => x.classList.toggle("on", x.dataset.v === "preset"));
          $("#panePreset").style.display = "block";
          $("#paneCustom").style.display = "none";
          App.modelView = "preset";
        }
        updateSmartBadge();
        renderModelPage();
        audit("模型适配", "加载本地模型 · " + m.name + (m.custom ? "（自建）" : ""), "已就绪（本机）");
        pushNotice("系统", "本地模型已就绪", m.name + (m.custom ? " · 自建模型已接入" : " · 智能搜索已开启") + "（全程未连接公网）",
          { label:"去首页体验智能搜索", fn:() => Page.go("home") });
        toast("success", "模型已就绪（本机）", m.name + (m.custom ? " 已接入并加入模型列表" : " 加载完成") + " · 首页「智能搜索」已解锁，全程未连接公网");
      }, 350);
    }
    $("#modelProg").style.width = p + "%";
    $("#modelStep").textContent = steps[Math.min(2, Math.floor(p / 34))];
  }, 520);
};
$("#cancelModel").onclick = () => {
  clearInterval(modelTimer);
  $("#modelLoadBox").style.display = "none";
  $("#loadModel").disabled = false;
  toast("info", "已取消加载", "模型未变更，可调整后重试");
};

/* 智能搜索可用性联动（首页 + 顶栏角标、模型就绪通知） */
function updateSmartBadge(){
  ["smartBadge", "topSmartBadge"].forEach(id => {
    const b = $("#" + id);
    if (b) b.style.display = App.modelReady ? "none" : "";
  });
}

/* 适配任务 */
function renderAdapt(){
  $("#adaptBody").innerHTML = `
    <tr><td style="font-weight:600">当前版本</td>
    <td><span class="tag tag-blue">${App.adaptVersion}</span></td>
    <td style="color:var(--muted);font-size:11px">${App.adaptVersion === "v0.1" ? "基线版本" : "基于材料类资料 12 份"}</td></tr>
    <tr><td style="font-weight:600">适配范围</td>
    <td>公开/内部级资料 ${FILES.filter(f => f.level !== "机密").length} 份</td>
    <td style="color:var(--muted);font-size:11px">机密级一律不进入</td></tr>
    <tr><td style="font-weight:600">回滚能力</td><td>支持</td>
    <td style="color:var(--muted);font-size:11px">版本可切换，资料不出内网</td></tr>`;
}
let adaptTimer = null;
$("#startAdapt").onclick = () => {
  if (!App.modelReady){ toast("warn", "请先加载模型", "模型就绪后才能发起本地适配任务"); return; }
  $("#adaptProg").style.display = "block";
  const steps = ["适配中 1/3：构建偏好语料", "2/3：本地微调（内网）", "3/3：评测与生成新版本"];
  let p = 0;
  adaptTimer = setInterval(() => {
    p += 13 + Math.random() * 15;
    if (p >= 100){
      clearInterval(adaptTimer);
      $("#adaptProg").style.display = "none";
      App.adaptVersion = "v0.2";
      renderAdapt();
      audit("模型适配", "偏好适配 v0.2 · 范围 " + FILES.filter(f => f.level !== "机密").length + " 份", "完成（可回滚）");
      toast("success", "适配任务完成（v0.2）", "已生成新版本，可随时回滚 · 全程未出内网");
    }
    $("#adaptBar").style.width = p + "%";
    $("#adaptStep").textContent = steps[Math.min(2, Math.floor(p / 34))];
  }, 500);
};
$("#rollbackAdapt").onclick = () => {
  App.adaptVersion = "v0.1";
  renderAdapt();
  audit("模型适配", "回滚到基线 v0.1", "完成");
  toast("success", "已回滚到 v0.1", "模型回到基线版本（写入审计）");
};

/* ============ 启动 ============ */
renderFiles(); updateFileCounts(); renderFilters(); renderKB();
renderLit(); renderOutline(); simValidate();
renderModelPage();
drawHist(10000); renderSimReport(10000); renderSimCode(10000);
(function bootBell(){
  const n = App.notices.filter(x => x.unread).length;
  const b = $("#bellBadge");
  b.textContent = n; b.classList.toggle("hidden", n === 0);
})();
$("#scopeCnt").textContent = FILES.length;
setSearchMode("simple");   // 智能搜索暂不可用（本地模型未配置），默认简单搜索
