const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { chromium } = require(
  require.resolve("playwright", {
    paths: [__dirname, path.resolve("game")],
  }),
);
const [url, bridge, dir, engine] = process.argv.slice(2);
const out = (name) => path.resolve(dir, name);
async function main() {
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
    args: [
      "--disable-background-networking",
      "--disable-sync",
      "--no-first-run",
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1020 },
      acceptDownloads: true,
    });
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 100));
    });
    await page.route("**/*", (route) =>
      /^(http:\/\/127\.0\.0\.1:|file:|blob:)/.test(route.request().url())
        ? route.continue()
        : route.abort(),
    );
    await page.goto(url);
    for (const ext of ["csv", "xlsx"]) {
      await page.setInputFiles("#file", out("hardness." + ext));
      await page.waitForSelector("#fields select");
      await page.selectOption("#unit", "HV");
      await page.fill("#question", "复算误差并验证 MAE 为 0.15 HV");
      await page.selectOption("#engine", "rules");
      await page.click("#run");
      await page.waitForSelector("#results");
      assert.match(
        await page.innerText("#claim"),
        /声称 0.15，复算 2.00，不一致/,
      );
    }
    await page.selectOption("#engine", engine === "mock" ? "rules" : engine);
    await page.click("#sample");
    await page.waitForFunction(() =>
      document.getElementById("info").textContent.includes("虚构材料"),
    );
    assert.equal(await page.locator("#fields select").count(), 4);
    const webStart = Date.now();
    const response = page.waitForResponse(
      (r) => r.url().endsWith("/api/analyze"),
      { timeout: 120000 },
    );
    await page.click("#run");
    const data = await (await response).json();
    const webMs = Date.now() - webStart;
    assert(data.result, data.error);
    assert.equal(data.result.engine, engine === "mock" ? "rules" : engine);
    assert.equal(data.result.metrics.mae, 2);
    assert(Math.abs(data.result.metrics.r2 - 0.93) < 1e-12);
    await page.waitForSelector("#results");
    assert.match(
      await page.innerText("#claim"),
      /声称 0.15，复算 2.00，不一致/,
    );
    assert.equal(await page.locator("#chart circle").count(), 3);
    await page.screenshot({ path: out("workbench.png"), fullPage: true });
    for (const k of ["residual", "histogram", "scatter"])
      await page.click("[data-kind=" + k + "]");
    await page.setViewportSize({ width: 390, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: out("mobile.png"), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1020 });
    await page.click("#preview");
    for (const ext of ["png", "svg", "html"]) {
      const download = page.waitForEvent("download");
      await page.click("[data-ext=" + ext + "]");
      await (await download).saveAs(out("analysis." + ext));
      await page.waitForTimeout(250);
    }
    await page.click("#close");
    await page.selectOption("#mode", "plan");
    await page.click("#plan");
    await page.waitForSelector("#approval");
    await page.screenshot({ path: out("approval.png"), fullPage: true });
    await page.click("#send");
    await page.waitForFunction(
      () =>
        document.getElementById("notice").textContent.includes("本地校验通过"),
      null,
      { timeout: 6000 },
    );
    await page.selectOption("#mode", "local");
    async function exported(stem, ext) {
      const download = page.waitForEvent("download");
      await page.click("[data-ext=" + ext + "]");
      await (await download).saveAs(out(stem + "." + ext));
      await page.waitForTimeout(300);
    }
    async function analyze(route) {
      const wait = page.waitForResponse((r) =>
        r.url().endsWith("/api/" + route),
      );
      const start = Date.now();
      await page.click("#run");
      const x = await (await wait).json();
      assert(x.result && !x.result.review, x.error || x.result?.reason);
      await page.waitForSelector("#results");
      return {
        ms: Date.now() - start,
        engine: x.result.engine,
        metrics: x.result.metrics,
        claim: x.result.claim,
      };
    }
    await page.setInputFiles("#file", out("precision.csv"));
    await page.waitForFunction(
      () => document.querySelectorAll("#fields select").length === 2,
    );
    assert.doesNotMatch(await page.innerText("#connection"), /已验证/);
    await page.selectOption("#unit", "HV");
    await page.fill("#question", "复算误差并验证 MAE 为 2.67 HV");
    const precision = await analyze("analyze");
    assert.equal(precision.engine, engine === "mock" ? "rules" : engine);
    assert.match(precision.claim, /按声明精度一致/);
    assert.equal(precision.metrics.mae, 8 / 3);
    await page.screenshot({ path: out("precision.png"), fullPage: true });
    await page.click("#preview");
    await exported("precision", "html");
    await page.click("#close");
    await page.click("#batch");
    await page.waitForFunction(
      () => document.getElementById("task").value === "compare",
    );
    const groups = await analyze("statistics");
    assert.equal(groups.metrics.n, 24);
    await page.selectOption("#mode", "data");
    for (const el of await page.locator("#items input").all()) await el.check();
    await page.click("#plan");
    await page.waitForSelector("#approval", { timeout: 5000 });
    assert.doesNotMatch(
      await page.innerText("#payload"),
      /FAB-|实测硬度|按批次|PRIVATE_F3/,
    );
    await page.screenshot({ path: out("group-approval.png"), fullPage: true });
    await page.click("#send");
    await page.waitForFunction(
      () => document.getElementById("why").textContent.includes("G1.mean"),
      null,
      { timeout: 6000 },
    );
    assert.match(await page.innerText("#why"), /108.*<.*124/);
    await page.screenshot({
      path: out("groups-workbench.png"),
      fullPage: true,
    });
    await page.click("#preview");
    for (const ext of ["html", "json", "svg", "png"])
      await exported("groups", ext);
    await page.click("#close");
    await page.selectOption("#mode", "local");
    await page.selectOption("#task", "describe");
    await page.fill("#question", "实测硬度的描述统计与频数分布");
    const desc = await analyze("statistics");
    assert.equal(desc.metrics.mean, 116);
    await page.screenshot({ path: out("distribution.png"), fullPage: true });
    await page.click("#preview");
    await exported("distribution", "html");
    await page.click("#close");
    fs.writeFileSync(
      out("additional.json"),
      JSON.stringify({ precision, groups, desc }, null, 2),
    );

    // Pixel equality on the chart and approval region for two distinct private labels.
    let firstPixels;
    for (const marker of ["PRIVATE_F3_7826", "PRIVATE_F3_1845"]) {
      await page.setInputFiles("#file", {
        name: "input.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          ["备注,实测,预测", marker + ",1,2", marker + ",2,3"].join("\n"),
        ),
      });
      await page.waitForFunction(() =>
        document.getElementById("info").textContent.includes("2 行"),
      );
      await page.fill("#question", "验证 MAE 为 1 HV");
      await page.selectOption("#unit", "HV");
      await analyze("analyze");
      await page.selectOption("#mode", "plan");
      await page.click("#plan");
      await page.waitForSelector("#approval", { timeout: 6000 });
      assert(!(await page.innerText("body")).includes(marker));
      const pixels = await page.locator("article").screenshot();
      if (firstPixels) assert(firstPixels.equals(pixels));
      else {
        firstPixels = pixels;
        fs.writeFileSync(out("privacy.png"), pixels);
      }
      await page.click("#cancel");
      await page.selectOption("#mode", "local");
      await page.click("#preview");
      assert(!(await page.innerText("#paper")).includes(marker));
      await page.click("#close");
    }
    await Promise.all([page.waitForEvent("load"), page.click("#clear")]);
    for (const ext of ["png", "svg", "html"]) {
      await page.goto(pathToFileURL(out("analysis." + ext)).href);
      if (ext === "png")
        assert.equal(
          await page.locator("img").evaluate((i) => i.naturalWidth),
          1520,
        );
      else
        assert.equal(
          await page.locator("circle").count(),
          ext === "html" ? 6 : 3,
        );
      if (ext === "html")
        assert.match(await page.innerText("body"), /配对误差分析/);
    }
    for (const name of [
      "precision.html",
      "groups.html",
      "groups.svg",
      "distribution.html",
      "groups.png",
    ]) {
      await page.goto(pathToFileURL(out(name)).href);
      if (name === "groups.png")
        assert.equal(
          await page.locator("img").evaluate((i) => i.naturalWidth),
          1520,
        );
      else if (name.startsWith("groups"))
        assert.equal(await page.locator("circle").count(), 2);
      else assert((await page.locator("svg").count()) > 0);
      if (name.endsWith("html"))
        assert.doesNotMatch(await page.innerText("body"), /FAB-|PRIVATE_F3/);
    }
    assert.equal(
      JSON.parse(fs.readFileSync(out("groups.json"))).task,
      "compare",
    );
    await page.goto(bridge);
    await page.click("#replay");
    await page.waitForSelector("#result");
    assert.equal(await page.isDisabled("#confirm"), true);
    assert.match(await page.innerText("#state"), /预录回放/);
    await page.screenshot({ path: out("replay.png"), fullPage: true });
    if (engine === "mock") {
      await page.click("#start");
      await page.waitForSelector("#result");
      assert.match(await page.innerText("#state"), /模拟推理/);
      await page.screenshot({ path: out("bridge.png"), fullPage: true });
    }
    const call = (op, obj) =>
      page.evaluate(
        async ([op, obj]) => {
          const r = await fetch("/mission/scientific-" + op, {
            method: "POST",
            headers: { "x-rv": "local", "Content-Type": "application/json" },
            body: JSON.stringify(obj),
          });
          return r.ok ? await r.json() : r.status;
        },
        [op, obj],
      );
    const req = { case_id: "hardness-v1", replay: false };
    const gameStart = Date.now();
    const first = await call("run", req);
    assert.equal(first.status, "running");
    const key = { run_id: first.run_id };
    let r = first;
    for (
      const until = Date.now() + 116000;
      Date.now() < until && r.status === "running";
    ) {
      await page.waitForTimeout(250);
      r = await call("status", key);
    }
    const gameMs = Date.now() - gameStart;
    assert.equal(r.status, "awaiting_confirmation", JSON.stringify(r));
    assert.equal(r.mode, engine);
    assert.equal(r.completed, false);
    assert.deepEqual(r.result.metrics, data.result.metrics);
    assert.equal(r.result.chart_spec.points.length, 3);
    const other = await browser.newPage();
    await other.goto(bridge);
    const denied = await other.evaluate(
      async (key) =>
        (
          await fetch("/mission/scientific-confirm", {
            method: "POST",
            headers: { "x-rv": "local", "content-type": "application/json" },
            body: JSON.stringify({ ...key, decision: "accept_correction" }),
          })
        ).status,
      key,
    );
    assert.equal(denied, 403);
    await other.close();
    const confirm = await call("confirm", {
      ...key,
      decision: "accept_correction",
    });
    if (["mock", "rules"].includes(engine)) assert.equal(confirm, 403);
    else assert.equal(confirm.completed, true);
    assert.equal(
      await call("confirm", { ...key, decision: "accept_correction" }),
      403,
    );
    if (engine === "18088") {
      await page.click("#start");
      await page.waitForFunction(
        () =>
          document
            .getElementById("state")
            .textContent.includes("awaiting_confirmation") &&
          !document.getElementById("confirm").disabled,
      );
      await page.screenshot({
        path: out("before-confirm.png"),
        fullPage: true,
      });
      await page.click("#confirm");
      await page.waitForFunction(() =>
        document.getElementById("state").textContent.includes("Completed"),
      );
      await page.screenshot({ path: out("completed.png"), fullPage: true });
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      out("http.json"),
      JSON.stringify(
        {
          req,
          first,
          webMs,
          gameMs,
          web: data.result.metrics,
          status: r,
          confirm,
          crossSession: denied,
          repeat: 403,
        },
        null,
        2,
      ),
    );
    console.log(
      "PASS",
      engine,
      "web, downloads, bridge, metrics, confirmation gate",
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
