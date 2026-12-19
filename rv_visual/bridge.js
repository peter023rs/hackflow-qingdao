const $ = (id) => document.getElementById(id);
let current;
async function post(action, obj) {
  const r = await fetch("/mission/scientific-" + action, {
    method: "POST",
    headers: { "x-rv": "local", "Content-Type": "application/json" },
    body: JSON.stringify(obj),
  });
  if (!r.ok)
    throw Error(
      r.status === 403
        ? "会话无效或本模式不允许通关，请重新开始"
        : "请求无效或服务忙，请稍后重试",
    );
  return r.json();
}
function chart(points) {
  const c = document.querySelector("canvas").getContext("2d");
  c.clearRect(0, 0, 620, 315);
  const a = points.flatMap((p) => [p.measured, p.predicted]),
    lo = Math.min(...a) - 1,
    hi = Math.max(...a) + 1;
  const scale = (v) => (225 * (v - lo)) / (hi - lo);
  c.strokeStyle = "#102e41";
  c.strokeRect(70, 32, 225, 225);
  c.font = "14px sans-serif";
  c.fillStyle = "#102e41";
  c.fillText("预测 HV", 25, 20);
  c.fillText("实测 HV", 170, 301);
  c.fillText("y=x", 310, 38);
  c.fillText(lo, 60, 278);
  c.fillText(hi, 285, 278);
  c.fillText(hi, 32, 40);
  c.fillText(lo, 32, 257);
  c.beginPath();
  c.moveTo(70, 257);
  c.lineTo(295, 32);
  c.strokeStyle = "#cb672c";
  c.stroke();
  c.fillStyle = "#006b60";
  points.forEach(({ measured: x, predicted: y }, i) => {
    c.beginPath();
    c.arc(70 + scale(x), 257 - scale(y), 6, 0, 2 * Math.PI);
    c.fill();
    c.fillText(x + " → " + y + " HV", 370, 100 + 40 * i);
  });
}
async function run(replay) {
  $("start").disabled = $("replay").disabled = true;
  $("result").hidden = true;
  $("state").textContent = "本地验证中…";
  try {
    let r = await post("run", { case_id: "hardness-v1", replay });
    current = r.run_id;
    for (let i = 0; i < 240 && r.status === "running"; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      r = await post("status", { run_id: current });
    }
    const mode = {
      rules: "本地规则",
      mock: "模拟推理",
      replay: "预录回放（内置规则样例）",
      8080: "真实 E2 · Transformers",
      18088: "真实 E2 · llama.cpp",
    }[r.mode];
    $("state").textContent =
      mode +
      " / " +
      r.status +
      " / 排队 " +
      r.queue_ms +
      " ms · 推理 " +
      r.inference_ms +
      " ms";
    if (r.status !== "awaiting_confirmation") {
      $("state").textContent += " · 待复核、失败或超时，请重试";
      return;
    }
    const { metrics: m, claim_check: q, chart_spec: spec, fields } = r.result;
    $("fields").textContent =
      "排除 " +
      fields.filter((x) => x === "drop").length +
      " 列 · 实测与预测仅本地计算";
    $("metrics").textContent =
      "n = " +
      m.n +
      "　MAE " +
      m.mae +
      "　RMSE " +
      m.rmse.toFixed(4) +
      "　Bias " +
      m.bias.toFixed(4) +
      " HV　R² " +
      m.r2.toFixed(2);
    $("claim").textContent =
      "声称 " +
      q.claimed +
      "，复算 " +
      q.actual.toFixed(2) +
      "，" +
      (q.matches
        ? q.actual === q.claimed
          ? "完全一致"
          : "按声明精度一致"
        : "不一致") +
      " · " +
      q.unit;
    $("result").hidden = false;
    chart(spec.points);
    $("confirm").disabled = !["8080", "18088"].includes(r.mode);
    if ($("confirm").disabled)
      $("state").textContent += " · 仅供演示，不能解锁";
  } catch (e) {
    $("state").textContent = e.message;
  } finally {
    $("start").disabled = $("replay").disabled = false;
  }
}
$("start").onclick = () => run(false);
$("replay").onclick = () => run(true);
$("confirm").onclick = async () => {
  $("confirm").disabled = true;
  const key = current;
  try {
    const r = await post("confirm", {
      run_id: key,
      decision: "accept_correction",
    });
    if (current === key && r.completed && r.status === "completed")
      $("state").textContent = "真实 E2 已核验并确认修正 · Completed";
  } catch (e) {
    $("state").textContent = e.message;
  }
};
