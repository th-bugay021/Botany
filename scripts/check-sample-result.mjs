/**
 * Verifies Section 4 ("Sample result", #sample-result):
 * 1. SeverityBanner (caution) is the very first element in [data-testid="sample-result-card"].
 * 2. Exact 7-part card order: banner, identity, emergency, lookalike, effects, sources, disclaimer.
 * 3. Sample + UNVERIFIED badge is present; standing disclaimer is present with exact text.
 * 4. No percentage (%) appears anywhere in the card text; no safe/edible claims.
 * 5. No glass classes or backdrop-filter on SeverityBanner, emergency, or disclaimer; no nested glass.
 * 6. Expandable Sources button is >= 44px, starts collapsed, expands cleanly, and updates aria-expanded.
 * 7. Verifies text (>= 4.5:1) and border/icon (>= 3.0:1) contrast on card parts in dark and light.
 * 8. Checks no horizontal overflow at 360px and saves collapsed & expanded screenshots at 1280px and 360px.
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

async function runChecks(client) {
  const res = await client.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const sec = document.getElementById("sample-result");
      const card = sec ? sec.querySelector('[data-testid="sample-result-card"]') : null;
      if (!sec || !card) return { error: "Missing #sample-result or card" };

      const children = Array.from(card.children);
      const firstIsCautionBanner = Boolean(
        card.firstElementChild &&
        card.firstElementChild.classList.contains("sev-banner") &&
        card.firstElementChild.getAttribute("data-severity") === "caution"
      );

      const order = children.map((el) =>
        el.getAttribute("data-result-part") || (el.classList.contains("sev-banner") ? "severity" : "other")
      );

      const badge = card.querySelector('[data-testid="sample-badge"]');
      const badgeText = badge ? badge.textContent.trim() : "";

      const disclaimer = card.querySelector('[data-testid="sample-disclaimer"]');
      const disclaimerText = disclaimer ? disclaimer.textContent.trim() : "";

      const fullCardText = card.textContent || "";
      const hasPercent = /%|\\bpercent\\b/i.test(fullCardText);
      const hasUnsafeClaim = /\\bsafe\\s+to\\s+eat\\b|\\bedible\\b/i.test(fullCardText);

      // Glass misuse checks
      const forbiddenGlassSelectors = [
        ".sev-banner",
        '[data-result-part="emergency"]',
        '[data-result-part="disclaimer"]',
      ];
      const glassViolations = [];
      for (const sel of forbiddenGlassSelectors) {
        const el = card.querySelector(sel);
        if (!el) continue;
        const st = getComputedStyle(el);
        const bf = st.backdropFilter || st.webkitBackdropFilter || "none";
        if (
          el.classList.contains("glass") ||
          el.classList.contains("glass-thin") ||
          el.classList.contains("glass-thick") ||
          el.classList.contains("glass-clear") ||
          (bf && bf !== "none")
        ) {
          glassViolations.push(sel + " has glass/blur: " + bf);
        }
      }
      const nestedGlassCount = card.querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick").length;

      // Sources state + touch target check
      const sourcesBtn = card.querySelector('[data-testid="sample-sources-toggle"]');
      const sourcesPanel = card.querySelector('[data-testid="sample-sources-panel"]');
      const sourcesRect = sourcesBtn ? sourcesBtn.getBoundingClientRect() : null;

      // Color contrast checks across opaque card sub-panels (banner, identity, emergency, lookalike, effects, sources, disclaimer)
      const contrastTargets = [];
      const inspectNodes = [
        card.firstElementChild,
        card.querySelector('[data-result-part="identity"]'),
        card.querySelector('[data-result-part="emergency"]'),
        card.querySelector('[data-result-part="lookalike"]'),
        card.querySelector('[data-result-part="effects"]'),
        card.querySelector('[data-result-part="sources"]'),
        card.querySelector('[data-result-part="disclaimer"]'),
      ].filter(Boolean);

      for (const block of inspectNodes) {
        const bStyle = getComputedStyle(block);
        const bg = bStyle.backgroundColor;
        const border = bStyle.borderTopColor || bStyle.borderColor;
        const partName = block.getAttribute("data-result-part") || block.getAttribute("data-severity") || "part";

        // Check primary text & muted text inside block (excluding pills that supply their own bg)
        const textNodes = block.querySelectorAll("strong, h3, p, li, button, span.sev-banner__detail");
        for (const tn of textNodes) {
          if (tn.closest('[hidden]')) continue;
          // Find nearest non-transparent background
          let bgOwner = tn;
          let effBg = "rgba(0, 0, 0, 0)";
          while (bgOwner && bgOwner !== card.parentElement) {
            const c = getComputedStyle(bgOwner).backgroundColor;
            if (c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent") {
              effBg = c;
              break;
            }
            bgOwner = bgOwner.parentElement;
          }
          contrastTargets.push({
            kind: "text",
            label: partName + ":" + tn.tagName.toLowerCase(),
            fg: getComputedStyle(tn).color,
            bg: effBg,
          });
        }

        contrastTargets.push({
          kind: "edge",
          label: partName + ":border",
          fg: border,
          bg,
        });
      }

      const overflowX = document.documentElement.scrollWidth > window.innerWidth;

      return {
        firstIsCautionBanner,
        order,
        badgeText,
        disclaimerText,
        hasPercent,
        hasUnsafeClaim,
        glassViolations,
        nestedGlassCount,
        sourcesExpanded: sourcesBtn ? sourcesBtn.getAttribute("aria-expanded") : null,
        sourcesPanelHidden: sourcesPanel ? Boolean(sourcesPanel.hidden) : null,
        sourcesHeight: sourcesRect ? Math.round(sourcesRect.height) : 0,
        sourcesWidth: sourcesRect ? Math.round(sourcesRect.width) : 0,
        overflowX,
        contrastTargets,
      };
    })()`,
  });
  return res.result.value;
}

async function main() {
  const browserBin = findBrowserBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sec4-cdp-"));
  const port = 9788 + Math.floor(Math.random() * 200);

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

        // Ensure Sources starts collapsed on each theme pass
        await client.send("Runtime.evaluate", {
          expression: `(() => {
            const btn = document.querySelector('[data-testid="sample-sources-toggle"]');
            if (btn && btn.getAttribute("aria-expanded") === "true") btn.click();
            const sec = document.getElementById("sample-result");
            if (sec) {
              const top = sec.getBoundingClientRect().top + window.scrollY - 76;
              window.scrollTo(0, Math.max(0, Math.round(top)));
            }
          })()`,
        });
        await new Promise((r) => setTimeout(r, 400));

        const collapsed = await runChecks(client);

        let minTextRatio = Infinity;
        let minEdgeRatio = Infinity;
        let minDetail = "";

        for (const t of collapsed.contrastTargets || []) {
          const fg = parseRgb(t.fg);
          const bg = parseRgb(t.bg);
          if (!fg || !bg) continue;
          const r = contrast(fg, bg);
          if (t.kind === "text") {
            if (r < minTextRatio) {
              minTextRatio = r;
              minDetail = `${t.label} (${r.toFixed(2)}:1)`;
            }
          } else {
            if (r < minEdgeRatio) {
              minEdgeRatio = r;
            }
          }
        }

        const expectedOrder = ["severity", "identity", "emergency", "lookalike", "effects", "sources", "disclaimer"];
        const orderMatches = JSON.stringify(collapsed.order) === JSON.stringify(expectedOrder);
        const hasSampleAndUnverified =
          collapsed.badgeText.includes("Sample") && collapsed.badgeText.includes("UNVERIFIED");
        const hasExactDisclaimer = collapsed.disclaimerText.includes(
          "Do not eat or use any plant based on this result. Confirm with a botanist, doctor or poison control service."
        );

        // Save collapsed screenshot
        if (SHOT_DIR) {
          const shot = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(
            path.join(SHOT_DIR, `sec4-${vp.name}-${theme}-collapsed.png`),
            Buffer.from(shot.data, "base64")
          );
        }

        // Toggle Sources via keyboard Enter after focusing button, and check expanded state
        await client.send("Runtime.evaluate", {
          expression: `(() => {
            const btn = document.querySelector('[data-testid="sample-sources-toggle"]');
            if (btn) {
              btn.scrollIntoView({ block: "center" });
              btn.focus();
              btn.click();
            }
          })()`,
        });
        await new Promise((r) => setTimeout(r, 300));

        const expanded = await runChecks(client);
        for (const t of expanded.contrastTargets || []) {
          const fg = parseRgb(t.fg);
          const bg = parseRgb(t.bg);
          if (!fg || !bg) continue;
          const r = contrast(fg, bg);
          if (t.kind === "text" && r < minTextRatio) {
            minTextRatio = r;
            minDetail = `${t.label} expanded (${r.toFixed(2)}:1)`;
          }
        }

        if (SHOT_DIR) {
          await client.send("Runtime.evaluate", {
            expression: `(() => {
              const disc = document.querySelector('[data-testid="sample-disclaimer"]');
              if (disc) {
                const rect = disc.getBoundingClientRect();
                const target = window.scrollY + rect.bottom - window.innerHeight + 36;
                window.scrollTo(0, Math.max(0, Math.round(target)));
              }
            })()`,
          });
          await new Promise((r) => setTimeout(r, 250));
          const shot2 = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(
            path.join(SHOT_DIR, `sec4-${vp.name}-${theme}-expanded.png`),
            Buffer.from(shot2.data, "base64")
          );
        }

        const ok =
          collapsed.firstIsCautionBanner &&
          orderMatches &&
          hasSampleAndUnverified &&
          hasExactDisclaimer &&
          !collapsed.hasPercent &&
          !collapsed.hasUnsafeClaim &&
          collapsed.glassViolations.length === 0 &&
          collapsed.nestedGlassCount === 0 &&
          collapsed.sourcesExpanded === "false" &&
          collapsed.sourcesPanelHidden === true &&
          collapsed.sourcesHeight >= 44 &&
          collapsed.sourcesWidth >= 44 &&
          expanded.sourcesExpanded === "true" &&
          expanded.sourcesPanelHidden === false &&
          !collapsed.overflowX &&
          !expanded.overflowX &&
          minTextRatio >= 4.5 &&
          minEdgeRatio >= 3.0;

        console.log(
          `${ok ? "PASS" : "FAIL"} [${vp.name}px | ${theme}]: firstBanner=${collapsed.firstIsCautionBanner}, order=${orderMatches}, sampleBadge=${hasSampleAndUnverified}, noPercent=${!collapsed.hasPercent}, sources=${collapsed.sourcesExpanded}->${expanded.sourcesExpanded}, minText=${minTextRatio.toFixed(2)}:1 (${minDetail}), minEdge=${minEdgeRatio.toFixed(2)}:1, overflow=${collapsed.overflowX || expanded.overflowX}`
        );

        if (!ok) {
          failures++;
          console.error({
            order: collapsed.order,
            glassViolations: collapsed.glassViolations,
            nestedGlassCount: collapsed.nestedGlassCount,
            sourcesHeight: collapsed.sourcesHeight,
          });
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
  console.log("RESULT: PASS (all Section 4 banner, badge, disclaimer, contrast, sources & overflow checks clean)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
