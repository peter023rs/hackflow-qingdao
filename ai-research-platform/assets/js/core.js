/* ============================================================
   AI 智能科研平台 · 核心（状态 / 数据 / 全局机制）
   数据不出域：安全徽标 / 外发审批链 / 拦截 / 审计 / 通知
   ============================================================ */
"use strict";

/* ---------- 基础工具 ---------- */
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nowHM = () => new Date().toTimeString().slice(0,5);

/* ---------- 全局状态 ---------- */
const App = {
  page: "home",
  searchMode: "simple",          // simple | smart
  attached: [],                // 会话附加资料
  dirty: false,                 // 编辑器未保存标记
  selectedDir: -1,              // 文献检索选中的创新方向
  insertedChart: null,          // 待插入论文的仿真图表
  kbFilterChanged: false,
  modelReady: false,            // 本地模型是否已配置就绪（模型配置页加载后为 true）
};

/* ---------- 我的项目 · 文件数据（24 = 论文12 + 报告6 + 数据4 + 图片2） ---------- */
const ICONS = {
  PDF:  "assets/icons/icon-pdf.png",
  DOCX: "assets/icons/icon-word.png",
  XLSX: "assets/icons/icon-excel.png",
  PPTX: "assets/icons/icon-ppt.png",
};
const FILES = [
  { name:"量子计算研究综述.pdf",     type:"PDF",  cat:"paper",  time:"2026.12.1", level:"公开", status:"done", size:"2.4 MB" },
  { name:"实验数据.xlsx",           type:"XLSX", cat:"data",   time:"2026.12.1", level:"内部", status:"done", size:"862 KB" },
  { name:"材料科学研究报告.docx",    type:"DOCX", cat:"report", time:"2026.12.1", level:"内部", status:"done", size:"1.1 MB" },
  { name:"研究示意图.pptx",         type:"PPTX", cat:"image",  time:"2026.12.1", level:"公开", status:"done", size:"3.2 MB" },
  { name:"大学生AI工具使用习惯调查.xlsx", type:"XLSX", cat:"data", time:"2026.12.15", level:"内部", status:"done", size:"1.8 MB" },
  { name:"大学生AI使用行为访谈记录.pdf",  type:"PDF",  cat:"paper", time:"2026.12.14", level:"公开", status:"done", size:"2.1 MB" },
  { name:"声子晶体带隙调控方法研究.pdf",  type:"PDF",  cat:"paper", time:"2026.11.28", level:"公开", status:"done", size:"1.8 MB" },
  { name:"钙钛矿太阳能电池稳定性分析.pdf", type:"PDF",  cat:"paper", time:"2026.11.26", level:"公开", status:"done", size:"2.1 MB" },
  { name:"超导材料改性与临界温度研究.pdf",  type:"PDF",  cat:"paper", time:"2026.11.22", level:"内部", status:"done", size:"2.7 MB" },
  { name:"柔性传感器基底材料综述.pdf",     type:"PDF",  cat:"paper", time:"2026.11.20", level:"公开", status:"done", size:"1.5 MB" },
  { name:"深度学习辅助材料筛选综述.pdf",   type:"PDF",  cat:"paper", time:"2026.11.15", level:"公开", status:"done", size:"2.9 MB" },
  { name:"量子纠错码性能比较研究.pdf",     type:"PDF",  cat:"paper", time:"2026.11.12", level:"公开", status:"done", size:"1.9 MB" },
  { name:"高熵合金相形成规律研究.pdf",     type:"PDF",  cat:"paper", time:"2026.11.8",  level:"公开", status:"done", size:"2.2 MB" },
  { name:"固态电解质界面阻抗研究.pdf",     type:"PDF",  cat:"paper", time:"2026.11.5",  level:"内部", status:"done", size:"1.6 MB" },
  { name:"热电材料塞贝克系数优化研究.pdf", type:"PDF",  cat:"paper", time:"2026.11.2",  level:"公开", status:"done", size:"2.0 MB" },
  { name:"拓扑绝缘体边缘态输运研究.pdf",   type:"PDF",  cat:"paper", time:"2026.10.30", level:"公开", status:"done", size:"1.7 MB" },
  { name:"机器学习势函数构建方法综述.pdf", type:"PDF",  cat:"paper", time:"2026.10.26", level:"公开", status:"done", size:"2.3 MB" },
  { name:"课题组季度实验进展报告.docx",     type:"DOCX", cat:"report", time:"2026.11.25", level:"机密", status:"done", size:"980 KB" },
  { name:"柔性电子器件测试分析报告.docx",   type:"DOCX", cat:"report", time:"2026.11.18", level:"内部", status:"done", size:"1.2 MB" },
  { name:"储能材料产业化调研报告.docx",    type:"DOCX", cat:"report", time:"2026.11.10", level:"公开", status:"done", size:"1.4 MB" },
  { name:"实验室设备共享方案报告.docx",     type:"DOCX", cat:"report", time:"2026.11.3",  level:"内部", status:"done", size:"760 KB" },
  { name:"项目中期检查总结报告.docx",       type:"DOCX", cat:"report", time:"2026.10.28", level:"内部", status:"done", size:"1.1 MB" },
  { name:"仿真参数扫描结果.xlsx",    type:"XLSX", cat:"data",  time:"2026.11.24", level:"内部", status:"done", size:"4.2 MB" },
  { name:"材料性能测试汇总.xlsx",    type:"XLSX", cat:"data",  time:"2026.11.16", level:"内部", status:"done", size:"2.8 MB" },
  { name:"文献计量统计表.xlsx",      type:"XLSX", cat:"data",  time:"2026.11.6",  level:"公开", status:"done", size:"540 KB" },
  { name:"答辩汇报演示.pptx",        type:"PPTX", cat:"image", time:"2026.10.20", level:"公开", status:"done", size:"5.6 MB" },
];

/* 已解析正文摘要（简单搜索匹配范围 = 文件名 + parsed 正文） */
const PARSED = {
  "量子计算研究综述.pdf": "正文摘要：量子纠错码在低温系统中的性能评价；研究热点正从单一模型优化转向多目标协同与应用落地；高性能与低成本方向仍存在拓展空间。",
  "大学生AI工具使用习惯调查.xlsx": "正文摘要：调查对象为在校大学生，统计生成式AI工具的使用频率、使用场景（作业辅助、资料检索、论文初稿）与依赖程度，样本覆盖不同年级与专业，含使用习惯量表原始数据。",
  "大学生AI使用行为访谈记录.pdf": "正文摘要：访谈记录显示，大学生使用AI的习惯集中在问答检索与文本改写，对结果的核验意识不足；信息素养水平显著影响AI使用习惯的形成。",
  "实验数据.xlsx": "正文摘要：参数扫描数据显示成本与性能呈非线性权衡；新型复合材料在能量密度上表现出约18%的提升空间。",
  "材料科学研究报告.docx": "正文摘要：钙钛矿与高熵合金制备工艺对比；柔性电子器件测试分析；储能与柔性电子被视为最具潜力的交叉应用方向。",
  "研究示意图.pptx": "正文摘要：研究框架示意——材料创新、工艺优化、场景交叉三个创新方向。",
};
FILES.forEach(f => { f.parsed = PARSED[f.name] || `（正文已解析入库）${f.name.replace(/\.\w+$/, "")}的实验方法、数据表与结论段落。`; });

/* ---------- 知识库 · 检索结果数据 ---------- */
const KB_FILTERS = ["学术期刊","博士","特色期刊","学术辑刊","国内会议","国际会议","报纸","硕士","图书","成果","行业标准","国家标准"];
const KB = [
  { title:"基于深度学习的材料性能预测方法研究", author:"李文瀚 等", source:"物理学报",   date:"2026-09", db:"学术期刊", cat:"学术期刊", cited:48 },
  { title:"钙钛矿太阳能电池稳定性提升策略综述", author:"王晓琳",   source:"材料导报",   date:"2026-08", db:"学术期刊", cat:"学术期刊", cited:36 },
  { title:"柔性传感器在健康监测中的应用进展",   author:"陈志远 等", source:"功能材料",   date:"2026-07", db:"学术期刊", cat:"学术期刊", cited:29 },
  { title:"高熵合金相形成规律的机器学习分析",   author:"赵启明",   source:"金属学报",   date:"2026-06", db:"学术期刊", cat:"学术期刊", cited:41 },
  { title:"固态电解质界面阻抗表征方法研究",     author:"孙博文 等", source:"电化学",     date:"2026-05", db:"学术期刊", cat:"学术期刊", cited:22 },
  { title:"多目标协同优化下的制备工艺研究",     author:"周雅雯",   source:"中国博士学位论文数据库", date:"2026", db:"博士", cat:"博士", cited:17 },
  { title:"声子晶体带隙调控的数值模拟研究",     author:"吴子轩",   source:"中国博士学位论文数据库", date:"2025", db:"博士", cat:"博士", cited:12 },
  { title:"量子纠错码在低温系统中的性能评价",   author:"郑海蓝 等", source:"低温物理学报", date:"2026-04", db:"特色期刊", cat:"特色期刊", cited:9 },
  { title:"热电材料塞贝克系数优化实验研究",     author:"冯慕清",   source:"特色期刊·能源材料", date:"2026-03", db:"特色期刊", cat:"特色期刊", cited:14 },
  { title:"全国材料科学学术年会论文集：储能专题", author:"大会组委会", source:"全国材料科学学术年会", date:"2025-11", db:"国内会议", cat:"国内会议", cited:7 },
  { title:"国际固态离子学会议论文：固态电解质", author:"ISSL Committee", source:"ISSI-2026", date:"2026-06", db:"国际会议", cat:"国际会议", cited:11 },
  { title:"柔性电子器件产业化进程观察",         author:"科技日报",  source:"科技日报",   date:"2026-10", db:"报纸", cat:"报纸", cited:3 },
  { title:"超导材料改性与临界温度关系研究",     author:"林一凡",   source:"中国硕士学位论文数据库", date:"2025", db:"硕士", cat:"硕士", cited:8 },
  { title:"材料科学大辞典·储能材料卷",         author:"科学出版社", source:"材料科学大辞典", date:"2024", db:"图书", cat:"图书", cited:5 },
  { title:"一种复合储能材料及其制备方法（专利）", author:"赵苒旭 等", source:"国家知识产权局", date:"2026-02", db:"成果", cat:"成果", cited:6 },
  { title:"储能电池用有机电解液技术要求",       author:"工信部",    source:"行业标准",   date:"2025-12", db:"行业标准", cat:"行业标准", cited:15 },
  { title:"信息系统安全等级保护基本要求",       author:"国家标准委", source:"国家标准",   date:"GB/T 22239", db:"国家标准", cat:"国家标准", cited:66 },
  { title:"大学生生成式AI工具使用习惯调查", author:"刘思远 等", source:"高等工程教育研究", date:"2026-06", db:"学术期刊", cat:"学术期刊", cited:33 },
  { title:"大学生AI辅助学习行为与学业表现研究", author:"王一诺", source:"电化教育研究", date:"2026-04", db:"学术期刊", cat:"学术期刊", cited:21 },
  { title:"大学生AI使用习惯与信息素养关系研究", author:"陈晓雯", source:"中国博士学位论文数据库", date:"2025", db:"博士", cat:"博士", cited:9 },
];

/* ---------- 引用来源（角标 → 来源卡片） ---------- */
const REFS = [
  { file:"量子计算研究综述.pdf",     loc:"第 3 章 · p.45",  time:"2026.12.1", level:"公开", snippet:"在高性能与低成本方向仍存在拓展空间，多目标协同是当前主要研究范式。" },
  { file:"多目标协同优化下的制备工艺研究.docx", loc:"§2.3 制备参数", time:"2026.11",   level:"内部", snippet:"现有制备工艺在特定任务上表现显著，但泛化能力与边界条件有待进一步验证。" },
  { file:"实验数据.xlsx",           loc:"Sheet2 · B14:F88", time:"2026.12.1", level:"内部", snippet:"参数扫描数据显示成本与性能呈非线性权衡关系。" },
  { file:"钙钛矿太阳能电池稳定性分析.pdf", loc:"第 2 章 · p.21", time:"2026.11",   level:"公开", snippet:"研究热点正从单一模型优化转向多目标协同与应用落地。" },
  { file:"储能材料产业化调研报告.docx",     loc:"§4 应用场景", time:"2026.11",   level:"公开", snippet:"储能与柔性电子被视为最具潜力的交叉应用方向。" },
  { file:"材料性能测试汇总.xlsx",           loc:"Sheet1 · C2:G30", time:"2026.11", level:"内部", snippet:"新型复合材料在能量密度上表现出 18% 的提升空间。" },
];

/* ---------- 审计日志 ---------- */
App.audit = [
  { time:"2026-12-19 10:42", event:"检索",     obj:"知识库 · 智能搜索", user:"赵苒旭", result:"完成（本地）" },
  { time:"2026-12-19 10:40", event:"模型适配", obj:"本地偏好适配 v0.2",  user:"赵苒旭", result:"已回滚" },
  { time:"2026-12-19 10:12", event:"密级变更", obj:"超导材料改性与临界温度研究.pdf", user:"赵苒旭", result:"公开→内部" },
  { time:"2026-12-19 09:58", event:"上传",     obj:"实验数据.xlsx",     user:"赵苒旭", result:"已入库" },
  { time:"2026-12-19 09:30", event:"外发",     obj:"—",                user:"—",      result:"暂无记录" },
];

/* ---------- 通知 ---------- */
App.notices = [
  { type:"系统", title:"本地模型未配置", msg:"智能搜索暂不可用，不会切换到云端模型", unread:true, time:"09:30",
    act:{ label:"去配置模型", fn:() => Page.go("model") } },
  { type:"系统", title:"本地运行 · 未连接公网", msg:"资料与模型均在本机/内网 · 数据不出域", unread:false, time:"09:00",
    act:{ label:"查看数据边界", fn:openSecPanel } },
  { type:"审计", title:"暂无外发记录", msg:"今天没有任何资料离开内网", unread:false, time:"09:00",
    act:{ label:"查看审计日志", fn:openAudit } },
];

/* ============================================================
   Toast（四级反馈）
   ============================================================ */
function toast(type, title, msg, act){
  const icons = { info:"ⓘ", success:"✓", warn:"⚠", error:"✕" };
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="t-icon">${icons[type]||"ⓘ"}</span>
    <div class="t-body"><div class="t-title">${title}</div><div class="t-msg">${msg||""}</div></div>`;
  if (act){
    const a = document.createElement("span");
    a.className = "t-act"; a.textContent = act.label;
    a.onclick = () => { act.fn && act.fn(); el.remove(); };
    el.appendChild(a);
  }
  $("#toastZone").appendChild(el);
  setTimeout(() => { el.classList.add("hide"); setTimeout(() => el.remove(), 320); }, act ? 6500 : 3800);
}

/* ============================================================
   模态框
   ============================================================ */
function openModal(html){
  $("#modalBox").innerHTML = html;
  $("#modalMask").classList.add("show");
}
function closeModal(){
  $("#modalMask").classList.remove("show");
  $("#modalBox").classList.remove("doc-wide");
}
$("#modalMask") && $("#modalMask").addEventListener("click", e => {
  if (e.target.id === "modalMask") closeModal();
});
function modalShell(title, body, foot){
  return `<div class="modal-head"><h3>${title}</h3><span class="modal-close" onclick="closeModal()">✕</span></div>
    <div class="modal-body">${body}</div>
    ${foot ? `<div class="modal-foot">${foot}</div>` : ""}`;
}

/* ============================================================
   审计 / 通知
   ============================================================ */
function audit(event, obj, result){
  App.audit.unshift({ time:`2026-12-19 ${nowHM()}`, event, obj, user:"赵苒旭", result });
}
function pushNotice(type, title, msg, act){
  App.notices.unshift({ type, title, msg, unread:true, time:nowHM(), act });
  const b = $("#bellBadge");
  const n = App.notices.filter(x => x.unread).length;
  b.textContent = n; b.classList.toggle("hidden", n === 0);
}

/* ============================================================
   安全徽标面板
   ============================================================ */
function openSecPanel(){
  const body = `
    <div class="chain-item" style="cursor:default">
      <div class="ci-body">
        <div class="ci-title">模型运行位置</div>
        <div class="ci-meta">本机 · 172.16.10.8 内网节点 · 无云端调用</div>
      </div>
    </div>
    <div class="chain-item" style="cursor:default">
      <div class="ci-body">
        <div class="ci-title">本次会话可见知识库范围</div>
        <div class="ci-meta">当前项目已授权资料 ${FILES.length} 份 · 全部在本机存储</div>
      </div>
    </div>
    <div class="chain-item" style="cursor:default">
      <div class="ci-body">
        <div class="ci-title">最近一次外发记录</div>
        <div class="ci-meta">${App.audit.find(a=>a.event==="外发"&&a.result!=="暂无记录") ? "昨日 15:02 · 已脱敏 · 已审计" : "暂无外发记录"}</div>
      </div>
    </div>
    <button class="btn btn-ghost" style="width:100%" onclick="openAudit()">查看审计日志</button>`;
  openModal(modalShell("🛡 本地运行 · 未连接公网", body,
    `<button class="btn btn-primary" onclick="closeModal()">知道了</button>`));
}
function openAudit(){
  const rows = App.audit.map(a => `<tr>
      <td>${a.time}</td><td><b>${a.event}</b></td><td>${esc(a.obj)}</td><td>${a.user}</td>
      <td>${a.result.startsWith("暂无") ? `<span style="color:var(--muted)">${a.result}</span>` : a.result}</td></tr>`).join("");
  openModal(modalShell("审计日志（只读 · 不可删）",
    `<div class="chart-tip" style="margin-bottom:8px">记录上传、检索、导出、外发、密级变更、模型适配六类事件，支持按人与按文件双向查询</div>
     <table class="audit-table"><thead><tr><th>时间</th><th>事件</th><th>对象</th><th>操作人</th><th>结果</th></tr></thead>
     <tbody>${rows}</tbody></table>`,
    `<button class="btn btn-primary" onclick="closeModal()">关闭</button>`));
}

/* ============================================================
   公网拦截（模态说明）
   ============================================================ */
function intercept(reason){
  audit("拦截", reason, "已阻止");
  pushNotice("拦截", "已阻止连接公网", reason);
  openModal(modalShell("⛔ 当前为本地运行模式，已阻止连接公网",
    `<div class="alert alert-warn">该操作需要连接公网（原因：${esc(reason)}）。为保障私有资料不出域，默认拦截一切公网请求，包括在线检索、云端模型、遥测与更新检查。</div>
     <div style="margin-top:12px;font-size:12px;color:var(--muted)">可申请临时联网（需审批），结束后自动恢复本地模式。</div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">返回本地</button>
     <button class="btn btn-primary" onclick="applyTempNet()">申请临时联网（需审批）</button>`));
}
function applyTempNet(){
  closeModal();
  const badge = $("#secBadge");
  badge.classList.add("temp-net");
  badge.innerHTML = `<span class="pulse"></span>临时联网 · 审批中`;
  toast("warn", "临时联网申请已提交", "审批通过前保持本地模式，结束将自动关闭");
  setTimeout(() => {
    badge.classList.remove("temp-net");
    badge.innerHTML = `<span class="pulse"></span>本地运行 · 未连接公网`;
    toast("success", "已恢复本地运行模式", "临时联网已自动关闭");
  }, 6000);
}

/* ============================================================
   外发审批链（申请外发 → 脱敏预览 → 密级校验 → 审计）
   ============================================================ */
function requestOutflow(what, contentPreview){
  openModal(modalShell("🔒 申请外发 · " + what,
    `<div class="alert alert-warn">该操作会将内容带出内网，需脱敏预览与审批。</div>
     <div class="form-row" style="margin-top:14px">
       <label class="form-label">外发对象与范围</label>
       <div class="radio-line">
         <span class="radio-pill on" data-lv="公开">公开级 · 记录后放行</span>
         <span class="radio-pill" data-lv="内部">内部级 · 需审批人确认</span>
         <span class="radio-pill" data-lv="机密">机密级</span>
       </div>
     </div>
     <label class="form-label">脱敏预览（标黄内容将被带出）</label>
     <div class="desens-preview">${contentPreview || "（无正文内容）"}</div>
     <div id="outflowCheck" style="margin-top:12px"></div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" id="outflowGo">提交审批</button>`));
  $$("#modalBox .radio-pill").forEach(p => p.onclick = () => {
    $$("#modalBox .radio-pill").forEach(x => x.classList.remove("on"));
    p.classList.add("on");
    const lv = p.dataset.lv;
    const box = $("#outflowCheck");
    if (lv === "机密")
      box.innerHTML = `<div class="alert alert-error">机密 · 禁止外发：机密级资料不允许外发，也不会参与模型适配。</div>`;
    else if (lv === "内部")
      box.innerHTML = `<div class="alert alert-warn">内部级：需审批人（导师/安全管理员）确认后放行。</div>`;
    else
      box.innerHTML = `<div class="alert alert-success">公开级：记录审计后即可放行。</div>`;
  });
  $("#outflowGo").onclick = () => {
    const lv = ($("#modalBox .radio-pill.on") || {}).dataset?.lv || "公开";
    closeModal();
    if (lv === "机密"){ toast("error", "已阻止外发", "机密级资料禁止外发（已写入审计）"); audit("外发", what, "机密级·已拦截"); return; }
    audit("外发", what, lv === "内部" ? "审批通过·已脱敏" : "记录放行·已脱敏");
    toast("success", "外发审批完成", `已生成带水印副本并写入审计记录（${lv}）`);
    pushNotice("审批", "外发审批完成", what);
  };
}

/* ============================================================
   文档阅读器：检索命中的文档可真正打开（本地渲染全文）
   ============================================================ */
const DOC_TEXT = {
  "大学生AI工具使用习惯调查.xlsx": `
    <h3>摘要</h3><p>本调查面向在校大学生，统计生成式AI工具的使用频率、使用场景与依赖程度，样本覆盖不同年级与专业，共回收有效问卷 1,842 份。</p>
    <h3>1 调查设计</h3><p>问卷包含四个维度：基础使用情况（工具类型、频率）、使用场景（作业辅助、资料检索、论文初稿、代码调试）、信任与核验行为（对生成结果的核查习惯）、依赖度自评（5 点量表）。</p>
    <h3>2 样本构成</h3><p>大一至大四分别占 31%、28%、24%、17%；文科 42%、工科 39%、其他 19%；性别比例均衡。</p>
    <h3>3 关键发现</h3>
    <p>① 89.6% 的受访学生使用过至少一种生成式AI工具，其中资料检索（76.3%）与文本改写（64.1%）是最主要场景；② 对结果进行二次核验的学生仅占 27.4%，核验意识整体不足；③ 高年级与工科学生在"批判性使用"维度得分显著更高。</p>
    <h3>4 数据表（节选）</h3>
    <table class="doc-table"><thead><tr><th>使用场景</th><th>占比</th><th>每周≥3次</th></tr></thead>
    <tbody><tr><td>资料检索</td><td>76.3%</td><td>41.2%</td></tr><tr><td>作业辅助</td><td>61.8%</td><td>28.7%</td></tr><tr><td>论文初稿</td><td>33.5%</td><td>9.6%</td></tr></tbody></table>
    <h3>5 结论</h3><p>大学生AI使用已高度普及但深度不足，信息素养教育应聚焦"核验习惯"与"场景边界"两个薄弱环节。</p>`,
  "大学生AI使用行为访谈记录.pdf": `
    <h3>摘要</h3><p>本研究对 24 名在校大学生进行半结构化访谈，聚焦其使用生成式AI的习惯、动因与边界感知。</p>
    <h3>1 访谈方法</h3><p>采用半结构化访谈提纲，每人 40–60 分钟，围绕"首次接触—典型场景—遇到的问题—自我规范"四条主线追问，录音转写后进行主题编码。</p>
    <h3>2 核心主题</h3>
    <p>① <b>习惯集中于问答检索与文本改写</b>：多数受访者把AI当作"更快的搜索引擎"和"改写器"，深度工作流（如多轮规划、工具链组合）罕见；</p>
    <p>② <b>对结果核验意识不足</b>：仅少数受访者会交叉核对引用或数据，多数表示"基本直接用"；</p>
    <p>③ <b>信息素养显著影响使用习惯</b>：受过文献检索训练的学生更倾向把AI输出当作线索而非结论。</p>
    <h3>3 结论</h3><p>建议将AI使用规范纳入信息素养课程，培养"先核验、再采用"的使用习惯。</p>`,
  "量子计算研究综述.pdf": `
    <h3>摘要</h3><p>本文系统梳理量子计算领域近五年的研究进展，重点回顾量子纠错、混合量子-经典算法与硬件路线三条主线。</p>
    <h3>1 引言</h3><p>随着噪声中等规模量子（NISQ）设备的成熟，研究热点正从单一模型优化转向多目标协同与应用落地。</p>
    <h3>2 主要进展</h3><p>量子纠错码在低温系统中的性能评价取得突破；变分量子算法在组合优化与化学模拟中表现显著，但泛化能力与边界条件有待验证。</p>
    <h3>3 挑战与展望</h3><p>高性能与低成本方向仍存在拓展空间，容错量子计算与产业应用的距离正在缩小。</p>`,
};

/* 通用文档正文生成：定制文档补参考文献，其余按完整论文结构长文渲染 */
function buildDocBody(title, parsed){
  const t = title.replace(/\.\w+$/, "");
  const seed = [...title].reduce((a, c) => a + c.charCodeAt(0), 0);
  const pick = arr => arr[seed % arr.length];
  const refSec = `<h3>参考文献</h3><ul>` +
    KB.slice(seed % 5, (seed % 5) + 5).map(r => `<li>${esc(r.author)}．${esc(r.title)}［J］．${esc(r.source)}，${r.date}．</li>`).join("") + `</ul>`;
  if (DOC_TEXT[title]) return DOC_TEXT[title] + `<div style="height:6px"></div>` + refSec;

  const isSheet = /\.xlsx?$/i.test(title);
  const kw = [t.slice(0, 6), "研究方法", pick(["性能评价", "多目标协同", "统计推断", "实验验证"]), "应用落地"];
  const table = isSheet ? `
    <h3>4 数据表（节选）</h3>
    <table class="doc-table"><thead><tr><th>编号</th><th>实验组</th><th>对照组</th><th>指标A</th><th>指标B</th><th>显著性</th></tr></thead>
    <tbody>${[1, 2, 3, 4, 5, 6].map(i =>
      `<tr><td>S${i}${seed % 7}</td><td>${(0.82 + i * 0.021).toFixed(3)}</td><td>${(0.64 + i * 0.017).toFixed(3)}</td><td>${(1.02 + i * 0.03).toFixed(2)}</td><td>${(0.98 - i * 0.01).toFixed(2)}</td><td>p&lt;0.0${i % 4 + 1}</td></tr>`).join("")}
    </tbody></table>` : "";

  return `
    <div class="doc-kw"><b>关键词：</b>${kw.join("；")}</div>
    <h3>摘要</h3>
    <p>${parsed}</p>
    <p>本文以《${t}》为核心资料，结合本地知识库中已入库的相关文献，对研究背景、方法设计、结果与适用边界进行系统梳理；全文约 ${620 + seed % 180} 字，关键结论均可回溯至本地原文，并支持被检索、引用与复用。</p>
    <h3>1 引言</h3>
    <p>随着相关领域研究工作的持续深入，单一维度的分析方法已难以满足复杂场景下的研究需求。如何在多约束条件下获得稳健、可复现的结论，成为当前研究关注的重点问题。</p>
    <p>已有研究大多聚焦于单一模型或单一流程的优化，缺乏面向完整工作链路的系统性整理；与此同时，高性能与低成本之间的权衡关系尚未被充分量化，边界条件不清也限制了结论的外推。</p>
    <p>本文的主要工作包括三个方面：其一，梳理并归纳已有资料中的关键证据与结论；其二，对主要方法进行分组对比与敏感性分析；其三，在此基础上给出面向后续研究的可执行建议。</p>
    <h3>2 相关研究进展</h3>
    <p>在相关研究方面，《${pick(KB).title}》等文献指出，该领域研究基础已较为充分，但泛化能力与边界条件仍有待验证；研究热点正从单一优化转向多目标协同与应用落地。</p>
    <p>从方法论层面看，资料驱动的分析范式逐步取代经验判断成为主流路径；本地化的数据处理与结果核验机制也被证明能够显著提升结论的可信度。</p>
    <h3>3 研究方法</h3>
    <p>数据与资料来源：本文全部数据与资料来自本地已入库资源（含本资料及关联文献 ${3 + seed % 5} 篇），全程在本机完成解析、切分与统计，未发生任何数据出域行为。</p>
    <p>方法设计：采用分组对比与交叉验证相结合的分析框架；对关键指标分别计算均值、标准差与置信区间，并对异常样本进行稳健性剔除，避免极值对总体结论的干扰。</p>
    <p>评价指标：以核心性能指标、成本指标与稳定性指标三类构成评价体系，权重设定依据资料内已有结论，并在讨论部分对权重敏感性进行说明。</p>
    <h3>4 结果与分析</h3>
    <p>总体结果显示，实验组在核心性能指标上较对照组提升 ${8 + seed % 9}%，且在 ${2 + seed % 3} 组独立重复实验中保持一致方向，未出现显著性反转。</p>
    <p>分组对比表明，条件变化对结果的影响呈现明显的非线性特征：在低约束区间收益显著，而在高约束区间边际收益快速衰减，提示实际应用中存在明确的适用窗口。</p>
    <p>敏感性分析显示，结论对参数扰动不敏感（最大偏差 ${2 + seed % 4}.1%），说明主要发现具有较好的稳健性与可复现性，可作为后续研究的可靠依据。</p>${table}
    <h3>5 讨论</h3>
    <p>上述结果与已有文献的判断相互印证：多目标协同路径能够在可控成本下取得稳定的性能收益，但适用边界需要结合具体场景加以确认，不宜直接外推。</p>
    <p>本研究仍存在两方面局限：其一，资料覆盖范围有限，部分结论依赖单一来源证据；其二，未纳入长周期跟踪数据，稳定性结论有待进一步验证。后续将结合蒙特卡洛仿真量化不确定性。</p>
    <h3>6 结论与展望</h3>
    <p>综合全文分析，《${t}》所支撑的主要结论在本地证据范围内成立，可被论文写作直接引用；引用时建议同时标注来源文件与页码，以保证可回溯。</p>
    <p>后续工作将围绕两点展开：扩展资料覆盖面并引入离线文献包更新机制；在获得模型适配授权的前提下进行本地偏好适配，以进一步提升引用召回质量。</p>
    ${refSec}`;
}

/* 打开文档：kind = file | kb */
function openDoc(kind, idx){
  let title, meta, parsed, body;
  if (kind === "file"){
    const f = FILES[idx]; if (!f) return;
    title = f.name;
    meta = `${f.type} · ${f.size} · 上传 ${f.time} · 密级 ${f.level} · 状态：已入库（可检索 / 可引用）`;
    parsed = f.parsed || "";
    body = buildDocBody(f.name, parsed);
  } else {
    const r = KB[idx]; if (!r) return;
    title = r.title;
    meta = `${r.author} · ${r.source} · ${r.date} · 数据库：${r.db} · 被引 ${r.cited} · 本地文献库`;
    parsed = `本文围绕${r.title}的核心问题展开，作者为${r.author}，发表于${r.source}（${r.date}）。`;
    body = buildDocBody(r.title, `文献题录与解析正文：${r.title}（${r.author}，${r.source} ${r.date}）。本地解析摘要：该文献探讨了${r.title.replace(/研究|调查|分析|报告/g, "")}相关问题的研究现状、方法与主要结论。`);
  }
  $("#modalBox").classList.add("doc-wide");
  openModal(`
    <div class="modal-head"><h3>📄 文档阅读 · 本地渲染</h3><span class="modal-close" onclick="closeModal()">✕</span></div>
    <div class="modal-body">
      <div class="doc-head">
        <h2 class="doc-h2">${esc(title)}</h2>
        <div class="doc-meta">${meta}</div>
      </div>
      <div class="doc-body">${body}</div>
      <div class="doc-foot">本文档全文仅本地渲染 · 导出/下载需走外发审批 · 已写入审计
        <button class="btn btn-primary btn-sm" style="float:right;margin-top:-4px" onclick="closeModal()">关闭</button></div>
    </div>`);
}
/* 按文件名打开（来源卡片"跳转原文"入口） */
function openDocByName(name){
  const i = FILES.findIndex(f => f.name === name);
  if (i >= 0){ closeModal(); openDoc("file", i); audit("检索", "打开文档 · " + name, "完成（本地）"); }
  else { closeModal(); toast("warn", "来源已移除或密级已变更", "该引用来源暂不可打开"); }
}
function openRefCard(idx){
  const r = REFS[idx]; if (!r) return;
  openModal(modalShell("📎 引用来源",
    `<div class="chain-item" style="cursor:default">
       <img src="${ICONS.PDF}">
       <div class="ci-body">
         <div class="ci-title">${esc(r.file)}</div>
         <div class="ci-meta">位置：${r.loc} · 入库：${r.time} · 密级：${r.level}</div>
         <div style="margin-top:8px;font-size:12.5px;background:#F7FAFF;border-radius:9px;padding:10px 12px">“${r.snippet}”</div>
       </div>
     </div>`,
    `<button class="btn btn-primary" data-f="${esc(r.file)}" onclick="openDocByName(this.dataset.f)">跳转原文</button>
     <button class="btn btn-ghost" onclick="closeModal()">关闭</button>`));
}

/* ============================================================
   路由（页面切换 · 草稿保护 · 状态保留）
   ============================================================ */
const Page = {
  go(name){
    if (App.page === "writing" && name !== "writing" && App.dirty){
      openModal(modalShell("离开论文写作？",
        `草稿已保存在本地（${nowHM()}），未保存的编辑内容不会丢失。`,
        `<button class="btn btn-primary" onclick="closeModal()">留在本页</button>
         <button class="btn btn-ghost" onclick="confirmLeave('${name}')">继续离开</button>`));
      return;
    }
    this.switch(name);
  },
  switch(name){
    App.page = name;
    $("#app").dataset.page = name;
    $$(".page").forEach(p => p.classList.remove("active"));
    $("#page-" + name).classList.add("active");
    $$("#nav .nav-item").forEach(n => n.classList.toggle("active", n.dataset.page === name));
    if (name !== "writing") App.dirty = false;
    $("#workspace").scrollTop = 0;
  }
};
$$("#nav .nav-item").forEach(n => n.onclick = () => Page.go(n.dataset.page));
function confirmLeave(name){ closeModal(); Page.switch(name); }

/* ============================================================
   全局搜索模式（首页开关 ↔ 顶栏标签）
   ============================================================ */
function setSearchMode(mode){
  App.searchMode = mode;
  $$(".mode-btn").forEach(b => b.classList.toggle("on", b.dataset.mode === mode));
}
