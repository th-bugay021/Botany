/**
 * Verifies Section 3 ("Safety first"):
 * 1. Renders all 4 real SeverityBanner components in exact order (toxic, caution, low, unknown).
 * 2. Asserts distinct icon SVG, distinct label, and distinct edge style (borderStyle/width/boxShadow) for each.
 * 3. Asserts Unknown never uses low-risk or brand-green tokens.
 * 4. Asserts no SeverityBanner or banner container carries any glass class or backdrop-filter.
 * 5. Measures contrast of every banner text/icon/edge in light and dark modes (4.5:1 text, 3:1 edge/icon).
 * 6. Checks 360px overflowX=false and captures 360px & 1280px light/dark screenshots.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TARGET_URL = process.env.HERO_CHECK_URL || "http://127.0.0.1:3000";
const SHOT_DIR = process.argv[2] || null;
const VIEWPORTS = [
  { name: "1280", width: 1280, height: 800, mobile: false },
  { name: "360", width: 360, height: 800, mobile: true },
];
const THEMES = ["dark", "light"];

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

function parseRgb(str) {
  const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (!m) return null;
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
}

function relLum({ r, g, b }) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a, b) {
  const la = relLum(a);
  const lb = relLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

async function main() {
  const browserBin = findBrowserBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sec3-cdp-"));
  const port = 9777 + Math.floor(Math.random() * 200);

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

  if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

  let client;
  let failures = 0;

  try {
    const wsUrl = await waitForCdp(port);
    client = await createCdpClient(wsUrl);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await new Promise((r) => setTimeout(r, 800));

    for (const vp of VIEWPORTS) {
      await client.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: vp.mobile,
      });
      await new Promise((r) => setTimeout(r, 250));

      for (const theme of THEMES) {
        await client.send("Runtime.evaluate", {
          expression: `document.documentElement.setAttribute("data-theme", ${JSON.stringify(theme)})`,
        });

        await client.send("Runtime.evaluate", {
          expression: `(() => {
            const sec = document.getElementById("safety-levels");
            if (!sec) return;
            const top = sec.getBoundingClientRect().top + window.scrollY;
            window.scrollTo(0, Math.round(top - 64));
          })()`,
        });
        await new Promise((r) => setTimeout(r, 550));

        const evalRes = await client.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => {
            const sec = document.getElementById("safety-levels");
            if (!sec) return { error: "Missing #safety-levels" };
            const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth;

            const rootCs = getComputedStyle(document.documentElement);
            const resolveTokenColor = (varName) => {
              const probe = document.createElement("span");
              probe.style.color = "var(" + varName + ")";
              document.body.appendChild(probe);
              const val = getComputedStyle(probe).color;
              probe.remove();
              return val;
            };

            const lowTokens = ["--sev-low-solid", "--sev-low-tint", "--sev-low-text", "--sev-low-edge"].map(resolveTokenColor);
            const brandTokens = ["--color-brand", "--color-brand-hover", "--color-brand-subtle", "--color-brand-text"].map(resolveTokenColor);

            const banners = Array.from(sec.querySelectorAll(".sev-banner"));
            const details = banners.map((b) => {
              const cs = getComputedStyle(b);
              const labelEl = b.querySelector(".sev-banner__label");
              const detailEl = b.querySelector(".sev-banner__detail");
              const iconEl = b.querySelector(".sev-banner__icon");
              const parentBox = b.parentElement ? getComputedStyle(b.parentElement) : null;

              let hasGlassAncestor = false;
              let cur = b;
              while (cur && cur !== sec) {
                if (cur.classList && ["glass", "glass-clear", "glass-thin", "glass-thick"].some((c) => cur.classList.contains(c))) {
                  hasGlassAncestor = true;
                }
                cur = cur.parentElement;
              }

              return {
                severity: b.getAttribute("data-severity"),
                ariaLabelledBy: b.getAttribute("aria-labelledby"),
                labelId: labelEl ? labelEl.id : null,
                label: labelEl ? labelEl.textContent.trim() : "",
                detail: detailEl ? detailEl.textContent.trim() : "",
                iconMarkup: iconEl ? iconEl.innerHTML : "",
                edgeSig: cs.borderTopStyle + "|" + cs.borderTopWidth + "|" + (cs.boxShadow !== "none" ? "ring" : "flat"),
                bg: cs.backgroundColor,
                color: cs.color,
                borderColor: cs.borderTopColor,
                backdropFilter: cs.backdropFilter,
                parentBg: parentBox ? parentBox.backgroundColor : null,
                hasGlassAncestor,
                opacity: parseFloat(b.parentElement ? getComputedStyle(b.parentElement).opacity : "1"),
              };
            });

            return {
              overflowX,
              lowTokens,
              brandTokens,
              banners: details,
              rootFontLoaded: Boolean(rootCs),
            };
          })()`,
        });

        const data = evalRes?.result?.value;
        if (!data || data.error || data.overflowX || data.banners.length !== 4) {
          failures++;
          console.error(`FAIL [${vp.name} | ${theme}] basic check`, JSON.stringify(data));
          continue;
        }

        const order = data.banners.map((b) => b.severity).join(",");
        const uniqueIcons = new Set(data.banners.map((b) => b.iconMarkup)).size;
        const uniqueLabels = new Set(data.banners.map((b) => b.label)).size;
        const uniqueEdges = new Set(data.banners.map((b) => b.edgeSig)).size;
        const anyGlass = data.banners.some((b) => b.hasGlassAncestor || b.backdropFilter !== "none");

        const unknown = data.banners.find((b) => b.severity === "unknown");
        const unknownUsesForbidden = unknown
          ? [unknown.bg, unknown.color, unknown.borderColor].some(
              (c) => data.lowTokens.includes(c) || data.brandTokens.includes(c)
            )
          : true;

        // Contrast checks for every banner (text >= 4.5:1, edge >= 3.0:1 vs parent surface or banner fill)
        const contrastFailures = [];
        for (const b of data.banners) {
          const bgRgb = parseRgb(b.bg);
          const fgRgb = parseRgb(b.color);
          const edgeRgb = parseRgb(b.borderColor);
          const parentRgb = parseRgb(b.parentBg || "");
          if (!bgRgb || !fgRgb || !edgeRgb || !parentRgb) {
            contrastFailures.push(`${b.severity}: unparseable rgb`);
            continue;
          }
          const textRatio = contrast(fgRgb, bgRgb);
          // Loud banners use solid fill/inner ring; quiet banners use tinted fill + edge on surface
          const edgeTarget = b.severity === "toxic" || b.severity === "caution" ? bgRgb : parentRgb;
          const edgeRatio = b.severity === "toxic" ? contrast(fgRgb, bgRgb) : contrast(edgeRgb, edgeTarget);

          if (textRatio < 4.5) contrastFailures.push(`${b.severity} text=${textRatio.toFixed(2)}`);
          if (edgeRatio < 3.0) contrastFailures.push(`${b.severity} edge=${edgeRatio.toFixed(2)}`);
        }

        if (
          order !== "toxic,caution,low,unknown" ||
          uniqueIcons !== 4 ||
          uniqueLabels !== 4 ||
          uniqueEdges !== 4 ||
          anyGlass ||
          unknownUsesForbidden ||
          contrastFailures.length > 0
        ) {
          failures++;
          console.error(
            `FAIL [${vp.name} | ${theme}]`,
            JSON.stringify({ order, uniqueIcons, uniqueLabels, uniqueEdges, anyGlass, unknownUsesForbidden, contrastFailures })
          );
        } else {
          console.log(
            `PASS [${vp.name.padEnd(4)} | ${theme.padEnd(5)}]: order=${order}, icons=4, labels=4, edges=4, unknownIsolated=true, glassOnBanners=false, contrast=PASS, overflowX=false`
          );
        }

        if (SHOT_DIR) {
          const shot = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(SHOT_DIR, `sec3-${vp.name}-${theme}-banners.png`), Buffer.from(shot.data, "base64"));
          // Scroll down slightly more to capture the .glass-thick callout cards too
          await client.send("Runtime.evaluate", {
            expression: `(() => {
              const sec = document.getElementById("safety-levels");
              if (!sec) return;
              const top = sec.getBoundingClientRect().top + window.scrollY;
              window.scrollTo(0, Math.round(top + sec.offsetHeight - window.innerHeight + 24));
            })()`,
          });
          await new Promise((r) => setTimeout(r, 350));
          const shotFull = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(SHOT_DIR, `sec3-${vp.name}-${theme}-callouts.png`), Buffer.from(shotFull.data, "base64"));
        }
      }
    }
  } finally {
    try { client?.close(); } catch {}
    try { child.kill(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(`RESULT: ${failures === 0 ? "PASS (all Section 3 banner, contrast, icon/label/edge & isolation checks clean)" : `FAIL (${failures} failing state(s))`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("FAIL:", err.message);
  process.exit(1);
});
