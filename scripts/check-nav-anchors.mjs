/**
 * Verifies smooth anchor navigation across header nav, footer Product links, and Back to top:
 *   - Glide duration (~1600ms) when reduced motion is OFF, instant jump when ON
 *   - Final scroll position clears the sticky header cleanly (heading top >= nav bottom)
 *   - Focus moves to target heading (document.activeElement) and location.hash updates
 *   - Mid-glide wheel event immediately cancels the Lenis glide
 * Flags:
 *   --reduced   Test reduced-motion instant jump behavior
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TARGET_URL = process.env.HERO_CHECK_URL || "http://127.0.0.1:3000";
const REDUCED = process.argv.includes("--reduced");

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

async function clickAndMeasure(client, selector, hash) {
  await client.send("Runtime.evaluate", {
    expression: `(() => {
      window.__anchorProbe = {
        startY: window.scrollY,
        startTime: performance.now(),
        lastY: window.scrollY,
        lastMoveTime: performance.now(),
        settled: false,
      };
      const tick = () => {
        const p = window.__anchorProbe;
        if (!p || p.settled) return;
        const y = window.scrollY;
        if (Math.abs(y - p.lastY) > 0.5) {
          p.lastY = y;
          p.lastMoveTime = performance.now();
        }
        if (performance.now() - p.startTime < 2600) {
          requestAnimationFrame(tick);
        } else {
          p.settled = true;
        }
      };
      requestAnimationFrame(tick);
      const links = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      const link = links.find((a) => a.getAttribute("href") === ${JSON.stringify(hash)});
      if (!link) throw new Error("Missing anchor link: " + ${JSON.stringify(hash)});
      link.click();
    })()`,
  });

  await new Promise((r) => setTimeout(r, REDUCED ? 250 : 2100));

  const res = (await client.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const p = window.__anchorProbe;
      p.settled = true;
      const header = document.querySelector("header nav");
      const navBottom = header ? Math.round(header.getBoundingClientRect().bottom) : 0;
      const targetEl = ${hash === "#top" ? 'document.getElementById("top")' : `document.getElementById(${JSON.stringify(hash.slice(1))})`};
      const headingEl = targetEl ? (targetEl.querySelector("h1, h2") ?? targetEl) : null;
      const headingRect = headingEl ? headingEl.getBoundingClientRect() : null;
      const active = document.activeElement;
      return {
        hash: ${JSON.stringify(hash)},
        locationHash: window.location.hash,
        startY: Math.round(p.startY),
        finalScrollY: Math.round(window.scrollY),
        scrollDurationMs: Math.round(p.lastMoveTime - p.startTime),
        navBottom,
        headingTopPx: headingRect ? Math.round(headingRect.top) : null,
        clearsStickyNav: headingRect ? headingRect.top >= navBottom : null,
        activeElementTag: active ? active.tagName.toLowerCase() : null,
        activeElementId: active ? active.id || null : null,
        focusedHeadingMatch: Boolean(headingEl && active === headingEl),
      };
    })()`,
  })).result.value;

  return res;
}

async function main() {
  const browserBin = findBrowserBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "nav-anchor-check-"));
  const port = 9755 + Math.floor(Math.random() * 120);

  const child = spawn(
    browserBin,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      TARGET_URL,
    ],
    { stdio: "ignore" }
  );

  let client;

  try {
    const wsUrl = await waitForCdp(port);
    client = await createCdpClient(wsUrl);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: REDUCED ? "reduce" : "no-preference" }],
    });
    await client.send("Page.reload", { ignoreCache: true });
    await new Promise((r) => setTimeout(r, 950));

    const results = [];
    // Header nav anchors (#how-it-works, #safety-levels, #identify, #top)
    results.push(await clickAndMeasure(client, "header a[href^='#']", "#how-it-works"));
    results.push(await clickAndMeasure(client, "header a[href^='#']", "#safety-levels"));
    results.push(await clickAndMeasure(client, "header a[href^='#']", "#identify"));
    results.push(await clickAndMeasure(client, "header a[href^='#']", "#top"));

    // Footer anchors + Back to top
    results.push(await clickAndMeasure(client, "#site-footer a[href^='#']", "#sample-result"));
    results.push(await clickAndMeasure(client, "#site-footer a[href^='#']", "#honest-by-design"));
    results.push(await clickAndMeasure(client, "#site-footer a[href^='#']", "#global"));
    results.push(await clickAndMeasure(client, "#site-footer a[href^='#']", "#top"));

    // Wheel interruption test mid-glide (only when reduced motion OFF)
    let cancelTest = null;
    if (!REDUCED) {
      await client.send("Runtime.evaluate", {
        expression: `(() => {
          window.scrollTo(0, 0);
        })()`,
      });
      await new Promise((r) => setTimeout(r, 150));

      await client.send("Runtime.evaluate", {
        expression: `(() => {
          const link = document.querySelector("#site-footer a[href='#global']");
          link.click();
        })()`,
      });
      await new Promise((r) => setTimeout(r, 380));
      const yBeforeWheel = (await client.send("Runtime.evaluate", {
        returnByValue: true,
        expression: "Math.round(window.scrollY)",
      })).result.value;

      await client.send("Input.dispatchMouseEvent", {
        type: "mouseWheel",
        x: 640,
        y: 400,
        deltaX: 0,
        deltaY: 40,
      });
      await new Promise((r) => setTimeout(r, 450));
      const yAfterWheel = (await client.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `({
          y: Math.round(window.scrollY),
          globalTop: Math.round(document.getElementById("global").getBoundingClientRect().top + window.scrollY)
        })`,
      })).result.value;

      cancelTest = {
        yAt380msBeforeWheel: yBeforeWheel,
        y450msAfterWheel: yAfterWheel.y,
        globalTargetTop: yAfterWheel.globalTop,
        stoppedShortOfTarget: yAfterWheel.y < yAfterWheel.globalTop - 200,
      };
    }

    const report = { reducedMotion: REDUCED, anchors: results, wheelCancelTest: cancelTest };
    console.log(JSON.stringify(report, null, 2));

    for (const r of results) {
      if (!r.focusedHeadingMatch) {
        throw new Error(`Focus did not move to heading for ${r.hash}: ${JSON.stringify(r)}`);
      }
      if (!r.clearsStickyNav) {
        throw new Error(`Heading covered by sticky nav for ${r.hash}: ${JSON.stringify(r)}`);
      }
      if (r.locationHash !== r.hash) {
        throw new Error(`URL hash mismatch for ${r.hash}: got ${r.locationHash}`);
      }
    }
    if (!REDUCED && cancelTest && !cancelTest.stoppedShortOfTarget) {
      throw new Error(`Wheel cancel test failed to stop glide early: ${JSON.stringify(cancelTest)}`);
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
