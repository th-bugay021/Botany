/**
 * Verifies Section 2 ("How it works") layout, glass nesting, fixed frond sizes, 360px overflow,
 * and captures screenshots at the moments Step 1, Step 2, and Step 3 are revealed at 360px and 1280px (light + dark).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TARGET_URL = process.env.HERO_CHECK_URL || "http://127.0.0.1:3000";
const SHOT_DIR = process.argv[2] || null;
const VIEWPORTS = [
  { name: "1280", width: 1280, height: 800, mobile: false, expectedFrondW: 176 },
  { name: "360", width: 360, height: 800, mobile: true, expectedFrondW: 132 },
];
const THEMES = ["dark", "light"];
// Scroll progress checkpoints within #how-it-works ScrollTrigger ("top 82%" -> "bottom 88%")
const STEP_PROGRESS = [
  { label: "step1", t: 0.34 },
  { label: "step2", t: 0.64 },
  { label: "step3", t: 1.0 },
];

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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sec2-cdp-"));
  const port = 9666 + Math.floor(Math.random() * 200);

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

        for (const sp of STEP_PROGRESS) {
          await client.send("Runtime.evaluate", {
            expression: `(() => {
              const sec = document.getElementById("how-it-works");
              if (!sec) return;
              const secTop = sec.getBoundingClientRect().top + window.scrollY;
              const startY = secTop - window.innerHeight * 0.82;
              const endY = secTop + sec.offsetHeight - window.innerHeight * 0.88;
              const y = Math.round(startY + (endY - startY) * ${sp.t});
              window.scrollTo(0, Math.max(0, y));
            })()`,
          });
          await new Promise((r) => setTimeout(r, 550));

          const evalRes = await client.send("Runtime.evaluate", {
            returnByValue: true,
            expression: `(() => {
              const sec = document.getElementById("how-it-works");
              if (!sec) return { error: "Missing #how-it-works" };
              const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth;
              const steps = Array.from(sec.querySelectorAll("ol > li"));
              const opacities = steps.map((li) => parseFloat(getComputedStyle(li).opacity));
              const nestedGlass = Array.from(sec.querySelectorAll(".glass, .glass-clear, .glass-thick, .glass-thin"))
                .filter((el) => Boolean(el.querySelector(".glass, .glass-clear, .glass-thick, .glass-thin"))).length;
              const fronds = Array.from(sec.querySelectorAll("svg[viewBox='0 0 176 84']")).map((s) => Math.round(s.getBoundingClientRect().width));
              return {
                overflowX,
                stepCount: steps.length,
                opacities,
                nestedGlass,
                fronds,
              };
            })()`,
          });

          const data = evalRes?.result?.value;
          const idx = STEP_PROGRESS.indexOf(sp);
          const stepOpacity = data?.opacities?.[idx] ?? 0;

          if (!data || data.error || data.overflowX || data.stepCount !== 3 || data.nestedGlass > 0 || stepOpacity < 0.85 || data.fronds.some((w) => Math.abs(w - vp.expectedFrondW) > 2)) {
            failures++;
            console.error(`FAIL [${vp.name} | ${theme} | ${sp.label}]`, JSON.stringify(data));
          } else {
            console.log(
              `PASS [${vp.name.padEnd(4)} | ${theme.padEnd(5)} | ${sp.label}]: opacities=${data.opacities.map((o) => o.toFixed(2)).join(",")}, frondW=${data.fronds.join(",")}px, nestedGlass=0, overflowX=false`
            );
          }

          if (SHOT_DIR) {
            const shot = await client.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(SHOT_DIR, `sec2-${vp.name}-${theme}-${sp.label}.png`), Buffer.from(shot.data, "base64"));
          }
        }
      }
    }
  } finally {
    try { client?.close(); } catch {}
    try { child.kill(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(`RESULT: ${failures === 0 ? "PASS (all Section 2 states clean)" : `FAIL (${failures} failing state(s))`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("FAIL:", err.message);
  process.exit(1);
});
