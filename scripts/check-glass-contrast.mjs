/**
 * Measures real rendered backdrop pixels behind every hero glass element in headless Chrome
 * across 1280x800 and 360x800, dark and light modes, at 0%, 50%, and 100% scroll.
 * Composites each glass surface's RGBA over the sampled backdrop pixels and verifies
 * WCAG contrast >= 4.5:1 (or >= 3.0:1 for large bold text >= 18.67px bold / >= 24px).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const TARGET_URL = process.env.HERO_CHECK_URL || "http://127.0.0.1:3000";
const SCROLL_STOPS = [
  { label: "hero-0%", mode: "hero", pct: 0 },
  { label: "hero-50%", mode: "hero", pct: 0.5 },
  { label: "hero-100%", mode: "hero", pct: 1 },
  { label: "how-it-works", mode: "how", pct: 1 },
  { label: "safety-levels", mode: "safety", pct: 1 },
  { label: "sample-result", mode: "sample", pct: 1 },
  { label: "honest-by-design", mode: "honest", pct: 1 },
  { label: "global", mode: "global", pct: 1 },
  { label: "final-cta", mode: "cta", pct: 1 },
];
const VIEWPORTS = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "mobile-360x800", width: 360, height: 800 },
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

function decodePng(buf) {
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks = [];

  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + len;
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 4;
  const stride = width * bpp;
  const pixels = Buffer.alloc(width * height * bpp);

  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  };

  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const outStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + 1 + x];
      const a = x >= bpp ? pixels[outStart + x - bpp] : 0;
      const b = y > 0 ? pixels[outStart - stride + x] : 0;
      const c = y > 0 && x >= bpp ? pixels[outStart - stride + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paeth(a, b, c)) & 0xff;
      pixels[outStart + x] = recon;
    }
  }

  return { width, height, bpp, pixels };
}

function parseRgba(str) {
  const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] !== undefined ? Number(m[4]) : 1,
  };
}

function relLum(r, g, b) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastRatio(rgbA, rgbB) {
  const l1 = relLum(rgbA.r, rgbA.g, rgbA.b);
  const l2 = relLum(rgbB.r, rgbB.g, rgbB.b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function composite(fg, bg) {
  return {
    r: fg.a * fg.r + (1 - fg.a) * bg.r,
    g: fg.a * fg.g + (1 - fg.a) * bg.g,
    b: fg.a * fg.b + (1 - fg.a) * bg.b,
  };
}

async function main() {
  const browserBin = findBrowserBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "glass-contrast-"));
  const port = 9555 + Math.floor(Math.random() * 200);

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
        mobile: vp.width < 768,
      });
      await new Promise((r) => setTimeout(r, 250));

      for (const theme of THEMES) {
        await client.send("Runtime.evaluate", {
          expression: `document.documentElement.setAttribute("data-theme", ${JSON.stringify(theme)})`,
        });

        for (const stop of SCROLL_STOPS) {
          await client.send("Runtime.evaluate", {
            expression: `(() => {
              const mode = ${JSON.stringify(stop.mode)};
              if (mode === "how") {
                const sec = document.getElementById("how-it-works");
                if (sec) {
                  const top = sec.getBoundingClientRect().top + window.scrollY;
                  const target = Math.max(0, top + sec.offsetHeight - window.innerHeight * 0.85);
                  window.scrollTo(0, Math.round(target));
                  return;
                }
              }
              if (mode === "safety") {
                const sec = document.getElementById("safety-levels");
                if (sec) {
                  const top = sec.getBoundingClientRect().top + window.scrollY;
                  const target = Math.max(0, top + sec.offsetHeight - window.innerHeight * 0.92);
                  window.scrollTo(0, Math.round(target));
                  return;
                }
              }
              if (mode === "sample") {
                const sec = document.getElementById("sample-result");
                if (sec) {
                  const aside = sec.querySelector("aside");
                  const rect = (aside || sec).getBoundingClientRect();
                  const target = Math.max(0, rect.top + window.scrollY - window.innerHeight * 0.25);
                  window.scrollTo(0, Math.round(target));
                  return;
                }
              }
              if (mode === "honest") {
                const sec = document.getElementById("honest-by-design");
                if (sec) {
                  const top = sec.getBoundingClientRect().top + window.scrollY;
                  const target = Math.max(0, top - 24);
                  window.scrollTo(0, Math.round(target));
                  return;
                }
              }
              if (mode === "global") {
                const sec = document.getElementById("global");
                if (sec) {
                  const top = sec.getBoundingClientRect().top + window.scrollY;
                  const target = Math.max(0, top - 24);
                  window.scrollTo(0, Math.round(target));
                  return;
                }
              }
              if (mode === "cta") {
                const sec = document.getElementById("final-cta");
                if (sec) {
                  const top = sec.getBoundingClientRect().top + window.scrollY;
                  const target = Math.max(0, top - 24);
                  window.scrollTo(0, Math.round(target));
                  return;
                }
              }
              const track = document.getElementById("top");
              const maxScroll = Math.max(0, (track ? track.offsetHeight : document.documentElement.scrollHeight) - window.innerHeight);
              window.scrollTo(0, Math.round(maxScroll * ${stop.pct}));
            })()`,
          });
          await new Promise((r) => setTimeout(r, 260));

          // Measure every text target inside visible glass containers in the viewport
          const infoRes = await client.send("Runtime.evaluate", {
            returnByValue: true,
            expression: `(() => {
              const scope = ${JSON.stringify(stop.mode)} === "cta"
                ? document.getElementById("final-cta")
                : ${JSON.stringify(stop.mode)} === "global"
                  ? document.getElementById("global")
                  : ${JSON.stringify(stop.mode)} === "honest"
                    ? document.getElementById("honest-by-design")
                    : ${JSON.stringify(stop.mode)} === "sample"
                      ? document.getElementById("sample-result")
                      : ${JSON.stringify(stop.mode)} === "safety"
                        ? document.getElementById("safety-levels")
                        : ${JSON.stringify(stop.mode)} === "how"
                          ? document.getElementById("how-it-works")
                          : document;
              const glassEls = Array.from((scope || document).querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick"));
              const targets = [];
              const vh = window.innerHeight;
              for (const gEl of glassEls) {
                const gRect = gEl.getBoundingClientRect();
                if (gRect.bottom <= 0 || gRect.top >= vh) continue;
                const gStyle = getComputedStyle(gEl);
                const tier = gEl.classList.contains("glass-clear") ? "glass-clear"
                  : gEl.classList.contains("glass-thick") ? "glass-thick"
                  : gEl.classList.contains("glass-thin") ? "glass-thin" : "glass";
                const textCandidates = gEl.querySelectorAll("h2, h3, span, a, p, button");
                for (const node of textCandidates) {
                  const cs = getComputedStyle(node);
                  let hasOpaqueOwner = false;
                  let cur = node;
                  while (cur && cur !== gEl) {
                    const bg = getComputedStyle(cur).backgroundColor;
                    if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
                      hasOpaqueOwner = true;
                      break;
                    }
                    cur = cur.parentElement;
                  }
                  if (hasOpaqueOwner) continue;
                  const rect = node.getBoundingClientRect();
                  if (rect.width === 0 || rect.height === 0) continue;
                  if (rect.bottom <= 0 || rect.top >= vh) continue;
                  const text = (node.textContent || "").trim();
                  if (!text) continue;
                  if (node.querySelector("h2, h3, span, a, p")) continue;
                  const fontSize = parseFloat(cs.fontSize);
                  const fontWeight = parseInt(cs.fontWeight, 10) || 400;
                  const isLargeBold = (fontSize >= 24) || (fontSize >= 18.67 && fontWeight >= 700);
                  targets.push({
                    tier,
                    label: text.slice(0, 28),
                    rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
                    textColor: cs.color,
                    glassBg: gStyle.backgroundColor,
                    minRequired: isLargeBold ? 3.0 : 4.5,
                  });
                }
              }
              return targets;
            })()`,
          });

          const targets = infoRes?.result?.value || [];

          // Hide glass elements so we sample the actual backdrop pixels behind them
          await client.send("Runtime.evaluate", {
            expression: `document.querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick").forEach((el) => { el.dataset.prevVis = el.style.visibility; el.style.visibility = "hidden"; })`,
          });
          const shot = await client.send("Page.captureScreenshot", { format: "png" });
          await client.send("Runtime.evaluate", {
            expression: `document.querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick").forEach((el) => { el.style.visibility = el.dataset.prevVis || ""; delete el.dataset.prevVis; })`,
          });

          const png = decodePng(Buffer.from(shot.data, "base64"));

          let stateMin = Infinity;
          for (const t of targets) {
            const textRgb = parseRgba(t.textColor);
            const glassRgb = parseRgba(t.glassBg);
            if (!textRgb || !glassRgb) continue;

            const x0 = Math.max(0, Math.floor(t.rect.left));
            const y0 = Math.max(0, Math.floor(t.rect.top));
            const x1 = Math.min(png.width - 1, Math.ceil(t.rect.left + t.rect.width));
            const y1 = Math.min(png.height - 1, Math.ceil(t.rect.top + t.rect.height));

            let worstRatio = Infinity;
            const stepX = Math.max(1, Math.floor((x1 - x0) / 16));
            const stepY = Math.max(1, Math.floor((y1 - y0) / 8));
            for (let y = y0; y <= y1; y += stepY) {
              for (let x = x0; x <= x1; x += stepX) {
                const idx = (y * png.width + x) * png.bpp;
                const bd = { r: png.pixels[idx], g: png.pixels[idx + 1], b: png.pixels[idx + 2] };
                const comp = composite(glassRgb, bd);
                const r = contrastRatio(textRgb, comp);
                if (r < worstRatio) worstRatio = r;
              }
            }
            if (worstRatio < stateMin) stateMin = worstRatio;
            if (worstRatio < t.minRequired) {
              failures++;
              console.error(
                `FAIL [${vp.name} | ${theme} | ${stop.label}] ${t.tier} "${t.label}": worst=${worstRatio.toFixed(2)} (needs ${t.minRequired})`
              );
            }
          }

          if (targets.length === 0) {
            failures++;
            console.error(`FAIL [${vp.name} | ${theme} | ${stop.label}]: No glass text targets found`);
          } else {
            console.log(
              `PASS [${vp.name} | ${theme} | ${stop.label.padEnd(12)}]: ${targets.length} glass text targets, min measured contrast = ${stateMin.toFixed(2)}:1`
            );
          }
        }
      }
    }
  } finally {
    try { client?.close(); } catch {}
    try { child.kill(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(`RESULT: ${failures === 0 ? "PASS (all measured backdrop contrast checks >= threshold)" : `FAIL (${failures} failing check(s))`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("FAIL:", err.message);
  process.exit(1);
});
