const fs = require("node:fs"),
  p = require("node:path"),
  cp = require("node:child_process"),
  http = require("node:http"),
  A = require("node:assert/strict"),
  ts = require("typescript"),
  { createInstrumenter } = require("istanbul-lib-instrument"),
  C = require("istanbul-lib-coverage"),
  { chromium } = require("playwright");
const root = p.resolve(__dirname, "..");
const tmp = fs.realpathSync(require("node:os").tmpdir());
const work = fs.mkdtempSync(p.join(tmp, "blockbound-coverage-"));
(async () => {
  process.chdir(root);
  const out = p.join(work, "compiled");
  fs.mkdirSync(out, { recursive: true });
  cp.execFileSync(process.execPath, [
    require.resolve("typescript/lib/tsc"),
    "-p",
    "tsconfig.json",
    "--outDir",
    out,
  ]);
  A.equal(
    fs.readFileSync("src/game.js", "utf8").replace(/\r\n/g, "\n"),
    fs.readFileSync(p.join(out, "game.js"), "utf8").replace(/\r\n/g, "\n"),
  );
  const instrument = createInstrumenter({
    esModules: true,
    coverageGlobalScope: "globalThis",
    coverageGlobalScopeFunc: false,
    parserPlugins: ["typescript"],
  });
  const emitted = ts.transpileModule(
    instrument.instrumentSync(
      fs.readFileSync("src/game.ts", "utf8"),
      "src/game.ts",
    ),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
      },
      fileName: "src/game.ts",
    },
  ).outputText;
  const assets = {
    "/": ["text/html", fs.readFileSync("index.html")],
    "/styles.css": ["text/css", fs.readFileSync("styles.css")],
    "/src/game.js": ["text/javascript", emitted],
  };
  const server = http.createServer((req, res) => {
    const a = assets[req.url.split("?")[0]];
    if (!a) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", a[0]);
    res.end(a[1]);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    const port = server.address().port,
      url = "http://127.0.0.1:" + port;
    const stage = p.join(work, "node-fixture");
    fs.mkdirSync(p.join(stage, "src"), { recursive: true });
    fs.writeFileSync(p.join(stage, "src/game.js"), emitted);
    const candidate = fs.readFileSync("tests/world-rules.test.cjs", "utf8");
    A.match(
      candidate,
      /movement lands, stops beneath a ceiling/,
      "Apply the voxel-boundary regression patch first",
    );
    const anchor = "const source = ";
    A.equal(
      candidate.split(anchor).length,
      2,
      "World-rules adapter anchor drifted",
    );
    const adapter =
      "const vmContexts=[];const runFixture=(code)=>{const globals={};vmContexts.push(globals);return vm.runInNewContext(source.split('const canvas =')[0].replace(/^import[^\\n]*\\n/gm,'')+code,globals)};process.on('exit',()=>fs.writeFileSync('node-maps.json',JSON.stringify(vmContexts.map(g=>g.__coverage__))));\n";
    fs.writeFileSync(
      p.join(stage, "fixture.cjs"),
      candidate
        .replaceAll("vm.runInNewContext(", "runFixture(")
        .replace(anchor, adapter + anchor),
    );
    const smoke = cp
      .execFileSync(process.execPath, ["fixture.cjs"], {
        encoding: "utf8",
        cwd: stage,
      })
      .trim()
      .split("\n")
      .slice(-8)
      .join("\n");
    const nodeMaps = JSON.parse(
      fs.readFileSync(p.join(stage, "node-maps.json")),
    );
    A.ok(
      process.env.THREE_VERIFIED,
      "Set THREE_VERIFIED to the reviewed Three r170 CDN module path",
    );
    const vendor = fs.readFileSync(process.env.THREE_VERIFIED);
    A.equal(
      require("node:crypto").createHash("sha256").update(vendor).digest("hex"),
      "ce1fa418de16a19495a9f72495580e3015d7745c296d3ce0485897f902ddedfb",
    );
    browser = await chromium.launch({
      headless: true,
      chromiumSandbox: process.env.COVERAGE_LOCAL_SANDBOX === "1",
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    });
    const page = await browser.newPage({
      viewport: { width: 1040, height: 720 },
      hasTouch: false,
      isMobile: false,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.route("**/*", (route) =>
      route.request().url() ===
      "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"
        ? route.fulfill({
            body: vendor,
            contentType: "text/javascript",
            headers: { "access-control-allow-origin": "*" },
          })
        : route
              .request()
              .url()
              .startsWith(url + "/")
          ? route.continue()
          : route.abort(),
    );
    await page.addInitScript(() =>
      Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 0 }),
    );
    await page.goto(url);
    const l = (s) => page.locator(s),
      key = (x) => page.keyboard.press(x);
    await l("#enter-button").waitFor();
    A.ok(
      await page.evaluate(
        () => !!document.querySelector("#world").getContext("webgl2"),
      ),
    );
    A.ok((await l("#hotbar button").count()) >= 6);
    await l("#hotbar button").nth(2).dispatchEvent("click");
    A.equal(await l("#hotbar button").nth(2).getAttribute("aria-pressed"), "true");
    await page.mouse.wheel(0, 130);
    await key("0");
    A.equal(await l("#hotbar button").nth(2).getAttribute("aria-pressed"), "true");
    A.equal(await page.evaluate(() => {
      const event = new MouseEvent("contextmenu", { cancelable: true, bubbles: true });
      document.querySelector("#world").dispatchEvent(event);
      return event.defaultPrevented;
    }), true);
    await l("#enter-button").click();
    await page.waitForFunction(
      () => document.pointerLockElement === document.querySelector("#world"),
    );
    const orig = await l("#position-label").textContent();
    await page.keyboard.down("w");
    try {
      await page.waitForFunction(
        (prev) =>
          document.querySelector("#position-label").textContent !== prev,
        orig,
        { timeout: 12000 },
      );
    } finally {
      await page.keyboard.up("w");
    }
    await key("Space");
    await key("2");
    A.ok(await l("#hotbar button").nth(1).isVisible());
    await page.mouse.wheel(0, 130);
    await page.mouse.move(540, 450, { steps: 4 });
    await page.mouse.click(540, 450);
    await page.mouse.click(540, 450, { button: "right" });
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.setViewportSize({ width: 960, height: 640 });
    await page.waitForFunction(() => document.querySelector("#world").width === 960);
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForFunction(() => !document.pointerLockElement);
    await l("#welcome").waitFor({ state: "visible" });
    const normal = await page.evaluate(() => globalThis.__coverage__);
    await page.addInitScript(() => {
      Object.defineProperty(HTMLCanvasElement.prototype, "requestPointerLock", {
        configurable: true,
        value: undefined,
      });
    });
    await page.reload();
    await l("#enter-button").click();
    await page.evaluate(() => document.dispatchEvent(new Event("pointerlockerror")));
    await page.waitForFunction(() => document.querySelector("#welcome").textContent.includes("could not start pointer lock"));
    A.equal(await page.evaluate(() => document.pointerLockElement === null), true);

    const cov = C.createCoverageMap({});
    cov.addFileCoverage(instrument.lastFileCoverage());
    cov.merge(normal);
    cov.merge(await page.evaluate(() => globalThis.__coverage__));
    for (const m of nodeMaps) cov.merge(m);
    A.deepEqual(errors, []);
    A.deepEqual(cov.files(), ["src/game.ts"]);
    const summary = cov.getCoverageSummary().data,
      report = { scope: cov.files(), summary };
    if (process.env.COVERAGE_OUTPUT) {
      const out = p.resolve(process.env.COVERAGE_OUTPUT);
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(
        p.join(out, "coverage-summary.json"),
        JSON.stringify(report, null, 2) + "\n",
      );
      fs.writeFileSync(
        p.join(out, "coverage-final.json"),
        JSON.stringify(cov.toJSON(), null, 2) + "\n",
      );
    }
    const row = (m) => m.covered + "/" + m.total + " (" + m.pct + "%)";
    const table = [
      "## Blockbound authored coverage (report only)",
      "",
      "| Scope | Lines | Branches |",
      "| --- | ---: | ---: |",
      "| src/game.ts | " +
        row(summary.lines) +
        " | " +
        row(summary.branches) +
        " |",
      "",
      "Comparison targets: 85% lines and 80% branches. Low coverage does not fail this command.",
      "",
    ].join("\n");
    console.log(smoke + "\n\n" + table);
    if (process.env.GITHUB_STEP_SUMMARY)
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, table + "\n");
  } finally {
    if (browser) await browser.close();
    await new Promise((r) => server.close(r));
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    if (
      p.dirname(fs.realpathSync(work)) === tmp &&
      p.basename(work).startsWith("blockbound-coverage-")
    )
      fs.rmSync(work, { force: true, recursive: true });
  });
