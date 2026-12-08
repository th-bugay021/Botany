/**
 * Live DOM verification script for the Section 1 hero 3-zone layout & fixed breakpoint frond sizes.
 * Launches headless Chrome/Edge via CDP against http://127.0.0.1:3000
 * and tests 0%, 50%, and 100% scroll at 360, 480, 768, 1024, 1280, and 1920px in both dark and light modes.
 *
 * Fails if:
 * 1. Any frond's rendered width changes by > 2px within the same breakpoint tier, or is smaller than configured size.
 * 2. Any frond bounding box overlaps [data-hero-safe-zone], h1, hero subhead p, or CTA buttons.
 * 3. Any frond's inner side is clipped relative to its natural unclipped CTM box.
 * 4. Any ancestor narrower than the layout width has overflow clipping or clip-path set.
 * 5. Horizontal scrollWidth exceeds clientWidth.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TARGET_URL = process.env.HERO_CHECK_URL || "http://127.0.0.1:3000";
const SCREENSHOT_DIR = (() => {
  const idx = process.argv.indexOf("--screenshots");
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
})();
const CAPTURE_WIDTHS = new Set([1920, 1280, 768, 360]);
const SCROLL_STOPS = [0, 0.5, 1];
const VIEWPORTS = [
  { name: "w360", tier: "mobile", width: 360, height: 800, scale: 0.75 },
  { name: "w480", tier: "mobile", width: 480, height: 800, scale: 0.75 },
  { name: "w768", tier: "desktop_tablet", width: 768, height: 800, scale: 1 },
  { name: "w1024", tier: "desktop_tablet", width: 1024, height: 800, scale: 1 },
  { name: "w1280", tier: "desktop_tablet", width: 1280, height: 800, scale: 1 },
  { name: "w1920", tier: "desktop_tablet", width: 1920, height: 1080, scale: 1 },
];
const THEMES = ["dark", "light"];

const BASE_WIDTHS = {
  "left-top-front": 210,
  "right-top-front": 210,
  "left-top-back": 196,
  "right-top-back": 196,
  "left-bottom-front": 210,
  "right-bottom-front": 210,
  "left-bottom-back": 196,
  "right-bottom-back": 196,
  "left-mid-front": 120,
  "right-mid-front": 120,
  "left-mid-back": 112,
  "right-mid-back": 112,
  "left-nav-upper-refract": 148,
  "right-nav-upper-refract": 148,
  "left-nav-refract": 190,
  "right-nav-refract": 190,
  "left-card-refract": 188,
  "right-card-refract": 188,
  "left-card-bottom-refract": 178,
  "right-card-bottom-refract": 178,
};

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
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hero-cdp-"));
  const port = 9444 + Math.floor(Math.random() * 200);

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

  if (SCREENSHOT_DIR) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  let client;
  let totalFailures = 0;

  // Track rendered SVG intrinsic/bounding widths per (tier, theme, scrollPct, frondId)
  const tierWidthSamples = new Map();

  try {
    const wsUrl = await waitForCdp(port);
    client = await createCdpClient(wsUrl);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("DOM.enable");
    await new Promise((r) => setTimeout(r, 800));

    for (const vp of VIEWPORTS) {
      await client.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: vp.width < 640,
      });
      await new Promise((r) => setTimeout(r, 320));

      for (const theme of THEMES) {
        await client.send("Runtime.evaluate", {
          expression: `document.documentElement.setAttribute("data-theme", ${JSON.stringify(theme)})`,
        });

        for (const pct of SCROLL_STOPS) {
          await client.send("Runtime.evaluate", {
            expression: `(() => {
              const track = document.getElementById("top");
              const maxScroll = Math.max(0, (track ? track.offsetHeight : document.documentElement.scrollHeight) - window.innerHeight);
              window.scrollTo(0, Math.round(maxScroll * ${pct}));
            })()`,
          });
          await new Promise((r) => setTimeout(r, 200));

          const evalRes = await client.send("Runtime.evaluate", {
            returnByValue: true,
            expression: `(() => {
              const cw = document.documentElement.clientWidth;
              const overflowX = document.documentElement.scrollWidth > cw;
              const safeEl = document.querySelector("[data-hero-safe-zone]");
              const h1 = document.querySelector("h1");
              const sub = document.querySelector("h1 + p");
              const btn1 = document.getElementById("identify");
              const btn2 = document.getElementById("search");
              if (!safeEl || !h1 || !sub) {
                return { error: "Missing hero elements", overflowX };
              }
              const safe = safeEl.getBoundingClientRect();
              const h1Rect = h1.getBoundingClientRect();
              const subRect = sub.getBoundingClientRect();
              const btn1Rect = btn1 ? btn1.getBoundingClientRect() : null;
              const btn2Rect = btn2 ? btn2.getBoundingClientRect() : null;

              const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

              const frondNodes = Array.from(document.querySelectorAll("[data-hero-frond-shape]"));
              const issues = [];
              const widths = {};
              let visibleFronds = 0;

              for (const pathEl of frondNodes) {
                const svg = pathEl.closest("svg");
                if (!svg) continue;
                const svgRect = svg.getBoundingClientRect();
                if (svgRect.width === 0 || svgRect.height === 0) continue;
                visibleFronds++;

                const id = pathEl.getAttribute("data-hero-frond-shape") || "unknown";
                const shapeRect = pathEl.getBoundingClientRect();
                const isLeft = id.includes("left");
                // Record rendered SVG width (at 100% scroll rotate=0deg, svgRect.width === baseVal.value)
                widths[id] = Math.round(svgRect.width * 10) / 10;

                if (overlaps(shapeRect, safe)) {
                  issues.push({ id, type: "safe-zone-overlap", shape: { left: shapeRect.left, right: shapeRect.right }, safe: { left: safe.left, right: safe.right } });
                }
                if (overlaps(shapeRect, h1Rect) || overlaps(shapeRect, subRect)) {
                  issues.push({ id, type: "text-overlap", shape: shapeRect, h1: h1Rect, sub: subRect });
                }
                if ((btn1Rect && overlaps(shapeRect, btn1Rect)) || (btn2Rect && overlaps(shapeRect, btn2Rect))) {
                  issues.push({ id, type: "button-overlap", shape: shapeRect, btn1: btn1Rect, btn2: btn2Rect });
                }

                // Unclipped inner edge via SVG CTM vs rendered shape box
                const bbox = pathEl.getBBox();
                const ctm = pathEl.getScreenCTM();
                if (ctm) {
                  const corners = [
                    new DOMPoint(bbox.x, bbox.y).matrixTransform(ctm),
                    new DOMPoint(bbox.x + bbox.width, bbox.y).matrixTransform(ctm),
                    new DOMPoint(bbox.x, bbox.y + bbox.height).matrixTransform(ctm),
                    new DOMPoint(bbox.x + bbox.width, bbox.y + bbox.height).matrixTransform(ctm),
                  ];
                  const natLeft = Math.min(...corners.map((c) => c.x));
                  const natRight = Math.max(...corners.map((c) => c.x));

                  if (isLeft && Math.abs(shapeRect.right - natRight) > 1.5) {
                    issues.push({ id, type: "inner-clipped-left", shapeRight: shapeRect.right, naturalRight: natRight });
                  }
                  if (!isLeft && Math.abs(shapeRect.left - natLeft) > 1.5) {
                    issues.push({ id, type: "inner-clipped-right", shapeLeft: shapeRect.left, naturalLeft: natLeft });
                  }
                }

                // Ancestor clipping check
                let anc = svg.parentElement;
                while (anc && anc !== document.body) {
                  const cs = getComputedStyle(anc);
                  const ancRect = anc.getBoundingClientRect();
                  const clipsOverflow = ["hidden", "clip", "scroll", "auto"].includes(cs.overflowX) || ["hidden", "clip", "scroll", "auto"].includes(cs.overflowY);
                  const hasClipPath = cs.clipPath && cs.clipPath !== "none";
                  if (hasClipPath) {
                    issues.push({ id, type: "ancestor-clip-path", tag: anc.tagName, clipPath: cs.clipPath });
                  }
                  if (clipsOverflow && ancRect.width < cw - 2) {
                    issues.push({ id, type: "ancestor-narrow-overflow", tag: anc.tagName, width: ancRect.width, cw });
                  }
                  if (clipsOverflow) {
                    if (isLeft && shapeRect.right > ancRect.right - 0.5) {
                      issues.push({ id, type: "ancestor-clipped-inner-right", shapeRight: shapeRect.right, ancRight: ancRect.right });
                    }
                    if (!isLeft && shapeRect.left < ancRect.left + 0.5) {
                      issues.push({ id, type: "ancestor-clipped-inner-left", shapeLeft: shapeRect.left, ancLeft: ancRect.left });
                    }
                  }
                  anc = anc.parentElement;
                }
              }

              return {
                overflowX,
                visibleFronds,
                widths,
                safe: { left: Math.round(safe.left * 10) / 10, right: Math.round(safe.right * 10) / 10 },
                issues,
              };
            })()`,
          });

          const data = evalRes?.result?.value;
          if (!data || data.error || data.overflowX || data.visibleFronds === 0 || data.issues.length > 0) {
            totalFailures++;
            console.error(`FAIL [${vp.name} | ${theme} | scroll ${Math.round(pct * 100)}%]`, JSON.stringify(data));
            continue;
          }

          // Check configured minimum size & record widths for same-tier consistency check
          let sizeFail = false;
          for (const [id, renderedW] of Object.entries(data.widths)) {
            const expectedMin = Math.round((BASE_WIDTHS[id] || 0) * vp.scale);
            if (renderedW < expectedMin - 1) {
              sizeFail = true;
              totalFailures++;
              console.error(`FAIL [${vp.name} | ${theme} | ${Math.round(pct * 100)}%] ${id} width ${renderedW}px < configured ${expectedMin}px`);
            }
            const key = `${vp.tier}|${theme}|${pct}|${id}`;
            if (!tierWidthSamples.has(key)) tierWidthSamples.set(key, []);
            tierWidthSamples.get(key).push({ vp: vp.name, width: renderedW });
          }

          if (!sizeFail) {
            const sampleW = data.widths["left-nav-refract"] ?? Object.values(data.widths)[0];
            console.log(
              `PASS [${vp.name.padEnd(5)} | ${theme.padEnd(5)} | ${String(Math.round(pct * 100)).padStart(3)}%]: ${data.visibleFronds} fronds (navRefractW=${sampleW}px), safe=${data.safe.left}..${data.safe.right}px, 0 overlaps/clips`
            );
          }

          if (SCREENSHOT_DIR && theme === "dark" && pct === 1 && CAPTURE_WIDTHS.has(vp.width)) {
            const shot = await client.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(
              path.join(SCREENSHOT_DIR, `${vp.name}-dark-100.png`),
              Buffer.from(shot.data, "base64")
            );
          }
        }
      }
    }

    // Verify rendered width does not vary by > 2px across viewports in the same breakpoint tier
    for (const [key, samples] of tierWidthSamples.entries()) {
      if (samples.length < 2) continue;
      const ws = samples.map((s) => s.width);
      const delta = Math.max(...ws) - Math.min(...ws);
      if (delta > 2) {
        totalFailures++;
        console.error(`FAIL [tier-width-drift] ${key}: delta=${delta.toFixed(1)}px (>2px)`, samples);
      }
    }
  } finally {
    try {
      client?.close();
    } catch {}
    try {
      child.kill();
    } catch {}
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }

  console.log(`RESULT: ${totalFailures === 0 ? "PASS (all sizes, safe zones & clip checks clean)" : `FAIL (${totalFailures} issue(s))`}`);
  process.exit(totalFailures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("FAIL:", err.message);
  process.exit(1);
});
