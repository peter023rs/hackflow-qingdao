/* 后端接入层：FastAPI 在线时走真实 API；离线（纯静态打开）自动回退本地演示逻辑 */
window.API = {
  online: false,
  initDone: null,

  async init(){
    try{
      const r = await fetch("/api/health", {cache: "no-store"});
      const j = await r.json();
      this.online = !!(j && j.ok);
    }catch(e){ this.online = false; }
    return this.online;
  },
  async upload(files, level, project){
    const fd = new FormData();
    files.forEach(f => fd.append("files", f));
    fd.append("level", level);
    fd.append("project", project || "未分组");
    fd.append("adapt", "false");
    const r = await fetch("/api/upload", {method: "POST", body: fd});
    const j = await r.json();
    // 服务端真实解析正文：直接作为 parsed 参与前端入库展示
    return (j.files || []).map(f => f.parsed || null);
  },
  async search(q){
    const r = await fetch("/api/search?q=" + encodeURIComponent(q));
    return await r.json();
  },
  async simulate(params){
    const r = await fetch("/api/simulate", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify(params)});
    return await r.json();
  },
  async registerModel(cfg){
    const r = await fetch("/api/models", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify(cfg)});
    const j = await r.json();
    if (j.id) await fetch(`/api/models/${j.id}/load`, {method: "POST"});
    return j;
  },
};
API.initDone = API.init();
