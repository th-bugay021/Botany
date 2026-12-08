/**
 * Verifies Section 7 (Final CTA #final-cta and Footer #site-footer):
 * 1. Exact standing disclaimer visible without interaction, opaque, never inside glass.
 * 2. Zero phone numbers or percentages in Section 7 (#final-cta and #site-footer).
 * 3. Every <a> across the whole page resolves to a matching ID, plus lists all links & Legal placeholders.
 * 4. Correct landmarks: nav, main, footer; footer contains 0 glass elements.
 * 5. Dynamic copyright year + BRAND_NAME; Back to top and CTA/footer links >= 44px touch targets.
 * 6. Verifies text (>= 4.5:1) and border (>= 3.0:1) contrast on Section 7 surfaces in light and dark.
 * 7. Checks no 360px horizontal overflow and saves 1280px & 360px light/dark CTA and Footer screenshots.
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sec7-cdp-"));
  const port = 9839 + Math.floor(Math.random() * 140);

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
  let printedLinks = false;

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
            const cta = document.getElementById("final-cta");
            if (cta) {
              const top = cta.getBoundingClientRect().top + window.scrollY - 76;
              window.scrollTo(0, Math.max(0, Math.round(top)));
            }
          })()`,
        });
        await new Promise((r) => setTimeout(r, 380));

        if (SHOT_DIR) {
          const shotCta = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(
            path.join(SHOT_DIR, `sec7-${vp.name}-${theme}-cta.png`),
            Buffer.from(shotCta.data, "base64")
          );
        }

        await client.send("Runtime.evaluate", {
          expression: `(() => {
            window.scrollTo(0, document.documentElement.scrollHeight - window.innerHeight);
          })()`,
        });
        await new Promise((r) => setTimeout(r, 300));

        if (SHOT_DIR) {
          const shotFooter = await client.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(
            path.join(SHOT_DIR, `sec7-${vp.name}-${theme}-footer.png`),
            Buffer.from(shotFooter.data, "base64")
          );
        }

        const res = await client.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => {
            const cta = document.getElementById("final-cta");
            const footer = document.getElementById("site-footer");
            if (!cta || !footer) return { error: "Missing #final-cta or #site-footer" };

            const navLandmark = document.querySelector("nav");
            const mainLandmark = document.querySelector("main");
            const footerLandmark = document.querySelector("footer");
            const hasLandmarks = Boolean(navLandmark && mainLandmark && footerLandmark);

            const footerGlassCount = footer.querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick").length;
            const ctaPanel = cta.querySelector('[data-testid="final-cta-panel"]');
            const ctaNestedGlass = ctaPanel ? ctaPanel.querySelectorAll(".glass, .glass-clear, .glass-thin, .glass-thick").length : 1;

            const disc = footer.querySelector('[data-testid="footer-disclaimer"]');
            const discText = disc ? disc.innerText.trim() : "";
            const discStyle = disc ? getComputedStyle(disc) : null;
            const discRect = disc ? disc.getBoundingClientRect() : null;
            const discVisible = Boolean(disc && discStyle.display !== "none" && discStyle.visibility !== "hidden" && parseFloat(discStyle.opacity) === 1 && discRect.height > 0);
            const discInGlass = Boolean(disc && (disc.closest(".glass, .glass-clear, .glass-thin, .glass-thick") || (discStyle.backdropFilter && discStyle.backdropFilter !== "none")));

            const sectionText = (cta.innerText || "") + " " + (footer.innerText || "");
            const bannedHits = [];
            if (/\\d{3,}-\\d{3,}|[+]?\\d[\\d\\s().-]{6,}\\d/.test(sectionText)) bannedHits.push("phone-like digits");
            if (/%|\\bpercent(?:age)?\\b/i.test(sectionText)) bannedHits.push("percent/%");
            if (/\\b(?:accura\\w*|trusted\\s+by|safe\\s+to\\s+eat|edible|guarant\\w*)\\b/i.test(sectionText)) bannedHits.push("banned claim");

            // Touch targets check (>= 44px) for CTA buttons, footer links, back-to-top
            const smallTargets = [];
            const interactiveEls = [...cta.querySelectorAll("a, button"), ...footer.querySelectorAll("a, button")];
            for (const el of interactiveEls) {
              const r = el.getBoundingClientRect();
              if (r.height < 44 || r.width < 44) {
                smallTargets.push((el.innerText || "").trim() + ":" + Math.round(r.width) + "x" + Math.round(r.height));
              }
            }

            // Full page link audit
            const allLinks = Array.from(document.querySelectorAll("a")).map((a) => {
              const href = a.getAttribute("href") || "";
              const targetId = href.startsWith("#") ? href.slice(1) : null;
              const resolved = targetId ? Boolean(document.getElementById(targetId)) : href.length > 0;
              return { text: (a.innerText || "").trim().slice(0, 40), href, resolved };
            });
            const placeholders = Array.from(footer.querySelectorAll("[aria-disabled='true']")).map((el) => ({
              text: (el.innerText || "").replace(/\\s+/g, " ").trim(),
              ariaLabel: el.getAttribute("aria-label") || "",
            }));

            const copyrightText = (footer.querySelector('[data-testid="footer-copyright"]')?.innerText || "").trim();

            // Contrast checks for footer surfaces & links + opaque CTA buttons
            const targets = [];
            const fBg = getComputedStyle(footer).backgroundColor;
            if (disc) {
              const dBg = getComputedStyle(disc).backgroundColor;
              for (const p of disc.querySelectorAll("p")) {
                targets.push({ kind: "text", label: "footer-disclaimer", fg: getComputedStyle(p).color, bg: dBg });
              }
              targets.push({ kind: "edge", label: "footer-disclaimer-border", fg: getComputedStyle(disc).borderTopColor, bg: dBg });
            }
            for (const a of footer.querySelectorAll("a")) {
              const aSt = getComputedStyle(a);
              const bg = aSt.backgroundColor && aSt.backgroundColor !== "rgba(0, 0, 0, 0)" ? aSt.backgroundColor : fBg;
              targets.push({ kind: "text", label: "footer-link:" + (a.innerText || "").trim(), fg: aSt.color, bg });
            }
            for (const ph of footer.querySelectorAll("[aria-disabled='true']")) {
              const pSt = getComputedStyle(ph);
              targets.push({ kind: "text", label: "footer-placeholder:" + (ph.innerText || "").split("\\n")[0].trim(), fg: pSt.color, bg: fBg });
              const badge = ph.querySelector("span.rounded-full");
              if (badge) {
                const bSt = getComputedStyle(badge);
                targets.push({ kind: "text", label: "footer-badge", fg: bSt.color, bg: bSt.backgroundColor });
              }
            }
            const ctaSec = cta.querySelector("a.btn-secondary-solid");
            if (ctaSec) {
              const cSt = getComputedStyle(ctaSec);
              targets.push({ kind: "text", label: "cta-secondary", fg: cSt.color, bg: cSt.backgroundColor });
              targets.push({ kind: "edge", label: "cta-secondary-border", fg: cSt.borderTopColor, bg: cSt.backgroundColor });
            }
            const ctaPri = cta.querySelector("a.btn-primary");
            if (ctaPri) {
              const pSt = getComputedStyle(ctaPri);
              targets.push({ kind: "text", label: "cta-primary", fg: pSt.color, bg: pSt.backgroundColor });
            }

            const overflowX = document.documentElement.scrollWidth > window.innerWidth;

            return {
              hasLandmarks,
              footerGlassCount,
              ctaNestedGlass,
              discText,
              discVisible,
              discInGlass,
              bannedHits,
              smallTargets,
              allLinks,
              placeholders,
              copyrightText,
              overflowX,
              targets,
            };
          })()`,
        });

        const info = res.result.value;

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

        const expectedYear = String(new Date().getFullYear());
        const exactDisc = info.discText.includes(
          "Do not eat or use any plant based on this result. Confirm with a botanist, doctor or poison control service."
        );
        const allLinksResolve = (info.allLinks || []).every((l) => l.resolved);
        const hasCopyright = info.copyrightText.includes(expectedYear) && info.copyrightText.includes("Plant ID");

        const ok =
          info.hasLandmarks &&
          info.footerGlassCount === 0 &&
          info.ctaNestedGlass === 0 &&
          exactDisc &&
          info.discVisible &&
          !info.discInGlass &&
          info.bannedHits.length === 0 &&
          info.smallTargets.length === 0 &&
          allLinksResolve &&
          hasCopyright &&
          !info.overflowX &&
          minTextRatio >= 4.5 &&
          minEdgeRatio >= 3.0;

        console.log(
          `${ok ? "PASS" : "FAIL"} [${vp.name}px | ${theme}]: landmarks=${info.hasLandmarks}, exactDisc=${exactDisc}, discOpaque=${!info.discInGlass}, footerGlass=${info.footerGlassCount}, banned=${info.bannedHits.length}, linksOk=${allLinksResolve}, touchOk=${info.smallTargets.length === 0}, minText=${minTextRatio.toFixed(2)}:1 (${minDetail}), minEdge=${minEdgeRatio.toFixed(2)}:1, overflow=${info.overflowX}`
        );

        if (!printedLinks) {
          printedLinks = true;
          console.log("ALL_LINKS:", JSON.stringify(info.allLinks));
          console.log("PLACEHOLDERS:", JSON.stringify(info.placeholders));
        }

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
  console.log("RESULT: PASS (all Section 7 CTA, footer disclaimer, landmarks, links & contrast checks clean)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
