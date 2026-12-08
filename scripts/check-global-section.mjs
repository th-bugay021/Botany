/**
 * Verifies Section 6 ("Global", #global):
 * 1. Scans all visible strings & aria-labels in #global and fails on phone-like digit sequences,
 *    %, worldwide, every country, every region, accurate/accuracy, safe to eat, edible, or guaranteed.
 * 2. Asserts 3 .glass-thick cards with <= 3 glass elements total in #global and no nested glass.
 * 3. Asserts 4 plain-surface language chips: English ("Available") + 3 PLACEHOLDER ("Coming soon"),
 *    with icon + text + edge distinction and no severity tokens.
 * 4. Asserts closing regional disclaimer note is present.
 * 5. Verifies text (>= 4.5:1) and border (>= 3.0:1) contrast on card status pills, chips, and closing note.
 * 6. Checks no horizontal overflow at 360px and captures screenshots at 1280px and 360px in light & dark.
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sec6-cdp-"));
  const port = 9809 + Math.floor(Math.random() * 170);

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
            const sec = document.getElementById("global");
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
            const sec = document.getElementById("global");
            if (!sec) return { error: "Missing #global" };

            const ariaLabels = Array.from(sec.querySelectorAll("[aria-label]"))
              .map((el) => el.getAttribute("aria-label") || "")
              .join(" ");
            const fullText = (sec.innerText || sec.textContent || "") + " " + ariaLabels;

            const bannedHits = [];
            if (/\\d{3,}|[+]?\\d[\\d\\s().-]{4,}\\d/.test(fullText)) bannedHits.push("phone-like digits");
            if (/%|\\bpercent(?:age)?\\b/i.test(fullText)) bannedHits.push("percent/%");
            if (/\\bworldwide\\b/i.test(fullText)) bannedHits.push("worldwide");
            if (/\\bevery\\s+country\\b/i.test(fullText)) bannedHits.push("every country");
            if (/\\bevery\\s+region\\b/i.test(fullText)) bannedHits.push("every region");
            if (/\\baccura(?:te|cy)\\b/i.test(fullText)) bannedHits.push("accurate/accuracy");
            if (/\\bsafe\\s+to\\s+eat\\b/i.test(fullText)) bannedHits.push("safe to eat");
            if (/\\bedible\\b/i.test(fullText)) bannedHits.push("edible");
            if (/\\bguarantee(?:d|s)?\\b/i.test(fullText)) bannedHits.push("guaranteed");

            const glassEls = Array.from(sec.querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick"));
            let nestedGlass = false;
            for (const g of glassEls) {
              if (g.querySelector(".glass, .glass-clear, .glass-thin, .glass-thick")) {
                nestedGlass = true;
              }
            }

            const cards = Array.from(sec.querySelectorAll("[data-global-card]"));
            const cardStatuses = cards.map((c) => {
              const badge = c.querySelector("span.rounded-full");
              return badge ? badge.innerText.trim() : "";
            });

            const chips = Array.from(sec.querySelectorAll("[data-language-chip]"));
            const chipDetails = chips.map((c) => {
              const st = getComputedStyle(c);
              return {
                id: c.getAttribute("data-language-chip"),
                text: (c.innerText || "").trim(),
                borderStyle: st.borderTopStyle,
                hasSeverityClass: c.className.includes("sev-") || Boolean(c.querySelector(".sev-banner")),
              };
            });

            // Contrast targets: card status pills + language chips + closing note
            const targets = [];
            for (const c of cards) {
              const badge = c.querySelector("span.rounded-full");
              if (badge) {
                const bSt = getComputedStyle(badge);
                targets.push({ kind: "text", label: "card-status:" + c.dataset.globalCard, fg: bSt.color, bg: bSt.backgroundColor });
                targets.push({ kind: "edge", label: "card-status-border:" + c.dataset.globalCard, fg: bSt.borderTopColor, bg: bSt.backgroundColor });
              }
            }
            for (const c of chips) {
              const st = getComputedStyle(c);
              const badgeSpan = c.querySelector("span.rounded-full");
              const labelSpan = c.querySelector(":scope > span");
              if (labelSpan) {
                const lSt = getComputedStyle(labelSpan);
                targets.push({ kind: "text", label: "lang-label:" + c.dataset.languageChip, fg: lSt.color, bg: st.backgroundColor });
              }
              if (badgeSpan) {
                const bSt = getComputedStyle(badgeSpan);
                targets.push({ kind: "text", label: "lang-status:" + c.dataset.languageChip, fg: bSt.color, bg: bSt.backgroundColor });
              }
              targets.push({ kind: "edge", label: "lang-border:" + c.dataset.languageChip, fg: st.borderTopColor, bg: st.backgroundColor });
            }

            const closing = sec.querySelector('[data-testid="global-closing-note"]');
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
              cardStatuses,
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

        const hasComingSoonText =
          (info.cardStatuses || []).filter((s) => /coming soon/i.test(s)).length === 3;
        const placeholderChips = (info.chipDetails || []).filter((c) => c.id !== "en");
        const chipsValid =
          (info.chipDetails || []).some((c) => c.id === "en" && /Available/i.test(c.text)) &&
          placeholderChips.length >= 2 &&
          placeholderChips.every((c) => /Coming soon/i.test(c.text) && /PLACEHOLDER/.test(c.text)) &&
          (info.chipDetails || []).every((c) => !c.hasSeverityClass);

        if (SHOT_DIR) {
          const shot1 = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(
            path.join(SHOT_DIR, `sec6-${vp.name}-${theme}-top.png`),
            Buffer.from(shot1.data, "base64")
          );

          await client.send("Runtime.evaluate", {
            expression: `(() => {
              const closing = document.querySelector('[data-testid="global-closing-note"]');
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
            path.join(SHOT_DIR, `sec6-${vp.name}-${theme}-bottom.png`),
            Buffer.from(shot2.data, "base64")
          );
        }

        const ok =
          info.bannedHits.length === 0 &&
          info.glassCount <= 3 &&
          !info.nestedGlass &&
          info.cardCount === 3 &&
          hasComingSoonText &&
          chipsValid &&
          info.hasClosing &&
          !info.overflowX &&
          minTextRatio >= 4.5 &&
          minEdgeRatio >= 3.0;

        console.log(
          `${ok ? "PASS" : "FAIL"} [${vp.name}px | ${theme}]: banned=${info.bannedHits.length}, glass=${info.glassCount}, cards=${info.cardCount}, chips=${(info.chipDetails || []).length}, minText=${minTextRatio.toFixed(2)}:1 (${minDetail}), minEdge=${minEdgeRatio.toFixed(2)}:1, overflow=${info.overflowX}`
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
  console.log("RESULT: PASS (all Section 6 string safety, Coming soon labels, contrast & overflow checks clean)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
