/**
 * Motion diagnosis, performance trace & before/mid/after screenshot sequence for Sections 2 to 7.
 * Flags:
 *   --mobile          Run at 360x800 instead of 1280x800
 *   --reduced         Emulate prefers-reduced-motion: reduce
 *   --gpu             Enable GPU rasterization instead of --disable-gpu
 *   --shots <dir>     Save before/mid/after screenshots per selected section
 *   --shots-only <a>,<b>  Comma-separated section labels (default: sec2,sec6)
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TARGET_URL = process.env.HERO_CHECK_URL || "http://127.0.0.1:3000";
const REDUCED = process.argv.includes("--reduced");
const USE_GPU = process.argv.includes("--gpu");
const VIEWPORT = process.argv.includes("--mobile")
  ? { name: "360px", width: 360, height: 800, mobile: true }
  : { name: "1280px", width: 1280, height: 800, mobile: false };

const shotsIdx = process.argv.indexOf("--shots");
const SHOT_DIR = shotsIdx !== -1 && process.argv[shotsIdx + 1] ? process.argv[shotsIdx + 1] : null;
const shotsOnlyIdx = process.argv.indexOf("--shots-only");
const SHOTS_ONLY = new Set(
  (shotsOnlyIdx !== -1 && process.argv[shotsOnlyIdx + 1]
    ? process.argv[shotsOnlyIdx + 1]
    : "sec2,sec6"
  ).split(",")
);

function findBrowserBinary() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error("Could not find chrome.exe or msedge.exe.");
}

async function waitForCdp(port, retries = 40) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === "page");
        if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Timed out waiting for CDP WebSocket URL.");
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    ws.addEventListener("open", () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          ws.close();
        },
      });
    });
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
    ws.addEventListener("error", reject);
  });
}

async function main() {
  const browserBin = findBrowserBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "motion-diag-"));
  const port = 9855 + Math.floor(Math.random() * 120);

  const flags = [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    "--no-first-run",
    "--no-default-browser-check",
  ];
  if (USE_GPU) flags.push("--enable-gpu-rasterization");
  else flags.push("--disable-gpu");
  flags.push(TARGET_URL);

  const child = spawn(browserBin, flags, { stdio: "ignore" });
  if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

  let client;

  try {
    const wsUrl = await waitForCdp(port);
    client = await createCdpClient(wsUrl);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: VIEWPORT.mobile,
    });
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: REDUCED ? "reduce" : "no-preference" }],
    });
    await client.send("Page.reload", { ignoreCache: true });
    await new Promise((r) => setTimeout(r, 950));

    const probeExpression = `(() => {
      function snap(sel) {
        return Array.from(document.querySelectorAll(sel)).map((el) => {
          const st = getComputedStyle(el);
          return {
            tag: el.tagName.toLowerCase(),
            opacity: Math.round(parseFloat(st.opacity) * 100) / 100,
            transform: st.transform,
          };
        });
      }
      function headingLines(secId) {
        const lines = Array.from(document.querySelectorAll('#' + secId + ' [data-heading-line]'));
        if (lines.length > 0) {
          return lines.map((el) => {
            const st = getComputedStyle(el);
            return {
              tag: el.tagName.toLowerCase(),
              opacity: Math.round(parseFloat(st.opacity) * 100) / 100,
              transform: st.transform,
            };
          });
        }
        return snap('#' + secId + ' h2');
      }
      return {
        sec2_heading: headingLines("how-it-works"),
        sec2_intro: snap("#how-it-works [data-section-intro]"),
        sec2_divider: snap("#how-it-works [data-section-divider]"),
        sec2_steps: snap("#how-it-works ol > li"),
        sec2_settle: snap("#how-it-works [data-how-number], #how-it-works [data-how-visual]"),
        sec2_line: snap("#how-it-works .how-connector-fill"),
        sec2_decor: snap("#how-it-works .how-blob-primary, #how-it-works .how-blob-secondary, #how-it-works [aria-hidden='true'] > div:has(> svg)"),

        sec3_heading: headingLines("safety-levels"),
        sec3_intro: snap("#safety-levels [data-section-intro]"),
        sec3_divider: snap("#safety-levels [data-section-divider]"),
        sec3_banners: snap("#safety-levels [aria-label='Sample severity levels'] .grid > div"),
        sec3_decor: snap("#safety-levels .safety-blob-primary, #safety-levels .safety-blob-secondary, #safety-levels [aria-hidden='true'] > div:has(> svg)"),

        sec4_heading: headingLines("sample-result"),
        sec4_intro: snap("#sample-result [data-section-intro]"),
        sec4_divider: snap("#sample-result [data-section-divider]"),
        sec4_parts: snap("#sample-result [data-testid='sample-result-card'] > *"),
        sec4_card: snap("#sample-result [data-testid='sample-card-parallax']"),
        sec4_decor: snap("#sample-result .sample-blob-primary, #sample-result .sample-blob-secondary, #sample-result [aria-hidden='true'] > div:has(> svg)"),

        sec5_heading: headingLines("honest-by-design"),
        sec5_intro: snap("#honest-by-design [data-section-intro]"),
        sec5_divider: snap("#honest-by-design [data-section-divider]"),
        sec5_blocks: snap("#honest-by-design [data-honest-card]"),
        sec5_chips: snap("#honest-by-design [data-confidence-chip]"),
        sec5_decor: snap("#honest-by-design .honest-blob-primary, #honest-by-design .honest-blob-secondary, #honest-by-design [aria-hidden='true'] > div:has(> svg)"),

        sec6_heading: headingLines("global"),
        sec6_intro: snap("#global [data-section-intro]"),
        sec6_divider: snap("#global [data-section-divider]"),
        sec6_cards: snap("#global [data-global-card]"),
        sec6_chips: snap("#global [data-language-chip]"),
        sec6_decor: snap("#global .global-blob-primary, #global .global-blob-secondary, #global [aria-hidden='true'] > div:has(> svg)"),

        sec7_heading: headingLines("final-cta"),
        sec7_intro: snap("#final-cta [data-section-intro]"),
        sec7_divider: snap("#final-cta [data-section-divider]"),
        sec7_cta_parent: (() => {
          const p = document.querySelector("#final-cta [data-testid='final-cta-panel']")?.parentElement;
          if (!p) return [];
          const st = getComputedStyle(p);
          return [{ tag: "div", opacity: Math.round(parseFloat(st.opacity) * 100) / 100, transform: st.transform }];
        })(),
        sec7_actions: snap("#final-cta [data-final-cta-actions]"),
        sec7_fronds: snap("#final-cta .cta-blob-primary, #final-cta .cta-blob-secondary, #final-cta [aria-hidden='true'] > div:has(> svg)"),
        footer_els: snap("#site-footer > div > div"),
      };
    })()`;

    const initial = (await client.send("Runtime.evaluate", { returnByValue: true, expression: probeExpression })).result.value;

    const sections = [
      { id: "how-it-works", label: "sec2", itemSel: "#how-it-works ol > li" },
      { id: "safety-levels", label: "sec3", itemSel: "#safety-levels [aria-label='Sample severity levels'] .grid > div" },
      { id: "sample-result", label: "sec4", itemSel: "#sample-result [data-testid='sample-result-card'] > *" },
      { id: "honest-by-design", label: "sec5", itemSel: "#honest-by-design [data-honest-card]" },
      { id: "global", label: "sec6", itemSel: "#global [data-global-card]" },
      { id: "final-cta", label: "sec7", itemSel: "#final-cta [data-final-cta-actions]" },
      { id: "site-footer", label: "footer", itemSel: null },
    ];

    const perSection = {};
    const timing = {};

    for (const sec of sections) {
      const wantShot = Boolean(SHOT_DIR && SHOTS_ONLY.has(sec.label) && sec.id !== "site-footer");

      // Position just below "top 75%" trigger (section top at ~88% of viewport height)
      if (sec.id !== "site-footer") {
        await client.send("Runtime.evaluate", {
          expression: `(() => {
            const el = document.getElementById(${JSON.stringify(sec.id)});
            if (!el) return;
            const top = el.getBoundingClientRect().top + window.scrollY;
            window.scrollTo(0, Math.max(0, Math.round(top - window.innerHeight * 0.88)));
          })()`,
        });
        await new Promise((r) => setTimeout(r, 140));
        if (wantShot) {
          const shotBefore = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(SHOT_DIR, `${sec.label}-before.png`), Buffer.from(shotBefore.data, "base64"));
        }
      }

      // Install rAF timing probe to capture actual trigger-to-first-item-reveal ms
      if (sec.itemSel && !REDUCED) {
        await client.send("Runtime.evaluate", {
          expression: `(() => {
            const secEl = document.getElementById(${JSON.stringify(sec.id)});
            const firstItem = document.querySelector(${JSON.stringify(sec.itemSel)});
            window.__itemRevealMetric = { triggeredAt: 0, itemStartAt: 0, configuredDelayMs: null };
            const checkStart = performance.now();
            function poll() {
              const trig = secEl?.dataset.entranceTriggeredAt ? parseFloat(secEl.dataset.entranceTriggeredAt) : 0;
              if (trig && !window.__itemRevealMetric.triggeredAt) {
                window.__itemRevealMetric.triggeredAt = trig;
                window.__itemRevealMetric.configuredDelayMs = secEl?.dataset.entranceDelay
                  ? Math.round(parseFloat(secEl.dataset.entranceDelay) * 1000)
                  : null;
              }
              if (firstItem && !window.__itemRevealMetric.itemStartAt) {
                const op = parseFloat(getComputedStyle(firstItem).opacity);
                if (op > 0.015) {
                  window.__itemRevealMetric.itemStartAt = performance.now();
                }
              }
              if (performance.now() - checkStart < 2600) {
                requestAnimationFrame(poll);
              }
            }
            requestAnimationFrame(poll);
          })()`,
        });
      }

      // Cross "top 75%" trigger (section top at 55% of viewport height) and capture mid-entrance at ~550ms
      await client.send("Runtime.evaluate", {
        expression: `(() => {
          const el = document.getElementById(${JSON.stringify(sec.id)});
          if (!el) return;
          const top = el.getBoundingClientRect().top + window.scrollY;
          window.scrollTo(0, Math.max(0, Math.round(top - window.innerHeight * 0.55)));
        })()`,
      });
      await new Promise((r) => setTimeout(r, 560));
      if (wantShot) {
        const shotMid = await client.send("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(SHOT_DIR, `${sec.label}-mid.png`), Buffer.from(shotMid.data, "base64"));
      }

      // Scroll cleanly into settled reading position and allow complete slow entrance (< 2.4s) to settle
      await client.send("Runtime.evaluate", {
        expression: `(() => {
          const el = document.getElementById(${JSON.stringify(sec.id)});
          if (!el) return;
          const top = el.getBoundingClientRect().top + window.scrollY;
          window.scrollTo(0, Math.max(0, Math.round(top - 96)));
        })()`,
      });
      await new Promise((r) => setTimeout(r, 2000));
      if (wantShot) {
        const shotAfter = await client.send("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(SHOT_DIR, `${sec.label}-after.png`), Buffer.from(shotAfter.data, "base64"));
      }

      if (sec.itemSel && !REDUCED) {
        const metricRes = await client.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => {
            const m = window.__itemRevealMetric || {};
            const elapsedMs = m.triggeredAt && m.itemStartAt ? Math.round(m.itemStartAt - m.triggeredAt) : null;
            return { configuredDelayMs: m.configuredDelayMs, observedFirstItemMs: elapsedMs };
          })()`,
        });
        timing[sec.label] = metricRes.result.value;
      }

      const settled = (await client.send("Runtime.evaluate", { returnByValue: true, expression: probeExpression })).result.value;
      perSection[sec.id] = settled;
    }

    // Continuous scroll pass for dropped-frame + long-task profiling
    await client.send("Runtime.evaluate", { expression: "window.scrollTo(0, 0)" });
    await new Promise((r) => setTimeout(r, 300));
    await client.send("Runtime.evaluate", {
      expression: `(() => {
        window.__longTasks = [];
        window.__frameDeltas = [];
        window.__stopFrames = false;
        try {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              window.__longTasks.push({ name: e.name, duration: Math.round(e.duration) });
            }
          }).observe({ entryTypes: ["longtask"] });
        } catch {}
        let last = performance.now();
        function tick(now) {
          window.__frameDeltas.push(now - last);
          last = now;
          if (!window.__stopFrames) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      })()`,
    });

    const maxScrollRes = await client.send("Runtime.evaluate", {
      returnByValue: true,
      expression: "Math.max(0, document.documentElement.scrollHeight - window.innerHeight)",
    });
    const maxScroll = maxScrollRes.result.value;
    const steps = 36;
    for (let s = 1; s <= steps; s++) {
      await client.send("Runtime.evaluate", {
        expression: `window.scrollTo(0, ${Math.round((maxScroll * s) / steps)})`,
      });
      await new Promise((r) => setTimeout(r, 45));
    }
    await new Promise((r) => setTimeout(r, 350));

    const perf = (await client.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        window.__stopFrames = true;
        const deltas = (window.__frameDeltas || []).slice(2);
        const droppedFrames = deltas.filter((d) => d > 25).length;
        const dropPct = deltas.length ? Math.round((droppedFrames / deltas.length) * 1000) / 10 : 0;
        const maxFrameMs = deltas.length ? Math.round(Math.max(...deltas)) : 0;
        const longTasks = window.__longTasks || [];
        const over50 = longTasks.filter((t) => t.duration > 50);
        return {
          totalFrames: deltas.length,
          droppedFrames,
          dropPct,
          maxFrameMs,
          longTasksCount: longTasks.length,
          over50msTasks: over50,
        };
      })()`,
    })).result.value;

    function summarize(beforeArr, afterArr) {
      if (!beforeArr || !afterArr || beforeArr.length === 0) {
        return { count: 0, moved: 0, start: null, end: null };
      }
      let moved = 0;
      for (let i = 0; i < Math.min(beforeArr.length, afterArr.length); i++) {
        if (
          Math.abs(beforeArr[i].opacity - afterArr[i].opacity) > 0.01 ||
          beforeArr[i].transform !== afterArr[i].transform
        ) {
          moved++;
        }
      }
      return {
        count: afterArr.length,
        moved,
        start: { opacity: beforeArr[0].opacity, transform: beforeArr[0].transform },
        end: { opacity: afterArr[0].opacity, transform: afterArr[0].transform },
      };
    }

    const summary = {
      viewport: VIEWPORT.name,
      gpu: USE_GPU,
      reducedMotion: REDUCED,
      sec2: {
        heading: summarize(initial.sec2_heading, perSection["how-it-works"].sec2_heading),
        intro: summarize(initial.sec2_intro, perSection["how-it-works"].sec2_intro),
        divider: summarize(initial.sec2_divider, perSection["how-it-works"].sec2_divider),
        timing: timing.sec2 ?? null,
        steps: summarize(initial.sec2_steps, perSection["how-it-works"].sec2_steps),
        settle: summarize(initial.sec2_settle, perSection["how-it-works"].sec2_settle),
        line: summarize(initial.sec2_line, perSection["how-it-works"].sec2_line),
        decor: summarize(initial.sec2_decor, perSection["how-it-works"].sec2_decor),
      },
      sec3: {
        heading: summarize(initial.sec3_heading, perSection["safety-levels"].sec3_heading),
        intro: summarize(initial.sec3_intro, perSection["safety-levels"].sec3_intro),
        divider: summarize(initial.sec3_divider, perSection["safety-levels"].sec3_divider),
        timing: timing.sec3 ?? null,
        banners: summarize(initial.sec3_banners, perSection["safety-levels"].sec3_banners),
        decor: summarize(initial.sec3_decor, perSection["safety-levels"].sec3_decor),
      },
      sec4: {
        heading: summarize(initial.sec4_heading, perSection["sample-result"].sec4_heading),
        intro: summarize(initial.sec4_intro, perSection["sample-result"].sec4_intro),
        divider: summarize(initial.sec4_divider, perSection["sample-result"].sec4_divider),
        timing: timing.sec4 ?? null,
        parts: summarize(initial.sec4_parts, perSection["sample-result"].sec4_parts),
        cardFrame: summarize(initial.sec4_card, perSection["sample-result"].sec4_card),
        decor: summarize(initial.sec4_decor, perSection["sample-result"].sec4_decor),
      },
      sec5: {
        heading: summarize(initial.sec5_heading, perSection["honest-by-design"].sec5_heading),
        intro: summarize(initial.sec5_intro, perSection["honest-by-design"].sec5_intro),
        divider: summarize(initial.sec5_divider, perSection["honest-by-design"].sec5_divider),
        timing: timing.sec5 ?? null,
        blocks: summarize(initial.sec5_blocks, perSection["honest-by-design"].sec5_blocks),
        chips: summarize(initial.sec5_chips, perSection["honest-by-design"].sec5_chips),
        decor: summarize(initial.sec5_decor, perSection["honest-by-design"].sec5_decor),
      },
      sec6: {
        heading: summarize(initial.sec6_heading, perSection["global"].sec6_heading),
        intro: summarize(initial.sec6_intro, perSection["global"].sec6_intro),
        divider: summarize(initial.sec6_divider, perSection["global"].sec6_divider),
        timing: timing.sec6 ?? null,
        cards: summarize(initial.sec6_cards, perSection["global"].sec6_cards),
        chips: summarize(initial.sec6_chips, perSection["global"].sec6_chips),
        decor: summarize(initial.sec6_decor, perSection["global"].sec6_decor),
      },
      sec7: {
        heading: summarize(initial.sec7_heading, perSection["final-cta"].sec7_heading),
        intro: summarize(initial.sec7_intro, perSection["final-cta"].sec7_intro),
        divider: summarize(initial.sec7_divider, perSection["final-cta"].sec7_divider),
        timing: timing.sec7 ?? null,
        panel: summarize(initial.sec7_cta_parent, perSection["final-cta"].sec7_cta_parent),
        actions: summarize(initial.sec7_actions, perSection["final-cta"].sec7_actions),
        frondsAndBlobs: summarize(initial.sec7_fronds, perSection["final-cta"].sec7_fronds),
        footer: summarize(initial.footer_els, perSection["site-footer"].footer_els),
      },
      perf,
    };

    console.log(JSON.stringify(summary, null, 2));

    if (!REDUCED) {
      const checks = [
        summary.sec2.heading.moved >= 1,
        summary.sec2.intro.moved === 1,
        summary.sec2.divider.moved === 1,
        summary.sec2.steps.moved === 3,
        summary.sec2.settle.moved === 6,
        summary.sec2.line.moved >= 1,
        summary.sec2.decor.moved === 4,
        summary.sec3.heading.moved >= 1,
        summary.sec3.intro.moved === 1,
        summary.sec3.divider.moved === 1,
        summary.sec3.banners.moved === 4,
        summary.sec3.decor.moved === 4,
        summary.sec4.heading.moved >= 1,
        summary.sec4.intro.moved === 1,
        summary.sec4.divider.moved === 1,
        summary.sec4.parts.moved === 7,
        summary.sec4.cardFrame.moved === 1,
        summary.sec4.decor.moved === 4,
        summary.sec5.heading.moved >= 1,
        summary.sec5.intro.moved === 1,
        summary.sec5.divider.moved === 1,
        summary.sec5.blocks.moved === 3,
        summary.sec5.chips.moved === 3,
        summary.sec5.decor.moved === 4,
        summary.sec6.heading.moved >= 1,
        summary.sec6.intro.moved === 1,
        summary.sec6.divider.moved === 1,
        summary.sec6.cards.moved === 3,
        summary.sec6.chips.moved === 4,
        summary.sec6.decor.moved === 5,
        summary.sec7.heading.moved >= 1,
        summary.sec7.intro.moved === 1,
        summary.sec7.divider.moved === 1,
        summary.sec7.panel.moved === 1,
        summary.sec7.actions.moved === 1,
        summary.sec7.frondsAndBlobs.moved === 4,
        summary.sec7.footer.moved === 0,
      ];
      if (!checks.every(Boolean)) {
        throw new Error("Motion check failed: " + JSON.stringify(checks));
      }
    } else {
      const allStatic = [
        summary.sec2.heading.moved,
        summary.sec2.intro.moved,
        summary.sec2.divider.moved,
        summary.sec2.steps.moved,
        summary.sec2.settle.moved,
        summary.sec2.decor.moved,
        summary.sec3.heading.moved,
        summary.sec3.intro.moved,
        summary.sec3.divider.moved,
        summary.sec3.banners.moved,
        summary.sec4.heading.moved,
        summary.sec4.intro.moved,
        summary.sec4.divider.moved,
        summary.sec4.parts.moved,
        summary.sec5.heading.moved,
        summary.sec5.intro.moved,
        summary.sec5.divider.moved,
        summary.sec5.blocks.moved,
        summary.sec5.chips.moved,
        summary.sec6.heading.moved,
        summary.sec6.intro.moved,
        summary.sec6.divider.moved,
        summary.sec6.cards.moved,
        summary.sec6.chips.moved,
        summary.sec7.heading.moved,
        summary.sec7.intro.moved,
        summary.sec7.divider.moved,
        summary.sec7.panel.moved,
        summary.sec7.actions.moved,
        summary.sec7.frondsAndBlobs.moved,
        summary.sec7.footer.moved,
      ].every((n) => n === 0);
      if (!allStatic) {
        throw new Error("Reduced-motion check failed: elements moved while reduced motion enabled.");
      }
      const reducedVisible = [
        summary.sec2.intro,
        summary.sec2.divider,
        summary.sec3.intro,
        summary.sec3.divider,
        summary.sec4.intro,
        summary.sec4.divider,
        summary.sec5.intro,
        summary.sec5.divider,
        summary.sec6.intro,
        summary.sec6.divider,
        summary.sec7.intro,
        summary.sec7.divider,
      ].every((entry) => entry.end && entry.end.opacity === 1 && entry.end.transform === "none");
      if (!reducedVisible) {
        throw new Error("Reduced-motion visibility check failed: intro or divider stayed hidden/scaled.");
      }
    }
  } finally {
    if (client) client.close();
    child.kill("SIGTERM");
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
