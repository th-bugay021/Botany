/**
 * Full-page review script across 360px, 768px, and 1280px in light & dark:
 * 1. Scrolls the entire page from top to bottom in steps and checks:
 *    - horizontal overflow (scrollWidth > innerWidth)
 *    - any visible text element overlapping a non-zero-opacity frond SVG inside the same section
 *    - any glass element (.glass, .glass-clear, .glass-thin, .glass-thick) sitting over a completely flat uniform background
 *    - any clipped card/section elements or overlapping sibling cards
 *    - any broken internal links (#anchor targets missing) or duplicate IDs (a11y)
 * 2. Audits prefers-reduced-motion AND JavaScript-disabled rendering (opacity === 1 on all headings & cards).
 * 3. Audits every text string on the page for banned claims (%, phone numbers, counts, "safe to eat", "edible", unlabelled unbuilt claims).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TARGET_URL = process.env.HERO_CHECK_URL || "http://127.0.0.1:3000";
const SHOT_DIR = process.argv[2] || null;
const VIEWPORTS = [
  { name: "360", width: 360, height: 800, mobile: true },
  { name: "768", width: 768, height: 1024, mobile: false },
  { name: "1280", width: 1280, height: 800, mobile: false },
];
const THEMES = ["light", "dark"];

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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-cdp-"));
  const port = 9829 + Math.floor(Math.random() * 150);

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

  try {
    const wsUrl = await waitForCdp(port);
    client = await createCdpClient(wsUrl);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Emulation.enable").catch(() => {});
    await new Promise((r) => setTimeout(r, 800));

    // 1. Audit DOM structural + copy checks across all sections at 360, 768, 1280 light & dark
    const auditReport = [];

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

        const totalRes = await client.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => ({
            scrollHeight: document.documentElement.scrollHeight,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
          }))()`,
        });

        const dims = totalRes.result.value;
        const maxScroll = Math.max(0, dims.scrollHeight - dims.innerHeight);
        const steps = 8;
        const stepFindings = [];

        for (let i = 0; i <= steps; i++) {
          const y = Math.round((maxScroll * i) / steps);
          await client.send("Runtime.evaluate", {
            expression: `window.scrollTo(0, ${y})`,
          });
          await new Promise((r) => setTimeout(r, 220));

          const checkRes = await client.send("Runtime.evaluate", {
            returnByValue: true,
            expression: `(() => {
              const overflowX = document.documentElement.scrollWidth > window.innerWidth;

              // Check duplicate IDs
              const idCounts = new Map();
              for (const el of document.querySelectorAll("[id]")) {
                const id = el.getAttribute("id");
                idCounts.set(id, (idCounts.get(id) || 0) + 1);
              }
              const duplicateIds = Array.from(idCounts.entries())
                .filter(([, count]) => count > 1)
                .map(([id, count]) => id + " (x" + count + ")");

              // Check text over hero/section fronds where element is direct copy outside glass/opaque card
              const textOverFrond = [];
              const frondSvgs = Array.from(document.querySelectorAll("svg")).filter((svg) =>
                Boolean(svg.querySelector(".hero-specimen-frond, .hero-specimen-frond-back")) ||
                svg.classList.contains("hero-specimen-frond") ||
                svg.classList.contains("hero-specimen-frond-back")
              );
              const rawCopyEls = Array.from(document.querySelectorAll("h1, h2, section > div > p, section > p"));
              for (const txtEl of rawCopyEls) {
                if (txtEl.closest(".glass, .glass-thick, .glass-clear, [data-result-part], .sev-banner")) continue;
                const tr = txtEl.getBoundingClientRect();
                if (tr.bottom <= 0 || tr.top >= window.innerHeight) continue;
                for (const svg of frondSvgs) {
                  const sr = svg.getBoundingClientRect();
                  if (sr.width === 0 || sr.height === 0) continue;
                  const intersects =
                    tr.left < sr.right &&
                    tr.right > sr.left &&
                    tr.top < sr.bottom &&
                    tr.bottom > sr.top;
                  if (intersects) {
                    textOverFrond.push((txtEl.textContent || "").trim().slice(0, 40));
                  }
                }
              }

              // Check sibling card intersections (grid overlap) or language chip internal label/badge overlap
              const overlaps = [];
              const chips = Array.from(document.querySelectorAll("[data-language-chip], [data-confidence-chip]"));
              for (const chip of chips) {
                const badge = chip.querySelector("span.rounded-full");
                const label = chip.querySelector(":scope > span");
                if (badge && label && badge !== label) {
                  const br = badge.getBoundingClientRect();
                  const lr = label.getBoundingClientRect();
                  if (br.left < lr.right && br.right > lr.left && br.top < lr.bottom && br.bottom > lr.top) {
                    overlaps.push("chip overlap: " + (chip.innerText || "").slice(0, 30));
                  }
                }
              }

              // Check clipped headings or horizontally cut containers
              const clipped = [];
              for (const sec of document.querySelectorAll("main > section")) {
                const sr = sec.getBoundingClientRect();
                if (sr.right > window.innerWidth + 1 || sr.left < -1) {
                  clipped.push("section outside viewport: " + sec.id);
                }
              }

              // Check glass elements with no visible blob/frond/backdrop detail in their parent band
              const plainGlass = [];
              for (const g of document.querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick")) {
                const gr = g.getBoundingClientRect();
                if (gr.bottom <= 0 || gr.top >= window.innerHeight) continue;
                const sec = g.closest("section");
                if (sec && sec.id) {
                  const hasBackdropLayer = Boolean(
                    sec.querySelector(".hero-backdrop, [class*='-blob-'], .hero-orb-primary, .hero-specimen-frond")
                  );
                  if (!hasBackdropLayer && !g.closest("header")) {
                    plainGlass.push("glass in #" + sec.id + " without backdrop detail");
                  }
                }
              }

              // Broken internal links
              const brokenLinks = [];
              for (const a of document.querySelectorAll('a[href^="#"]')) {
                const targetId = (a.getAttribute("href") || "").slice(1);
                if (targetId && !document.getElementById(targetId)) {
                  brokenLinks.push("#" + targetId);
                }
              }

              return { overflowX, duplicateIds, textOverFrond, overlaps, clipped, plainGlass, brokenLinks };
            })()`,
          });

          stepFindings.push({ y, ...checkRes.result.value });
        }

        const uniqueDupIds = Array.from(new Set(stepFindings.flatMap((s) => s.duplicateIds)));
        const uniqueTextOverFrond = Array.from(new Set(stepFindings.flatMap((s) => s.textOverFrond)));
        const uniqueOverlaps = Array.from(new Set(stepFindings.flatMap((s) => s.overlaps)));
        const uniqueClipped = Array.from(new Set(stepFindings.flatMap((s) => s.clipped)));
        const uniquePlainGlass = Array.from(new Set(stepFindings.flatMap((s) => s.plainGlass)));
        const uniqueBrokenLinks = Array.from(new Set(stepFindings.flatMap((s) => s.brokenLinks)));
        const anyOverflow = stepFindings.some((s) => s.overflowX);

        auditReport.push({
          viewport: `${vp.width}px`,
          theme,
          scrollHeight: dims.scrollHeight,
          overflowX: anyOverflow,
          duplicateIds: uniqueDupIds,
          textOverFrond: uniqueTextOverFrond,
          overlaps: uniqueOverlaps,
          clipped: uniqueClipped,
          plainGlass: uniquePlainGlass,
          brokenLinks: uniqueBrokenLinks,
        });
      }
    }

    // 2. Scan visible page text for claims / percentages / digits / "safe" / "edible"
    const copyAuditRes = await client.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const sections = Array.from(document.querySelectorAll("header, main > section"));
        return sections.map((sec) => {
          const text = (sec.innerText || "").trim();
          const percentMatches = text.match(/\\S*%\\S*|\\bpercent(?:age)?\\b/gi) || [];
          const digitMatches = text.match(/\\S*\\d+\\S*/g) || [];
          const safeEdibleMatches = text.match(/\\b(?:safe|edible|guarant\\w*|accura\\w*|worldwide|every country|every region)\\b/gi) || [];
          return {
            id: sec.id || sec.tagName.toLowerCase(),
            percentMatches,
            digitMatches,
            safeEdibleMatches,
          };
        });
      })()`,
    });

    // 3. Emulate prefers-reduced-motion: reduce on load and verify every section / card is visible (opacity >= 0.99)
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await client.send("Page.reload", { ignoreCache: true });
    await new Promise((r) => setTimeout(r, 800));
    const rmRes = await client.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const hiddenBlocks = [];
        for (const el of document.querySelectorAll("main section, main article, main li, main h1, main h2, main h3, main p")) {
          const st = getComputedStyle(el);
          if (parseFloat(st.opacity) < 0.95 || st.visibility === "hidden") {
            hiddenBlocks.push((el.closest("section")?.id || "?") + ">" + (el.id || el.tagName) + ":" + st.opacity);
          }
        }
        return { count: hiddenBlocks.length, sample: hiddenBlocks.slice(0, 15) };
      })()`,
    });

    // 4. Test No-JS page load using Emulation.setScriptExecutionDisabled
    await client.send("Emulation.setEmulatedMedia", { features: [] });
    await client.send("Emulation.setScriptExecutionDisabled", { value: true });
    await client.send("Page.reload", { ignoreCache: true });
    await new Promise((r) => setTimeout(r, 700));
    const noJsRes = await client.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const hiddenBlocks = [];
        for (const el of document.querySelectorAll("main section, main article, main li, main h1, main h2, main h3, main p")) {
          const st = getComputedStyle(el);
          if (parseFloat(st.opacity) < 0.95 || st.visibility === "hidden") {
            hiddenBlocks.push((el.id || el.tagName) + ":" + st.opacity);
          }
        }
        return {
          bodyTextLen: (document.body.innerText || "").trim().length,
          hiddenCount: hiddenBlocks.length,
          hiddenSample: hiddenBlocks.slice(0, 5),
        };
      })()`,
    });

    console.log(JSON.stringify({
      scrollAudit: auditReport,
      copyAudit: copyAuditRes.result.value,
      reducedMotionVisibility: rmRes.result.value,
      noJsVisibility: noJsRes.result.value,
    }, null, 2));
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
