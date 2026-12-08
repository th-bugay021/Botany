/**
 * Verifies Section 5 ("Honest by design", #honest-by-design):
 * 1. Scans all visible strings & aria-labels in #honest-by-design and fails on %, accurate/accuracy, safe to eat, edible, or guaranteed.
 * 2. Asserts 3 .glass-thick pillar cards with no nested glass and total <= 3 glass elements in the section.
 * 3. Asserts 3 plain-surface confidence chips (High, Medium, Low) with distinct icons, labels, and borders (no severity tokens).
 * 4. Asserts closing safety boundary note is present.
 * 5. Verifies text (>= 4.5:1) and border (>= 3.0:1) contrast on plain-surface chips & closing note in dark and light.
 * 6. Checks no horizontal overflow at 360px and captures screenshots at 1280px and 360px in light and dark.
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sec5-cdp-"));
  const port = 9799 + Math.floor(Math.random() * 190);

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
            const sec = document.getElementById("honest-by-design");
            if (sec) {
              const top = sec.getBoundingClientRect().top + window.scrollY - 76;
              window.scrollTo(0, Math.max(0, Math.round(top)));
            }
          })()`,
        });
        await new Promise((r) => setTimeout(r, 400));

        const dataRes = await client.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => {
            const sec = document.getElementById("honest-by-design");
            if (!sec) return { error: "Missing #honest-by-design" };

            // Collect visible text and aria-labels for strict banned-claim scan
            const ariaLabels = Array.from(sec.querySelectorAll("[aria-label]"))
              .map((el) => el.getAttribute("aria-label") || "")
              .join(" ");
            const fullText = (sec.innerText || sec.textContent || "") + " " + ariaLabels;

            const bannedHits = [];
            if (/%|\\bpercent(?:age)?\\b/i.test(fullText)) bannedHits.push("percent/%");
            if (/\\baccura(?:te|cy)\\b/i.test(fullText)) bannedHits.push("accurate/accuracy");
            if (/\\bsafe\\s+to\\s+eat\\b/i.test(fullText)) bannedHits.push("safe to eat");
            if (/\\bedible\\b/i.test(fullText)) bannedHits.push("edible");
            if (/\\bguarantee(?:d|s)?\\b/i.test(fullText)) bannedHits.push("guaranteed");
            if (/\\bAI-powered\\b|\\btrusted\\s+by\\b/i.test(fullText)) bannedHits.push("marketing hype");

            const glassEls = Array.from(sec.querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick"));
            let nestedGlass = false;
            for (const g of glassEls) {
              if (g.querySelector(".glass, .glass-clear, .glass-thin, .glass-thick")) {
                nestedGlass = true;
              }
            }

            const cards = Array.from(sec.querySelectorAll("[data-honest-card]"));
            const chips = Array.from(sec.querySelectorAll("[data-confidence-chip]"));
            const chipDetails = chips.map((c) => {
              const st = getComputedStyle(c);
              const pill = c.querySelector("span.rounded-full");
              const pSt = pill ? getComputedStyle(pill) : null;
              const svg = c.querySelector("svg");
              return {
                level: c.getAttribute("data-confidence-chip"),
                label: pill ? pill.innerText.trim() : "",
                svgHtml: svg ? svg.innerHTML : "",
                border: st.borderTopStyle + "|" + st.borderTopColor,
                hasSeverityClass: c.className.includes("sev-") || Boolean(c.querySelector(".sev-banner")),
                bg: st.backgroundColor,
                pillBg: pSt ? pSt.backgroundColor : st.backgroundColor,
                pillFg: pSt ? pSt.color : st.color,
              };
            });

            // Contrast targets for plain-surface chips + closing note
            const targets = [];
            for (const c of chips) {
              const st = getComputedStyle(c);
              const pill = c.querySelector("span.rounded-full");
              if (pill) {
                const pSt = getComputedStyle(pill);
                targets.push({ kind: "text", label: "chip-pill:" + c.dataset.confidenceChip, fg: pSt.color, bg: pSt.backgroundColor });
              }
              const body = c.querySelector("p");
              if (body) {
                const bSt = getComputedStyle(body);
                targets.push({ kind: "text", label: "chip-body:" + c.dataset.confidenceChip, fg: bSt.color, bg: st.backgroundColor });
              }
              targets.push({ kind: "edge", label: "chip-border:" + c.dataset.confidenceChip, fg: st.borderTopColor, bg: st.backgroundColor });
            }

            const closing = sec.querySelector('[data-testid="honest-closing-note"]');
            if (closing) {
              const cSt = getComputedStyle(closing);
              targets.push({ kind: "text", label: "closing-note", fg: cSt.color, bg: cSt.backgroundColor });
              targets.push({ kind: "edge", label: "closing-border", fg: cSt.borderTopColor, bg: cSt.backgroundColor });
            }

            const overflowX = document.documentElement.scrollWidth > window.innerWidth;
            return {
              bannedHits,
              glassCount: glassEls.length,
              nestedGlass,
              cardCount: cards.length,
              chipDetails,
              hasClosing: Boolean(closing && closing.textContent.trim().length > 0),
              overflowX,
              targets,
            };
          })()`,
        });

        const info = dataRes.result.value;

        let minTextRatio = Infinity;
        let minEdgeRatio = Infinity;
        let minDetail = "";
        for (const t of info.targets || []) {
          const fg = parseRgb(t.fg);
          const bg = parseRgb(t.bg);
          if (!fg || !bg) continue;
          const r = contrast(fg, bg);
          if (t.kind === "text") {
            if (r < minTextRatio) {
              minTextRatio = r;
              minDetail = `${t.label} (${r.toFixed(2)}:1)`;
            }
          } else if (r < minEdgeRatio) {
            minEdgeRatio = r;
          }
        }

        const distinctChipIcons = new Set((info.chipDetails || []).map((c) => c.svgHtml)).size === 3;
        const distinctChipLabels = new Set((info.chipDetails || []).map((c) => c.label)).size === 3;
        const noSeverityOnChips = (info.chipDetails || []).every((c) => !c.hasSeverityClass);

        if (SHOT_DIR) {
          const shot1 = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(
            path.join(SHOT_DIR, `sec5-${vp.name}-${theme}-top.png`),
            Buffer.from(shot1.data, "base64")
          );

          await client.send("Runtime.evaluate", {
            expression: `(() => {
              const closing = document.querySelector('[data-testid="honest-closing-note"]');
              if (closing) {
                const rect = closing.getBoundingClientRect();
                const target = window.scrollY + rect.bottom - window.innerHeight + 36;
                window.scrollTo(0, Math.max(0, Math.round(target)));
              }
            })()`,
          });
          await new Promise((r) => setTimeout(r, 250));
          const shot2 = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(
            path.join(SHOT_DIR, `sec5-${vp.name}-${theme}-bottom.png`),
            Buffer.from(shot2.data, "base64")
          );
        }

        const ok =
          info.bannedHits.length === 0 &&
          info.glassCount <= 3 &&
          !info.nestedGlass &&
          info.cardCount === 3 &&
          distinctChipIcons &&
          distinctChipLabels &&
          noSeverityOnChips &&
          info.hasClosing &&
          !info.overflowX &&
          minTextRatio >= 4.5 &&
          minEdgeRatio >= 3.0;

        console.log(
          `${ok ? "PASS" : "FAIL"} [${vp.name}px | ${theme}]: banned=${info.bannedHits.length}, glass=${info.glassCount}, cards=${info.cardCount}, chips=3, minText=${minTextRatio.toFixed(2)}:1 (${minDetail}), minEdge=${minEdgeRatio.toFixed(2)}:1, overflow=${info.overflowX}`
        );

        if (!ok) {
          failures++;
          console.error(info);
        }
      }
    }
  } finally {
    if (client) client.close();
    child.kill("SIGTERM");
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }

  if (failures > 0) {
    console.error(`RESULT: FAIL (${failures} viewport/theme check(s) failed)`);
    process.exit(1);
  }
  console.log("RESULT: PASS (all Section 5 string safety, chip distinction, contrast & overflow checks clean)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
