// PR-screenshot harness (see CLAUDE.md "Screenshots for PRs"). Serves the
// exported web build (`bunx expo export --platform web` first), drives it in
// headless Chromium, seeds demo data through the real Settings import, and
// writes phone-sized screenshots to docs/screenshots/ named
// `<date>-<short-sha>-<label>.png` — unique per capture, so PR image links
// never silently show a newer version.
//
//   cd app && bunx expo export --platform web && bun scripts/screenshots/capture.ts
//
// THEME=depth (or console, …) switches to that look through Settings after
// seeding and captures a shorter tour of it instead, labels suffixed with
// the theme.
import { chromium } from "playwright-core";

import { generateDemoExport } from "./demoData";

const appRoot = `${import.meta.dir}/../..`;
const outDir = process.env.OUT_DIR ?? `${appRoot}/../docs/screenshots`;
const chromiumPath = process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium"; // remote container
const sha = (
  await Bun.$`git rev-parse --short HEAD`.cwd(appRoot).text()
).trim();
const date = new Date().toISOString().slice(0, 10);
const theme = process.env.THEME;
const name = (label: string) =>
  `${outDir}/${date}-${sha}-${label}${theme ? `-${theme}` : ""}.png`;

// The web build needs cross-origin isolation: expo-sqlite's sync API runs on
// SharedArrayBuffer.
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const url = new URL(req.url);
    const file = Bun.file(
      `${appRoot}/dist${url.pathname === "/" ? "/index.html" : url.pathname}`,
    );
    if (!(await file.exists())) {
      return new Response("not found", { status: 404 });
    }
    return new Response(file, {
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp",
      },
    });
  },
});

const browser = await chromium.launch({
  executablePath: chromiumPath,
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true, // the chart pinch below is dispatched as real touches
});
const cdp = await page.context().newCDPSession(page);

/** Two-finger horizontal pinch-out centered on `locator`, as touch events
 * (Playwright has no pinch primitive), so the shot exercises the charts'
 * real gesture path rather than the web-only wheel fallback. */
async function pinchOut(locator: import("playwright-core").Locator) {
  const box = (await locator.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const touches = (d: number) => ({
    touchPoints: [
      { x: cx - d, y: cy, id: 0 },
      { x: cx + d, y: cy, id: 1 },
    ],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    ...touches(20),
  });
  for (let d = 30; d <= 120; d += 10) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      ...touches(d),
    });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}
// expo-sqlite's sync channel gives up after 1e6 Atomics.pause() spins, which
// a slow container burns through mid-import ("Sync operation timeout").
// Without Atomics.pause it falls back to a 1e9 plain-spin bound.
await page.addInitScript(() => {
  delete (Atomics as { pause?: unknown }).pause;
});
// Fake clock (runs in real time until paused) so animations can be stepped
// frame-accurately below; screenshots are too slow to catch them otherwise.
await page.clock.install();
page.on("pageerror", (err) => console.error("page error:", err.message));

await page.goto(`http://127.0.0.1:${server.port}/`);
await page.getByText("Log Symptom").waitFor({ timeout: 20_000 });

// Seed through the real import flow so screenshots show real store reads.
await page.getByRole("button", { name: "Settings" }).click();
const chooserPromise = page.waitForEvent("filechooser");
await page.getByText("Import JSON data").click();
await (
  await chooserPromise
).setFiles({
  name: "demo-export.json",
  mimeType: "application/json",
  buffer: Buffer.from(generateDemoExport()),
});
await page.getByText(/Imported \d+ entries/).waitFor({ timeout: 20_000 });
await page.getByText("Done").click();

await page.getByText("Mood").first().waitFor();
if (theme) {
  await themeTour(theme);
  await browser.close();
  server.stop();
  console.log(`wrote ${date}-${sha}-*-${theme}.png to ${outDir}`);
  process.exit(0);
}
await page.waitForTimeout(500);
await page.screenshot({ path: name("main") });

await page.getByText("Stress", { exact: true }).first().click();
await page.getByText("Save", { exact: true }).waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: name("log-stress") });
await page.getByText("Cancel").click();
await page.getByText("Log Symptom").waitFor();

await page.getByText("Dishes").click();
await page
  .getByPlaceholder("Comment (optional)")
  .fill("Listened to a podcast, barely noticed doing them.");
await page.waitForTimeout(400);
await page.screenshot({ path: name("log-event") });
await page.getByText("Cancel").click();
await page.getByText("Log Symptom").waitFor();

await page.getByText("Weight").click();
await page.getByPlaceholder("0").fill("72.4");
await page.waitForTimeout(400);
await page.screenshot({ path: name("log-numeric") });
await page.getByText("Cancel").click();
await page.getByText("Log Symptom").waitFor();

await page.getByText("Quick Note").click();
await page.getByPlaceholder("What happened?").waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: name("log-note") });
await page.getByText("Cancel").click();
await page.getByText("Log Symptom").waitFor();

await page.getByRole("button", { name: "Settings" }).click();
await page.getByText("Export data as JSON").waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: name("settings") });
await page.getByText("Send error reports").scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
await page.screenshot({ path: name("settings-error-reports") });
await page.getByText("Add custom item…").click();
await page.getByText("New Custom Item").waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: name("custom-item-new") });
await page.getByText("Cancel").click();
await page.getByText("Export data as JSON").waitFor();
// .last(): the main grid behind the modal also shows a Tinnitus tile.
await page.getByText("Tinnitus").last().click();
await page.getByText("Edit Custom Item").waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: name("custom-item-edit") });
await page.getByText("Cancel").click();
await page.getByText("Done").click();
await page.getByText("Log Symptom").waitFor();

await page.getByRole("button", { name: "History" }).click();
await page.getByText("History").waitFor();
await page.waitForTimeout(700); // charts + svg layout settle
await page.screenshot({ path: name("history-raw") });
// Charts zoom (pinch) and pan (drag) horizontally; the x-axis re-ticks.
await pinchOut(
  page.getByText("Mood").last().locator("xpath=..").locator("svg"),
);
await page.waitForTimeout(400);
await page.screenshot({ path: name("history-zoomed") });
await page.getByText("Reset zoom").click();
await page.getByText("Day avg").click();
await page.waitForTimeout(400);
await page.screenshot({ path: name("history-day-avg") });
await page.getByText("Week avg").click();
await page.waitForTimeout(400);
await page.screenshot({ path: name("history-week-avg") });
// Symptom charts: Nausea's seed includes "Present" entries, which chart as
// the off-scale marker row below the severity scale.
await page.getByText("🤢 Nausea").last().scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await page.screenshot({ path: name("history-symptoms") });
// The numeric chart sits between the ratings and the symptoms.
// .last(): the main grid behind the modal also shows a Weight tile.
await page.getByText("⚖️ Weight").last().scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await page.screenshot({ path: name("history-numeric") });
// The event cards sit near the bottom of the history sheet: Dishes (logged
// with comments), then Flossed (no comments). Each lists its latest
// occurrences under the chart.
await page.getByText("Dishes · per week").scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await page.screenshot({ path: name("history-event-comments") });
// The Quick Notes card closes the sheet; a row opens the edit sheet.
await page.getByText("📝 Quick Notes").scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await page.screenshot({ path: name("history-notes") });
await page.getByText("Headache eased after a walk outside.").click();
await page
  .getByText("Tap Again to Delete")
  .or(page.getByText("Delete", { exact: true }))
  .waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: name("note-edit") });
await page.getByText("Delete", { exact: true }).click();
await page.getByText("Tap Again to Delete").waitFor();
await page.waitForTimeout(200);
await page.screenshot({ path: name("note-delete-confirm") });
await page.getByText("Cancel").click();
await page.getByText("📝 Quick Notes").waitFor();
const flossed = page.getByText("Flossed · per week");
await flossed.scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await page.screenshot({ path: name("history-events") });
await pinchOut(flossed.locator("xpath=..").locator("svg"));
await page.waitForTimeout(400);
await page.screenshot({ path: name("history-events-zoomed") });
await page.getByText("Reset zoom").click();
await page.getByText("Done").click();
await page.getByText("Log Symptom").waitFor();

// Save & Next swaps sheets inside one modal: the saved card is stamped and
// flicked away while the next one rises. Last, because it saves an entry.
await page.getByText("Stress", { exact: true }).first().click();
await page.getByText("Save & Next").waitFor();
await page.waitForTimeout(400);
await page.getByText("4", { exact: true }).click();
await page.clock.pauseAt(Date.now() + 1000);
await page.getByText("Save & Next").click();
let prev = 0;
for (const ms of [30, 60, 90, 120]) {
  await page.clock.runFor(ms - prev);
  prev = ms;
  await page.screenshot({ path: name(`save-next-${ms}ms`) });
}
await page.clock.runFor(600);
await page.screenshot({ path: name("save-next-arrived") });

await browser.close();
server.stop();
console.log(`wrote ${date}-${sha}-*.png to ${outDir}`);

/** The main screens in another look, and its own motion where it has one:
 * a sheet opening, and Save & Next. */
async function themeTour(id: string) {
  const option = {
    depth: "Depth",
    console: "Console",
    grove: "Grove",
    glass: "Liquid Glass, but too much",
  }[id];
  if (!option) throw new Error(`unknown THEME ${id}`);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: new RegExp(option) }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: name("settings") });
  await page.getByText("Done").click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: name("main") });

  // Opening a sheet, frame by frame (Console draws itself in).
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.getByText("Stress", { exact: true }).first().click();
  let prev = 0;
  for (const ms of [70, 140, 210, 280, 350, 420]) {
    await page.clock.runFor(ms - prev);
    prev = ms;
    await page.screenshot({ path: name(`open-${ms}ms`) });
  }
  await page.clock.runFor(600);
  await page.clock.resume();
  await page.waitForTimeout(300);
  await page.screenshot({ path: name("log-stress") });
  await page.getByText("Cancel").click();
  await page.waitForTimeout(300);

  await page.getByText("Nausea").first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: name("log-symptom") });
  await page.getByText("Cancel").click();
  await page.waitForTimeout(300);

  await page.getByRole("button", { name: "About" }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: name("about") });
  await page.getByText("Done").click();
  await page.waitForTimeout(300);

  await page.getByRole("button", { name: "History" }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: name("history") });
  await page.getByText("Done").click();
  await page.waitForTimeout(300);

  await page.getByText("Stress", { exact: true }).first().click();
  await page.waitForTimeout(800);
  await page.getByText("4", { exact: true }).click();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.getByText("Save & Next").click();
  prev = 0;
  for (const ms of [70, 140, 210, 280, 420, 560]) {
    await page.clock.runFor(ms - prev);
    prev = ms;
    await page.screenshot({ path: name(`save-next-${ms}ms`) });
  }
  await page.clock.runFor(800);
  await page.screenshot({ path: name("save-next-arrived") });
}
