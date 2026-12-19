/* ============================================================
   页面逻辑 · 首页 / 我的项目 / 知识库
   ============================================================ */
"use strict";

/* ============ 首页 ============ */
const homeInput = $("#homeInput"), homeSubmit = $("#homeSubmit");
homeInput.addEventListener("input", () => {
  homeSubmit.disabled = !homeInput.value.trim();
  if (homeInput.value.length >= 500)
    toast("warn", "输入已达上限", "超长需求已截断为 500 字，建议拆分提交");
});
homeInput.addEventListener("keydown", e => { if (e.key === "Enter"){ e.preventDefault(); submitHome(); } });
homeSubmit.addEventListener("click", submitHome);

function submitHome(){
  const q = homeInput.value.trim();
  if (!q){
    toast("warn", "请先描述研究问题", "输入你想研究的问题后再提交", { label:"聚焦输入框", fn:() => homeInput.focus() });
    return;
  }
  appendHomeAnswer(q);
  homeInput.value = "";
  homeSubmit.disabled = true;
  audit("检索", (App.searchMode === "smart" ? "智能搜索(未配置) · " : "简单搜索 · ") + q,
    App.searchMode === "smart" ? "未回退云端" : "完成（本地）");
}

/* 对话式回答：用户气泡 + 助手卡片（简单搜索 / 智能搜索未配置两种应答） */
window.homeAsk = function(q){
  App.searchMode = "simple"; setSearchMode("simple");
  appendHomeAnswer(q);
};
function appendHomeAnswer(q){
  const box = $("#homeAnswer");
  const u = document.createElement("div");
  u.className = "ha-user"; u.textContent = q;
  box.appendChild(u);

  const a = document.createElement("div");
  a.className = "ha-assistant";
  const AVA = `<div class="ha-ava"><svg viewBox="0 0 24 24"><path d="M12 2c1 5.4 4.6 9 10 10-5.4 1-9 4.6-10 10-1-5.4-4.6-9-10-10 5.4-1 9-4.6 10-10z"/></svg></div>`;

  if (App.searchMode === "smart" && !App.modelReady){
    a.innerHTML = `<div class="ha-ava-row">${AVA}<div class="ha-body">
      我现在<b>没法用智能搜索回答你</b>——本地模型还没配置好。你的问题不会被发送到云端，我也不会悄悄切换到云端模型。<br>
      可以先去「模型配置」页加载一个本地模型，或者用「简单搜索」：我按关键词帮你查当前项目的文件名和解析好的正文。
      <div class="ha-actions">
        <button class="btn btn-primary btn-sm" onclick="Page.go('model')">去配置本地模型</button>
        <button class="btn btn-ghost btn-sm" onclick="homeAsk(${JSON.stringify(q).replace(/"/g, "&quot;")})">改用简单搜索再查一次</button>
      </div></div></div>`;
  } else if (App.searchMode === "smart"){
    // 模型已就绪：本地模型结合检索结果生成回答，逐条带引用角标
    const hits = runSimpleSearch(q);
    const f0 = hits.fileHits[0];
    const p1 = REFS[1], p2 = REFS[3];
    a.innerHTML = `<div class="ha-ava-row">${AVA}<div class="ha-body">
      我用本地模型（${App.modelList[App.modelSel].name} · 本机推理）结合检索结果回答你的问题：
      <div style="margin:8px 0;padding:10px 14px;background:#F5F9FF;border-radius:10px;line-height:1.9">
        ${f0 ? `根据《${esc(f0.name)}》等已导入资料，${esc((f0.parsed || "").replace(/^正文摘要：/, "").slice(0, 60))}…<span class="ref-mark" onclick="openRefCard(1)">1</span>
        ` : ""}
        ${p1 ? `相关研究还显示，${esc(p1.snippet)}<span class="ref-mark" onclick="openRefCard(1)">2</span>
        ${esc(p2.snippet)}<span class="ref-mark" onclick="openRefCard(3)">3</span>` : ""}
      </div>
      本次回答引用了 ${2 + (f0 ? 1 : 0)} 处本地来源，点击角标可回到原文；共命中 ${hits.kb} 篇相关文献。
      <div class="ha-actions">
        <button class="btn btn-primary btn-sm" onclick="gotoKb(${JSON.stringify(q).replace(/"/g, "&quot;")})">在知识库查看相关文献</button>
        <button class="btn btn-ghost btn-sm" onclick="homeInput.focus()">继续追问</button>
      </div></div></div>`;
  } else {
    const hits = runSimpleSearch(q);
    const kbItems = hits.kbHits.slice(0, 3).map(r => `
      <div class="ha-item" onclick="openDoc('kb',${KB.indexOf(r)})"><span style="color:var(--primary);font-weight:700;font-family:var(--font-num)">文</span>
        <div><div class="hi-title">${esc(r.title)}</div>
        <div class="hi-meta">${esc(r.author)} · ${esc(r.source)} · ${r.date} · 被引 ${r.cited} · 点击打开全文</div></div></div>`).join("");
    const fileItems = hits.fileHits.slice(0, 2).map(f => `
      <div class="ha-item" onclick="openDoc('file',${FILES.indexOf(f)})"><img src="${ICONS[f.type]}">
        <div><div class="hi-title">${esc(f.name)}</div>
        <div class="hi-meta">正文命中：${esc((f.parsed || "").slice(0, 46))}… · 点击打开全文</div></div></div>`).join("");
    const none = !hits.kb && !hits.files;
    a.innerHTML = `<div class="ha-ava-row">${AVA}<div class="ha-body">
      我在你已导入的资料里检索了一遍（简单搜索，按关键词查<b>文件名和已解析正文</b>）：
      ${none ? "这次没找到匹配的内容。换个说法试试，或者放宽用词，也可以先去「我的项目」上传相关资料，我解析入库后就能查到。"
      : `找到 <b>${hits.kb} 篇文献</b>、<b>${hits.files} 份本地文件</b>${hits.kb || hits.files ? "，最相关的是：" : ""}`}
      ${kbItems || ""}${fileItems || ""}
      ${none ? "" : `<div class="ha-actions">
        <button class="btn btn-primary btn-sm" onclick="gotoKb(${JSON.stringify(q).replace(/"/g, "&quot;")})">在知识库查看完整结果</button>
        <button class="btn btn-ghost btn-sm" onclick="homeInput.focus()">继续追问</button>
      </div>`}
    </div></div>`;
  }
  box.appendChild(a);
  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; a.scrollIntoView({ behavior:"smooth", block:"nearest" }); });
}
window.gotoKb = function(q){
  App.kbQuery = q;
  Page.go("knowledge");
  renderKB();
};

// 简单 / 智能搜索互斥切换
$$(".mode-btn").forEach(b => {
  b.onclick = () => {
    setSearchMode(b.dataset.mode);
    if (b.dataset.mode === "smart")
      App.modelReady
        ? toast("success", "已切换：智能搜索（已就绪）", "本地模型回答并逐条标注参考来源，可点角标回原文")
        : toast("warn", "已切换：智能搜索（暂不可用）", "本地模型未配置，提交时会提示错误；不会自动切换到云端");
    else
      toast("info", "已切换：简单搜索", "按关键词查当前项目的文件名和已解析正文，结果在「知识库」里看");
  };
});

// 麦克风（本地转写，不出设备）
$("#micBtn").onclick = () => {
  toast("info", "本地语音转写已启用", "语音不出设备，转写文本可编辑后提交");
  setTimeout(() => {
    homeInput.value = "帮我找出已导入资料里关于大学生 AI 使用习惯的研究";
    homeInput.dispatchEvent(new Event("input"));
    toast("success", "转写完成", "研究问题已填入输入框，可编辑后再提交");
  }, 900);
};

// 回形针：附加本地资料
$("#attachBtn").onclick = () => {
  const rows = FILES.slice(0, 6).map(f => `
    <div class="fcheck"><input type="checkbox" value="${esc(f.name)}"><img src="${ICONS[f.type]}" style="width:22px;height:22px;border-radius:6px">${esc(f.name)}</div>`).join("");
  openModal(modalShell("📎 附加本地资料到本次会话",
    `<div class="chart-tip" style="margin-bottom:10px">附加仅改变本次会话上下文，不改变资料密级与入库状态；会话结束即清空。</div>${rows}`,
    `<button class="btn btn-ghost" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" id="attachGo">确认附加</button>`));
  $("#attachGo").onclick = () => {
    $$("#modalBox .fcheck input").forEach(i => {
      if (i.checked && !App.attached.includes(i.value)) App.attached.push(i.value);
    });
    closeModal(); renderAttached();
    toast("success", `已附加 ${App.attached.length} 份资料`, "本次会话上下文中可见，可随时移除");
  };
};
function renderAttached(){
  const box = $("#attachedList");
  box.innerHTML = App.attached.map((n, i) =>
    `<span class="attached-chip">📎 ${esc(n)}<span class="x" data-i="${i}">✕</span></span>`).join("");
  $$("#attachedList .x").forEach(x => x.onclick = () => {
    App.attached.splice(+x.dataset.i, 1); renderAttached();
  });
}

/* ============ 我的项目 ============ */
let fileCat = "all", fileSort = { key: "time", asc: false }, checkedFiles = new Set();

function renderFiles(){
  const tb = $("#fileTableBody");
  let list = FILES.filter(f => fileCat === "all" || f.cat === fileCat);
  list.sort((a, b) => {
    let r = a[fileSort.key] > b[fileSort.key] ? 1 : -1;
    return fileSort.asc ? r : -r;
  });
  tb.innerHTML = list.map(f => {
    const idx = FILES.indexOf(f);
    const lvTag = f.level === "机密" ? "tag-red" : f.level === "内部" ? "tag-warn" : "tag-blue";
    const st = f.status === "done" ? `<span class="status-dot st-done"><i></i>已入库</span>`
      : f.status === "fail" ? `<span class="status-dot st-fail"><i></i>入库失败</span>`
      : `<span class="status-dot st-run"><i></i>${f.stage || "校验中"}</span>`;
    return `<tr data-i="${idx}">
      <td><input type="checkbox" class="fchk" data-i="${idx}" ${checkedFiles.has(idx) ? "checked" : ""} style="accent-color:var(--primary)"></td>
      <td><div class="file-name-cell" onclick="openDoc('file',${idx})">
        <img src="${ICONS[f.type]}"><div><div class="fn">${esc(f.name)}</div>
        <div style="font-size:11px;color:var(--muted)">${f.size}</div></div></div></td>
      <td><span class="tag tag-blue" style="font-family:var(--font-num)">${f.type}</span></td>
      <td><span class="tag ${lvTag}">${f.level}</span></td>
      <td>${st}</td>
      <td style="font-family:var(--font-num)">${f.time}</td>
      <td><div class="row-actions">
        <span class="link-act" onclick="requestOutflow('外发：${esc(f.name)}','（该资料的摘要与关键段落）')">申请外发</span>
        <span class="icon-btn" title="更多：重命名 / 移动 / 删除 / 变更密级 / 查看审计" onclick="fileMenu(${idx})">⸺⸺⸺</span>
      </div></td></tr>`;
  }).join("");
  $$("#fileTableBody .fchk").forEach(c => c.onchange = () => {
    c.checked ? checkedFiles.add(+c.dataset.i) : checkedFiles.delete(+c.dataset.i);
    renderBatch();
  });
  renderBatch();
}
function renderBatch(){
  const bar = $("#batchBar");
  const n = checkedFiles.size;
  if (!n){ bar.innerHTML = ""; $("#checkAll").checked = false; return; }
  bar.innerHTML = `<b style="color:var(--primary)">${n}</b> 项已选中：
    <span class="link-act" onclick="batchOutflow()">批量申请外发</span>
    <span class="link-act" style="color:var(--red)" onclick="batchDelete()">删除</span>`;
  $("#checkAll").checked = n === FILES.length;
}
$("#checkAll").onchange = e => {
  checkedFiles = e.target.checked ? new Set(FILES.map((_, i) => i)) : new Set();
  renderFiles();
};
$$("#fileTabs .tab").forEach(t => t.onclick = () => {
  $$("#fileTabs .tab").forEach(x => x.classList.remove("on"));
  t.classList.add("on"); fileCat = t.dataset.cat; renderFiles();
});
$$("#page-projects th.sortable").forEach(th => th.onclick = () => {
  const k = th.dataset.sort;
  fileSort = { key: k, asc: fileSort.key === k ? !fileSort.asc : true };
  renderFiles();
});

function fileMenu(i){
  const f = FILES[i];
  openModal(modalShell("⋯ · " + esc(f.name),
    `<div style="display:flex;flex-direction:column;gap:8px">
      <button class="btn btn-ghost" style="justify-content:flex-start" onclick="renameFile(${i})">重命名</button>
      <button class="btn btn-ghost" style="justify-content:flex-start" onclick="changeLevel(${i})">变更密级（当前：${f.level}）</button>
      <button class="btn btn-ghost" style="justify-content:flex-start" onclick="openAudit()">查看审计</button>
      <button class="btn btn-danger" style="justify-content:flex-start" onclick="deleteFile(${i})">删除</button>
    </div>`, ""));
}
function renameFile(i){
  closeModal();
  openModal(modalShell("重命名", `
    <input class="text-input" id="rnInput" value="${esc(FILES[i].name)}">`,
    `<button class="btn btn-ghost" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" id="rnGo">确认</button>`));
  $("#rnGo").onclick = () => {
    const v = $("#rnInput").value.trim();
    if (v){ FILES[i].name = v; renderFiles(); toast("success", "已重命名", v); audit("密级变更", v, "重命名"); }
    closeModal();
  };
}
function changeLevel(i){
  closeModal();
  openModal(modalShell("变更密级 · " + esc(FILES[i].name),
    `<div class="radio-line">${["公开","内部","机密"].map(l =>
      `<span class="radio-pill ${FILES[i].level === l ? "on" : ""}" data-l="${l}">${l}</span>`).join("")}</div>
     <div class="alert alert-warn" style="margin-top:14px">密级变更将写入审计；机密级不会参与模型适配，也不允许外发。</div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" id="clGo">确认变更</button>`));
  $$("#modalBox .radio-pill").forEach(p => p.onclick = () => {
    $$("#modalBox .radio-pill").forEach(x => x.classList.remove("on")); p.classList.add("on");
  });
  $("#clGo").onclick = () => {
    FILES[i].level = $("#modalBox .radio-pill.on").dataset.l;
    audit("密级变更", FILES[i].name, `→${FILES[i].level}`);
    closeModal(); renderFiles();
    toast("success", "密级已变更", `${FILES[i].name} → ${FILES[i].level}（已写审计）`);
  };
}
function deleteFile(i){
  closeModal();
  const f = FILES[i];
  const nRef = 2 + (i % 4); // 示例：被引用数
  openModal(modalShell("删除资料", `
    <div class="alert alert-warn">该资料被 ${nRef} 处生成内容引用，删除后引用将失效。</div>
    <div style="font-size:12.5px;color:var(--muted);margin-top:6px">请选择删除方式：</div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">取消</button>
     <button class="btn btn-ghost" style="color:var(--red);border-color:#F0C2C5" onclick="doDelete(${i},false)">仅删除文件</button>
     <button class="btn btn-danger" onclick="doDelete(${i},true)">连同索引删除</button>`));
}
function doDelete(i, withIndex){
  closeModal();
  audit("密级变更", FILES[i].name, withIndex ? "删除·连同索引" : "删除·仅文件");
  FILES.splice(i, 1); checkedFiles.clear();
  renderFiles(); updateFileCounts();
  toast("success", "已删除" + (withIndex ? "（连同索引）" : "（仅文件）"), "已写入审计记录");
}
function batchOutflow(){
  const names = [...checkedFiles].map(i => FILES[i].name);
  requestOutflow("批量外发 " + names.length + " 份", names.slice(0, 4).map(n => "· " + n).join("<br>") + (names.length > 4 ? "<br>…" : ""));
}
function batchDelete(){ if (checkedFiles.size) deleteFile([...checkedFiles][0]); }
function updateFileCounts(){
  const cnt = c => FILES.filter(f => f.cat === c).length;
  $("#cnt-all").textContent = FILES.length;
  $("#cnt-paper").textContent = cnt("paper");
  $("#cnt-report").textContent = cnt("report");
  $("#cnt-data").textContent = cnt("data");
  $("#cnt-image").textContent = cnt("image");
}

/* ---- 上传流程：确认（项目/密级/适配）→ 入库状态机 ---- */
/* ---- 上传流程：真实文件选择（点击选择 / 拖拽文件 / 拖拽文件夹递归读取） ---- */
App.projects = ["新材料储能研究", "柔性电子器件", "量子计算基础"];
const uploadZone = $("#uploadZone");
uploadZone.addEventListener("dragover", e => { e.preventDefault(); uploadZone.classList.add("drag"); });
uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("drag"));
uploadZone.addEventListener("drop", e => {
  e.preventDefault(); uploadZone.classList.remove("drag");
  collectDrop(e.dataTransfer).then(files => {
    if (!files.length){ toast("warn", "未识别到可上传文件", "请选择文件或直接拖入文件/文件夹"); return; }
    uploadConfirm(files);
  });
});
/* 点击 = 打开系统文件选择器（不选文件不产生任何上传） */
const filePicker = document.createElement("input");
filePicker.type = "file"; filePicker.multiple = true;
filePicker.onchange = () => {
  const fs = [...filePicker.files];
  if (fs.length) uploadConfirm(fs);
  filePicker.value = "";
};
uploadZone.addEventListener("click", () => filePicker.click());

/* 拖拽文件夹：webkitGetAsEntry 递归读取全部内容 */
function walkEntry(entry, out){
  return new Promise(res => {
    if (!entry) return res();
    if (entry.isFile) entry.file(f => { out.push(f); res(); }, () => res());
    else if (entry.isDirectory){
      const reader = entry.createReader();
      const readBatch = () => reader.readEntries(async ents => {
        if (!ents.length) return res();
        await Promise.all(ents.map(e2 => walkEntry(e2, out)));
        readBatch();          // readEntries 每次最多返回 100 项，循环读全
      }, () => res());
      readBatch();
    } else res();
  });
}
async function collectDrop(dt){
  const out = [];
  const entries = dt.items ? [...dt.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean) : [];
  if (entries.length) await Promise.all(entries.map(en => walkEntry(en, out)));
  if (!out.length && dt.files) out.push(...dt.files);
  return out;
}

/* 文本类文件真实读取正文（二进制格式走本地解析占位） */
function readTextFile(f){
  return new Promise(res => {
    const ext = (f.name.split(".").pop() || "").toLowerCase();
    if (["txt", "md", "csv", "json", "html", "htm", "log"].includes(ext)){
      const rd = new FileReader();
      rd.onload = () => res(String(rd.result || ""));
      rd.onerror = () => res(null);
      rd.readAsText(f.slice(0, 200000));   // 最多读取 200KB 正文
    } else res(null);
  });
}
const fmtSize = b => b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";

function uploadConfirm(files){
  const shown = files.slice(0, 6).map(f => `${esc(f.name)}（${fmtSize(f.size)}）`).join("、");
  const listHtml = files.length > 6 ? shown + ` 等 ${files.length} 个文件` : shown;
  openModal(modalShell("📤 上传范围确认",
    `<div class="chart-tip" style="margin-bottom:12px">上传是私有资料进入模型可见范围的唯一入口，请确认以下三项。全部处理在本机完成，不发起任何公网请求。</div>
     <div class="form-row"><label class="form-label">归属项目</label>
       <select class="select" id="upProject">${App.projects.map(p => `<option>${esc(p)}</option>`).join("")}
         <option value="__new">＋ 新建项目…</option></select>
       <input class="text-input" id="upNewProj" placeholder="输入新的项目名称" style="display:none;margin-top:8px">
     </div>
     <div class="form-row"><label class="form-label">密级</label>
       <div class="radio-line" id="upLevel">
         <span class="radio-pill on" data-l="公开">公开</span>
         <span class="radio-pill" data-l="内部">内部</span>
         <span class="radio-pill" data-l="机密">机密</span>
       </div></div>
     <div class="form-row"><label class="form-label">是否允许用于本地模型适配</label>
       <div class="fcheck" style="background:#F7FAFF;border-radius:11px">
         <input type="checkbox" id="upAdapt" style="width:16px;height:16px;accent-color:var(--primary)">
         <span style="font-size:12.5px">允许（默认关闭 · 仅本地内网适配，可回滚，资料不出内网）</span>
       </div>
       <div class="alert alert-warn" style="margin-top:8px;padding:8px 12px;font-size:11px">机密级资料一律不进入模型适配。</div>
     </div>
     <div class="chart-tip">待上传：${listHtml}</div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" id="upGo">开始上传（${files.length} 个文件）</button>`));
  $("#upProject").onchange = e => {
    $("#upNewProj").style.display = e.target.value === "__new" ? "block" : "none";
    if (e.target.value !== "__new") $("#upNewProj").value = "";
  };
  $$("#upLevel .radio-pill").forEach(p => p.onclick = () => {
    $$("#upLevel .radio-pill").forEach(x => x.classList.remove("on")); p.classList.add("on");
    if (p.dataset.l === "机密") $("#upAdapt").checked = false;
  });
  $("#upGo").onclick = async () => {
    let proj = $("#upProject").value;
    if (proj === "__new"){
      const name = $("#upNewProj").value.trim();
      if (!name){ toast("warn", "请输入项目名称", "新建项目需要填写名称后才能继续"); return; }
      if (!App.projects.includes(name)) App.projects.push(name);
      proj = name;
    }
    const level = $("#upLevel .radio-pill.on").dataset.l;
    const adapt = $("#upAdapt").checked && level !== "机密";
    closeModal();
    /* 后端在线：文件真实落盘 + 服务端解析正文；离线：回退本地 FileReader */
    let texts;
    if (window.API && API.online){
      try{
        texts = await API.upload(files, level, proj);
        toast("success", "已由本地服务解析并落盘", "data/uploads · SQLite 留痕 · 未联网");
      }catch(e){
        texts = await Promise.all(files.map(readTextFile));
      }
    } else {
      texts = await Promise.all(files.map(readTextFile));
    }
    toast("info", `开始读取 ${files.length} 个文件的正文（本机）`, "归属项目：" + proj);
    ingestFiles(files, texts, level, adapt);
  };
}

/* 入库状态机：待校验 → 解析中 → 切分与向量化 → 已入库（可取消） */
const INGEST_STAGES = ["待校验", "解析中", "切分与向量化", "已入库"];
let ingestTimers = [];
function ingestFiles(files, texts, level, adapt){
  files.forEach((f, k) => {
    const ext = (f.name.split(".").pop() || "").toUpperCase();
    const type = ["PDF","DOCX","XLSX","PPTX"].includes(ext) ? ext : ext === "DOC" ? "DOCX" : ext === "XLS" ? "XLSX" : "PDF";
    const cat = type === "PDF" ? "paper" : type === "DOCX" ? "report" : type === "XLSX" ? "data" : "image";
    FILES.unshift({
      name:f.name, type, cat, time:"2026.12.19", level, status:"run", stage:"待校验",
      size:fmtSize(f.size),
      parsed: texts[k] ? `正文摘要：${texts[k].replace(/\s+/g, " ").slice(0, 120)}…（本地已读取 ${texts[k].length} 字符正文，可直接被检索）`
        : undefined,   // 二进制格式走通用解析模板
    });
  });
  FILES.forEach(f => { if (!f.parsed) f.parsed = PARSED[f.name] || `（正文已解析入库）${f.name.replace(/\.\w+$/, "")}的实验方法、数据表与结论段落。`; });
  /* 新文件经 unshift 后位于数组头部 0..n-1，索引即为其位置 */
  const newIdx = files.map((_, k) => k);
  renderFiles(); updateFileCounts();
  toast("info", "开始入库", "逐文件显示状态，可取消；全部在本机完成");

  newIdx.forEach((fi, k) => {
    let stage = 0;
    const step = () => {
      if (FILES[fi].status !== "run") return;
      stage++;
      if (stage < INGEST_STAGES.length - 1){
        FILES[fi].stage = INGEST_STAGES[stage];
        renderFiles();
        if (stage === 1) toast("info", esc(FILES[fi].name), `解析中 ${stage}/3：内容提取（不联网）`);
        ingestTimers[fi] = setTimeout(step, 1100 + k * 300);
      } else {
        FILES[fi].status = "done"; FILES[fi].stage = "已入库";
        renderFiles();
        toast("success", "已入库（可检索 / 可引用）", `${esc(FILES[fi].name)} · 已完成本地索引，可在智能搜索中被引用`);
        audit("上传", FILES[fi].name, "已入库");
        pushNotice("入库", "资料已入库", FILES[fi].name + " · 可检索 / 可引用",
          { label:"去我的项目查看", fn:() => Page.go("projects") });
        if (adapt) toast("warn", "该资料将参与本地模型适配", "仅内网适配 · 任务独立展示 · 可回滚");
      }
    };
    ingestTimers[fi] = setTimeout(step, 800 + k * 400);
  });
}

/* ============ 知识库 ============ */
let kbChecked = new Set(), kbActiveCats = null, kbYear = null;

/* 简单搜索打分：关键词匹配文件名/题名与已解析正文（2字滑窗累计命中） */
function scoreText(text, query){
  const t = text.toLowerCase();
  const q = query.toLowerCase().replace(/[\s，。、？?！!'"“”‘’（）()：:；;·,]/g, "");
  if (!q) return 0;
  if (t.includes(q)) return 999;
  const grams = new Set();
  for (let i = 0; i < q.length - 1; i++) grams.add(q.slice(i, i + 2));
  let s = 0;
  for (const g of grams) if (t.includes(g)) s++;
  return s;
}
function runSimpleSearch(q){
  const kbHits = KB.filter(r => scoreText(`${r.title}${r.author}${r.source}${r.db}`, q) >= 3);
  const fileHits = FILES.filter(f => scoreText(`${f.name} ${f.parsed || ""}`, q) >= 3);
  return { kb: kbHits.length, files: fileHits.length, kbHits, fileHits };
}

function renderFilters(){
  $("#filterChecks").innerHTML = KB_FILTERS.map(f => `
    <label class="fcheck ${kbChecked.has(f) ? "on" : ""}"><input type="checkbox" value="${f}" ${kbChecked.has(f) ? "checked" : ""}>${f}</label>`).join("");
  $$("#filterChecks input").forEach(i => i.onchange = () => {
    i.checked ? kbChecked.add(i.value) : kbChecked.delete(i.value);
    i.closest(".fcheck").classList.toggle("on", i.checked);
    kbActiveCats = null; kbYear = null;
    renderKB();
    App.kbFilterChanged = true;
    $("#filterChangedTip").style.display = "block"; // 联动文献检索页提示
  });
  $("#clearFilters").onclick = () => { kbChecked.clear(); kbActiveCats = null; kbYear = null; renderFilters(); renderKB(); };
  $("#kbRelax").onclick = () => { kbChecked.clear(); kbActiveCats = null; kbYear = null; renderFilters(); renderKB(); };
}

function kbList(){
  let list = KB.filter(r => !kbChecked.size || kbChecked.has(r.cat));
  if (kbActiveCats) list = list.filter(r => kbActiveCats.includes(r.cat));
  if (kbYear) list = list.filter(r => parseInt(r.date) === kbYear);
  if (App.kbQuery) list = list.filter(r => scoreText(`${r.title}${r.author}${r.source}${r.db}`, App.kbQuery) >= 3);
  return list;
}

function renderKB(){
  const list = kbList();
  $("#kbCount").textContent = `共 ${list.length} 篇`;
  $("#kbEmpty").style.display = list.length ? "none" : "block";
  /* 检索词chip：来自首页/顶栏的简单搜索 */
  const chip = $("#kbQueryChip");
  if (App.kbQuery){
    chip.style.display = "inline-flex";
    chip.innerHTML = `🔍 “${esc(App.kbQuery)}”<span class="q-x">✕</span>`;
    chip.querySelector(".q-x").onclick = () => { App.kbQuery = null; renderKB(); };
  } else {
    chip.style.display = "none";
  }
  /* 本地文件命中提示（文件名 + 已解析正文） */
  const fh = $("#kbFileHit");
  if (App.kbQuery){
    const fileHits = FILES.filter(f => scoreText(`${f.name} ${f.parsed || ""}`, App.kbQuery) >= 3);
    fh.style.display = "block";
    fh.innerHTML = `简单搜索 · 已解析正文命中本地文件 <b>${fileHits.length}</b> 份` +
      (fileHits.length ? "：" + fileHits.slice(0, 3).map(f => esc(f.name)).join("、") + (fileHits.length > 3 ? " 等" : "") : "（可在「我的项目」查看全部资料）");
  } else fh.style.display = "none";
  $("#kbTableBody").innerHTML = list.map((r, i) => {
    const global = KB.indexOf(r);
    return `<tr>
      <td><div class="res-title" onclick="openDoc('kb',${global})">${esc(r.title)}</div></td>
      <td>${esc(r.author)}</td><td>${esc(r.source)}</td>
      <td style="font-family:var(--font-num)">${r.date}</td>
      <td><span class="tag tag-blue">${r.db}</span></td>
      <td style="font-family:var(--font-num)">${r.cited}</td>
      <td><div class="row-actions">
        <span class="icon-btn" title="下载（进入外发审批链）" onclick="requestOutflow('下载：${esc(r.title)}','（题录与摘要）')">⭳</span>
        <span class="icon-btn" title="加入引用" onclick="addCite(${global})">“”</span>
        <span class="icon-btn" title="加入本项目" onclick="toast('success','已加入本项目','${esc(r.title)}')">＋</span>
        <span class="icon-btn" title="查看溯源" onclick="openRefCard(${global % REFS.length})">⌖</span>
      </div></td></tr>`;
  }).join("");
  drawTrend(list); drawDonut(list);
}

function addCite(i){
  audit("检索", "加入引用 · " + KB[i].title, "完成");
  toast("success", "已加入引用", KB[i].title + " · 可在论文写作中插入");
}

/* ---- 研究趋势折线图（点击年份联动） ---- */
function drawTrend(list){
  const years = [2022, 2023, 2024, 2025, 2026];
  const base = { 2022: 3, 2023: 4, 2024: 5, 2025: 8, 2026: 12 };
  const k = Math.max(list.length, 1) / KB.length;
  const vals = years.map(y => Math.max(1, Math.round(base[y] * (0.6 + k * 0.9))));
  const W = 520, H = 200, L = 46, T = 18, B = 34;
  const max = Math.max(...vals) * 1.15;
  const px = y => L + (y - 2022) * (W - L - 30) / 4;
  const py = v => H - B - v / max * (H - T - B);
  const pts = years.map((y, i) => `${px(y)},${py(vals[i])}`).join(" ");
  let svg = `<polyline points="${pts}" fill="none" stroke="#2E6BE6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  years.forEach((y, i) => {
    const act = kbYear === y;
    svg += `<circle cx="${px(y)}" cy="${py(vals[i])}" r="${act ? 8 : 6}" fill="${act ? "#2E6BE6" : "#fff"}" stroke="#2E6BE6" stroke-width="2.5" style="cursor:pointer" onclick="clickYear(${y})"/>`;
    svg += `<text x="${px(y)}" y="${H - 12}" text-anchor="middle" font-size="12" fill="${act ? "#2E6BE6" : "#75839F"}" font-family="Cambria" font-weight="${act ? 700 : 400}">${y}</text>`;
    svg += `<text x="${px(y)}" y="${py(vals[i]) - 14}" text-anchor="middle" font-size="12" fill="#16264D" font-family="Cambria" font-weight="700">${vals[i]}</text>`;
  });
  for (let g = 0; g <= 4; g++){
    const v = Math.round(max / 4 * g);
    const y = py(v);
    svg = `<line x1="${L}" y1="${y}" x2="${W - 18}" y2="${y}" stroke="#EDF1F8" stroke-width="1"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#9AA7C0" font-family="Cambria">${v}</text>` + svg;
  }
  $("#trendChart").innerHTML = svg;
}
function clickYear(y){ kbYear = kbYear === y ? null : y; renderKB(); }

/* ---- 来源分布环形图（点击来源联动） ---- */
const DONUT_COLORS = { "学术期刊":"#2E6BE6", "博士":"#7A4DE0", "特色期刊":"#38B6A4", "国内会议":"#E6A23C", "国际会议":"#E85C58", "报纸":"#9AA7C0", "硕士":"#6C9BD2", "图书":"#C792E7", "成果":"#5BB894", "行业标准":"#D9941E", "国家标准":"#4A5B7C" };
function drawDonut(list){
  const cats = [...new Set(list.map(r => r.cat))];
  const total = list.length || 1;
  const cx = 110, cy = 100, R = 74, r = 46;
  let a0 = -Math.PI / 2, svg = "";
  cats.forEach(c => {
    const n = list.filter(x => x.cat === c).length;
    const a1 = a0 + n / total * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = [cx + R * Math.cos(a0), cy + R * Math.sin(a0), cx + R * Math.cos(a1), cy + R * Math.sin(a1),
               cx + r * Math.cos(a1), cy + r * Math.sin(a1), cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
    const act = kbActiveCats && kbActiveCats.includes(c);
    svg += `<path d="M${p[0]},${p[1]} A${R},${R} 0 ${large} 1 ${p[2]},${p[3]} L${p[4]},${p[5]} A${r},${r} 0 ${large} 0 ${p[6]},${p[7]} Z"
      fill="${DONUT_COLORS[c] || "#9AA7C0"}" opacity="${act ? 1 : (kbActiveCats ? 0.25 : 0.9)}"
      style="cursor:pointer" onclick="clickCat('${c}')"><title>${c} · ${n} 篇</title></path>`;
    a0 = a1;
  });
  svg += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="20" font-weight="700" fill="#16264D" font-family="Cambria">${list.length}</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="10.5" fill="#75839F">本地结果</text>`;
  $("#donutChart").innerHTML = svg;
  $("#donutLegend").innerHTML = cats.map(c =>
    `<span class="li" onclick="clickCat('${c}')"><i style="background:${DONUT_COLORS[c] || "#9AA7C0"}"></i>${c} ${list.filter(x => x.cat === c).length}</span>`).join("");
}
function clickCat(c){
  kbActiveCats = kbActiveCats && kbActiveCats.includes(c) ? null : [c];
  renderKB();
}

/* 「联网补充文献」拦截演示 */
$("#onlineTry").onclick = () => intercept("知识库 · 联网补充文献");
