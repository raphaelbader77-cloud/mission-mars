import { test as browserTest, expect } from "@playwright/test";
import film from "../content/cinematics.json" with { type: "json" };
import missions from "../content/missions.json" with { type: "json" };

const test = browserTest.extend({
  page: async ({ page, baseURL }, use) => {
    const base = new URL(baseURL);
    const failures = [];
    const context = page.context();
    context.on("request", (request) => {
      const url = new URL(request.url());
      if (
        ["http:", "https:"].includes(url.protocol) &&
        (url.origin !== base.origin || !url.pathname.startsWith(base.pathname))
      ) {
        failures.push(`Request outside the deployed site: ${url.href}`);
      }
    });
    context.on("requestfailed", (request) => {
      const error = request.failure()?.errorText;
      if (error !== "net::ERR_ABORTED") failures.push(`${error}: ${request.url()}`);
    });
    context.on("response", (response) => {
      if (response.status() >= 400) failures.push(`${response.status()}: ${response.url()}`);
    });
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") failures.push(message.text());
    });
    await use(page);
    expect(failures).toEqual([]);
  },
});

test("entire flight log survives export, reset, import and reload", async ({
  page,
}, info) => {
  test.slow();
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.addInitScript(() => {
    window.playedFrequencies = [];
    const start = AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      if (this instanceof OscillatorNode) window.playedFrequencies.push(this.frequency.value);
      return result;
    };
  });
  await page.goto("./");
  await expect(page).toHaveTitle("Mission Mars · Project ARES");
  await expect(button("Continue")).toBeDisabled();
  await expect.poll(() =>
    page.locator("img.orbital").evaluate((image) => image.naturalWidth),
  ).toBeGreaterThan(0);
  const fontFaces = await page.evaluate(async () => {
    const fonts = ['16px "Press Start 2P"', '16px "Barlow"', '16px "IBM Plex Mono"'];
    return Promise.all(fonts.map(async (font) => (await document.fonts.load(font)).length));
  });
  expect(fontFaces).toEqual([1, 1, 1]);
  await page.screenshot({ path: info.outputPath("desktop-menu.png") });
  await button("New Game").click();
  for (const [index, scene] of film.intro.entries()) {
    await expect(page.locator("#frame-title")).toHaveText(scene.text, { timeout: 30000 });
    await expect(page.locator(".film h2, .film .eyebrow, .film-source")).toHaveCount(0);
    const art = page.getByAltText(scene.alt);
    await expect.poll(() => art.evaluate(img => img.naturalWidth)).toBe(scene.art==="nova" ? 48 : 512);
    if (index === 1) {
      await button("Back").click();
      await expect(page.locator("#frame-title")).toHaveText(film.intro[0].text);
      await button("Next").click();
      await expect(page.locator("#frame-title")).toHaveText(scene.text, { timeout: 30000 });
      await page.reload();
      await button("Continue").click();
      await expect(page.locator("#frame-title")).toHaveText(scene.text, { timeout: 30000 });
      await page.screenshot({ path: info.outputPath("earth-archive.png"), animations: "disabled" });
    }
    await button(index === film.intro.length - 1 ? "Open workstation" : "Next").click();
  }
  const tour = page.getByRole("dialog");
  await expect(tour).toContainText("NOVA · 1 / 7");
  await button("Next").click();
  await button("Back").click();
  const targets = [".breadcrumb", ".briefing-panel", "#editor", "[data-act=tables]", "#run", "#result", ".lesson summary"];
  for (const [index, selector] of targets.entries()) {
    await expect(tour).toContainText(`NOVA · ${index + 1} / 7`);
    await expect(page.locator(".spotlight-ring")).toHaveAttribute("data-target", selector);
    if (index === 3) {
      await expect(tour).toContainText("Alex Chen");
      await page.screenshot({ path: info.outputPath("nova-tour.png") });
    }
    await button(index === targets.length - 1 ? "Start writing" : "Next").click();
  }
  await expect(page.getByRole("textbox", {name:"SQL query"})).toBeFocused();
  await expect(page.locator(".cm-cursor").first()).toHaveCSS("border-left-color", "rgb(255, 255, 255)");
  await button("Interface tour").click();
  await button("Skip Tutorial").click();
  for (const m of missions) {
    await expect(page.locator(".focus-label")).toContainText(m.id===9?"REVIEW":"NEW SYNTAX");
    if(m.id<9) expect(await page.locator(".lesson mark").count()).toBeGreaterThan(0);
    if(m.id===4) await page.screenshot({path:info.outputPath("where-console.png")});
    await expect(
      page.getByRole("heading", { name: m.title, exact: true }),
    ).toBeVisible();
    const editor = page.getByRole("textbox", { name: "SQL query" });
    if (m.id === 1) {
      await editor.fill("SELECT name");
      await button("Tables Overview").click();
      await expect(
        page.getByRole("heading", { name: "Tables Overview" }),
      ).toBeVisible();
      const entry=page.locator(".table-entry").first();
      await expect(page.locator(".table-entry")).toHaveCount(2);
      await entry.locator("summary").first().click();
      await expect(entry).toContainText("Alex Chen");
      await entry.getByText("Column information").click();
      await expect(entry).toContainText("Primary key");
      await button("Close dialog").click();
      await expect(editor).toHaveText("SELECT name");
      for (let n = 1; n <= 3; n++)
        await button("Reveal hint " + n + " of 3").click();
      await expect(page.locator("#hint-log small")).toHaveCount(3);
      await expect(editor).toHaveText("SELECT name");
      await expect(page.locator(".hintbox details")).not.toHaveAttribute("open","");
      await page.getByText("Show worked solution").click();
      await expect(page.locator(".hintbox pre")).toHaveText(m.solution);
      await button("Reset Query").click();
      await expect(button("Reveal hint 1 of 3")).toBeVisible();
      await editor.fill("SELEC * FROM applicants");
      await button("Run Query").click();
      await expect(page.locator("#result")).toContainText("CHECK YOUR SQL");
      await button("Clear").click();
    }
    for (const report of (m.reports ?? []).slice(0,2)) {
      await editor.fill(report.solution); await button("Run Query").click();
      await expect(page.locator(".challenge-list [data-report="+report.id+"]")).toBeDisabled();
    }
    await editor.fill(m.solution);
    await editor.press("Control+Enter");
    await expect(page.locator("#result .pass")).toHaveCSS("border-top-color","rgb(77, 139, 112)");
    if (m.id === 6) {
      await expect(page.locator("#result")).toContainText(m.reward);
      await button("Mission directory").click();
      await page.locator('[data-act="mission-select"][data-id="7"]').click();
    } else {
      await button(m.id === 9 ? "View flight crew" : "Next mission").click();
    }
    const transmission = film.milestones[m.id];
    if (transmission) {
      await expect(page.locator("#frame-title")).toHaveText(transmission.text.replace("{count}",m.id));
      await expect.poll(() => page.getByAltText(transmission.alt).evaluate(img => img.naturalWidth)).toBe(512);
      if (m.id === 6) {
        await page.reload();
        await button("Continue").click();
        await expect(page.locator("#frame-title")).toHaveText(transmission.text.replace("{count}",m.id));
        await page.screenshot({ path: info.outputPath("earth-command.png"), animations: "disabled" });
      }
      await button("Continue transmission").click();
    }
  }
  await expect(
    page.getByRole("heading", { name: "The Chosen Few", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".finale")).toContainText("Database operations: 9/9");
  await page.screenshot({ path: info.outputPath("chapter-complete.png"), fullPage: true });
  await button("Settings").click();
  await button("Replay · " + film.milestones[3].title).click();
  await expect(page.locator("#frame-title")).toHaveText(film.milestones[3].text);
  await button("Return").click();
  await expect(page.locator(".sprites img")).toHaveCount(6);
  await expect.poll(() => page.locator(".sprites img").evaluateAll(
    (sprites) => sprites.every((image) => image.naturalWidth > 0),
  )).toBe(true);
  await expect(page.locator(".crewgrid")).toContainText("Player");
  await expect(page.locator(".crewgrid")).toContainText("Sarah Miller");
  expect(await page.evaluate(() => window.playedFrequencies)).toEqual(expect.arrayContaining([392, 523, 659]));
  await button("Toggle sound").click();
  await expect(button("Toggle sound")).toContainText("SFX OFF");
  const playedBeforeSettings = await page.evaluate(() => window.playedFrequencies.length);
  await button("Settings").click();
  expect(await page.evaluate(() => window.playedFrequencies.length)).toBe(playedBeforeSettings);
  const downloaded = page.waitForEvent("download");
  await button("Export Save").click();
  const savefile = info.outputPath("flight.json");
  await (await downloaded).saveAs(savefile);
  await button("Reset Progress").click();
  await button("Reset Progress").click();
  await expect(button("Continue")).toBeDisabled();
  await button("Settings").click();
  await page.locator("input[type=file]").setInputFiles(savefile);
  await button("Import Save").click();
  await expect(button("Continue")).toBeEnabled();
  await page.reload();
  await button("Continue").click();
  await expect(page.locator(".crewgrid")).toContainText("Sarah Miller");
  await expect(button("Toggle sound")).toContainText("SFX OFF");
  await button("Settings").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "incompatible.json", mimeType: "application/json", buffer: Buffer.from('{"version":99}')
  });
  await button("Import Save").click();
  await expect(page.getByRole("dialog")).toContainText("not a supported Mission Mars save");
  await button("Close dialog").click();
  await button("Replay missions").click();
  await page
    .getByRole("button", { name: /01 The Applicants REPLAY/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "The Applicants" }),
  ).toBeVisible();
  await page.reload();
  await button("Continue").click();
  await expect(page.getByRole("heading",{name:"The Applicants"})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByLabel("SQL query")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:info.outputPath("mobile-console.png"), fullPage:true});
});
test("a new game gets its own tour and replays preserve the flight record", async ({ page }) => {
  const button = name => page.getByRole("button", { name, exact: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await button("Settings").click();
  await button("Replay tutorial").click();
  await button("Skip Tutorial").click();
  await expect(button("Continue")).toBeDisabled();
  await button("New Game").click();
  await expect(page.locator(".film-image img")).toHaveCSS("animation-name", "none");
  await page.getByRole("slider", { name: "Music volume" }).press("Home");
  await button("Skip Intro").click();
  await button("Open workstation").click();
  const dialog = page.getByRole("dialog");
  for (let i = 1; i <= 7; i++) {
    await expect(dialog).toContainText(`NOVA · ${i} / 7`);
    const bounds = await dialog.boundingBox();
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(845);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await button(i === 7 ? "Start writing" : "Next").click();
  }
  const editor = page.getByRole("textbox", { name: "SQL query" });
  await expect(dialog).toHaveCount(0);
  await editor.pressSequentially("SELECT");
  await expect(editor).toHaveText("SELECT");
  await button("Reveal hint 1 of 3").click();
  await button("Settings").click();
  await button("Replay introduction").click();
  await expect(page.getByRole("slider", { name: "Music volume" })).toHaveValue("0");
  await button("Skip Intro").click();
  await button("Return").click();
  await expect(editor).toHaveText("SELECT");
  await expect(button("Reveal hint 2 of 3")).toBeVisible();
  await button("ARES main menu").click();
  await button("New Game").click();
  await button("Start New Game").click();
  await button("Skip Intro").click();
  await button("Open workstation").click();
  await expect(dialog).toContainText("NOVA · 1 / 7");
  await button("Skip Tutorial").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".cm-placeholder")).toBeVisible();
  await page.reload();
  await button("Continue").click();
  await expect(editor).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test("phone and tablet layouts retain reachable controls", async ({ page }) => {
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("./");
    await expect(
      page.getByRole("button", { name: "New Game", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page
      .getByRole("button", { name: /SQL Guide/i })
      .click();
    await page.getByRole("searchbox").fill("distinct");
    await expect(page.getByText("W3Schools reference ↗")).toBeVisible();
    await page.getByRole("button", { name: "Close dialog" }).click();
    await page.screenshot({path:test.info().outputPath("menu-"+width+".png")});
  }
});

test("static prototype starts both runtimes and restores its IndexedDB state", async ({ page }) => {
  await page.goto("prototype.html");
  const status = page.locator("#status");
  await expect(status).toHaveText("PASS • first commit saved.", { timeout: 30000 });
  await expect(page.getByRole("row", { name: "Alex 8" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Maya 9" })).toBeVisible();
  await expect(page.locator("#report")).toContainText(/Python version\s*3\.\d+\.\d+/);
  await expect(page.locator("#report")).toContainText("42601");
  await page.getByRole("button", { name: "Reload and check restoration" }).click();
  await expect(status).toHaveText("PASS • persisted database and progress restored.", { timeout: 30000 });
});
