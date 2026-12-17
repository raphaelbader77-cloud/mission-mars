import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { missionCheckpoint } from "../src/js/playtest-checkpoints.js";
import { lessons } from "../src/js/transit-course.js";
import ready from "./fixtures/crew-ready.json" with { type: "json" };

const button = (p, a) => p.locator(`[data-act="${a}"]:visible`).last();
const click = (p, a) => button(p, a).click({ timeout: 30000 });
async function upload(p, data, valid = true) {
  await click(p, "settings");
  await p.locator("#file").setInputFiles(
    {
      name: "flight.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    },
    { timeout: 30000 },
  );
  await click(p, "confirm-import");
  if (valid)
    await expect(p.locator("#dialog")).not.toBeVisible({ timeout: 30000 });
  else {
    await expect(p.locator("#modal-notice")).toContainText("invalid");
    await click(p, "close");
  }
}
async function save(p) {
  await click(p, "settings");
  const d = p.waitForEvent("download");
  await click(p, "export");
  const data = JSON.parse(await readFile(await (await d).path(), "utf8"));
  await click(p, "close");
  return data;
}
async function run(p, sql) {
  await p.locator(".cm-content").fill(sql.replaceAll("\n", " "));
  await click(p, "transit-run");
}
async function reload(p) {
  await p.reload();
  await click(p, "continue");
}
const start = (n) =>
  missionCheckpoint(
    { ...ready, roster: "ares-25-v2" },
    { chapter: 3, mission: n },
  );
test("v5 recovery, isolated practice, mobile deck, reset and tamper rejection", async ({
  page: p,
  browser,
}, info) => {
  test.setTimeout(240000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto("./");
  await upload(p, start(6));
  await click(p, "continue");
  const editor = p.locator(".cm-content");
  const initial = await save(p);
  expect(initial.version).toBe(5);
  for (const sql of [
    "UPDATE link_samples SET margin_db=42",
    "SELECT * FROM relay_passes",
    lessons[6].sql,
  ]) {
    await run(p, sql);
    await expect(p.locator("#result .retry")).toBeVisible();
    expect(await save(p)).toEqual(initial);
  }
  await run(p, lessons[5].sql);
  await expect(p.locator("#result .pass")).toBeVisible();
  await expect(p.locator("#instruction")).toBeFocused();
  await expect(p.locator("#deck")).toHaveCSS("animation-name", "none");
  await click(p, "deck");
  await expect(p.locator(".coverage .chosen")).toHaveCount(0);
  await expect(p.locator(".coverage >div")).toHaveCount(5);
  const coverage = await save(p);
  await reload(p);
  await expect(editor).toContainText("COUNT");
  await expect(p.locator("#deck")).not.toHaveClass(/pulse/);
  await click(p, "transit-restore-prompt");
  await click(p, "transit-restore");
  await expect(p.locator(".cm-placeholder")).toBeVisible();
  expect(await save(p)).toEqual(initial);
  await upload(p, coverage);
  await click(p, "continue");
  await expect(editor).toContainText("COUNT");
  await editor.fill("SELECT window_id");
  await click(p, "guide");
  await p.locator("dialog[open] .language-select").selectOption("de");
  await expect(p.locator("#guide-6")).toContainText("filtert einzelne Zeilen");
  await click(p, "close");
  await expect(editor).toHaveText("SELECT window_id");
  await click(p, "deck");
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [720, 450],
  ]) {
    await p.setViewportSize({ width, height });
    await expect(p.locator("#deck")).toContainText("Anzahl Messungen");
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await p.screenshot({
      path: info.outputPath("coverage-" + width + ".png"),
      fullPage: true,
    });
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(() => (document.documentElement.style.zoom = "200%"));
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(1440);
  await p.screenshot({ path: info.outputPath("zoom-200.png"), fullPage: true });
  await p.evaluate(() => (document.documentElement.style.zoom = ""));
  await p.setViewportSize({ width: 390, height: 844 });
  await run(p, lessons[6].sql);
  await expect(p.locator('.instrument[data-slot="6"] .chosen')).toHaveCount(3);
  await expect(p.locator("#deck")).toContainText("Zeitfenster für die Probe");
  await p.screenshot({
    path: info.outputPath("shortlist.png"),
    fullPage: true,
  });
  await p.locator("header .language-select").selectOption("en");
  await reload(p);
  await expect(button(p, "transit-next")).toBeVisible();
  await button(p, "transit-next").evaluate((el) => {
    el.click();
    el.click();
  });
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "6");
  await reload(p);
  await click(p, "transit-skip");
  await expect(p.locator("#deck")).toHaveAttribute("data-stage", "2");
  await expect(p.locator("#instruction")).toHaveText(lessons[7].objective);
  await click(p, "tables");
  await expect(
    p.locator(".table-entry").last().locator("tbody").first().locator("tr"),
  ).toHaveCount(31);
  await click(p, "close");
  for (let n = 0; n < 3; n++) await click(p, "hint");
  await expect(p.locator("#worked-example details")).not.toHaveAttribute(
    "open",
    "",
  );
  await p.locator("#worked-example summary").click();
  await expect(p.locator("#worked-example pre")).toHaveText(lessons[7].sql);
  await expect(p.locator(".signal-rules li")).toHaveCount(3);
  await expect(p.locator(".cm-placeholder")).toBeVisible();
  await expect(p.locator("#hint-log p")).toHaveCount(3);
  await p.screenshot({ path: info.outputPath("approach.png"), fullPage: true });
  await editor.fill("SELECT window_id FROM link_samples");
  const before = await save(p);
  await click(p, "settings");
  await click(p, "transit-replay");
  await click(p, "transit-skip");
  await expect(editor).toHaveText("SELECT window_id FROM link_samples");
  await click(p, "chapters");
  await p.locator('[data-act=transit-practice][data-mission="6"]').click();
  await expect(p.locator("#instruction")).toHaveText(lessons[5].objective);
  await run(p, lessons[5].sql);
  await expect(p.locator("#result .pass")).toBeVisible();
  await click(p, "practice-end");
  await expect(editor).toHaveText("SELECT window_id FROM link_samples");
  expect(await save(p)).toEqual(before);
  for (const mutation of [
    (s) => s.transit.events.splice(2, 1),
    (s) => s.transit.events.push(["next", lessons[7].id]),
    (s) => (s.transit.events[2][3] = "SELECT * FROM relay_passes"),
    (s) => s.engineering.pop(),
    (s) => (s.transit.version = "transit-v2"),
    (s) => (s.format = "mission-mars-playtest"),
  ]) {
    const invalid = structuredClone(before);
    mutation(invalid);
    await upload(p, invalid, false);
    expect(await save(p)).toEqual(before);
  }
  const fresh = await browser.newPage();
  await fresh.goto(p.url());
  await upload(fresh, coverage);
  await click(fresh, "continue");
  await expect(fresh.locator("#instruction")).toHaveText(lessons[6].objective);
  expect(await save(fresh)).toEqual(coverage);
  await fresh.close();
  await editor.fill(lessons[7].sql.replaceAll("\n", " "));
  await button(p, "transit-run").evaluate((el) => {
    el.click();
    el.click();
  });
  await expect(p.locator("#result .pass")).toContainText("Window 2");
  await click(p, "transit-next");
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "7");
  await reload(p);
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "7");
  await click(p, "transit-forward");
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "8");
  await reload(p);
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "8");
  await click(p, "transit-back");
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "7");
  await click(p, "transit-skip");
  await expect(p.locator(".finale")).toBeVisible();
  await expect(p.locator("#deck")).toHaveAttribute("data-stage", "3");
  const complete = await save(p);
  await click(p, "transit-replay");
  await click(p, "transit-skip");
  expect(await save(p)).toEqual(complete);
  await click(p, "transit-restart-prompt");
  await click(p, "transit-restart");
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "1");
  await click(p, "transit-forward");
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "2");
  await reload(p);
  await expect(p.locator(".transit-film")).toHaveAttribute("data-frame", "2");
  await p.locator("header .language-select").selectOption("de");
  await expect(p.locator("#frame-title")).toContainText("Wir heben ab");
  const reset = await save(p);
  expect(reset.engineering).toEqual(initial.engineering);
  expect(reset.state.crew_ids).toEqual([1, 2, 4, 6, 11]);
  expect(reset.transit.events).toHaveLength(2);
  expect(errors).toEqual([]);
});

test("surface saves, practice, language changes and mobile recovery", async ({
  page: p,
}, info) => {
  test.setTimeout(150000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const { surfaceLessons } = await import("../src/js/surface-course.js");
  const launch = missionCheckpoint(
    { ...ready, roster: "ares-25-v2" },
    { chapter: 5, mission: 4 },
  );
  await p.goto("./");
  await click(p, "chapters");
  await expect(
    p.getByRole("dialog", { name: "Chapter Selection" }),
  ).toBeVisible({ timeout: 45000 });
  await expect(p.locator('[data-act="surface-enter"]:disabled')).toHaveCount(2);
  await click(p, "close");
  await upload(p, launch);
  await click(p, "continue");
  const initial = await save(p);
  expect(initial.version).toBe(6);
  await run(p, "UPDATE loops SET active=TRUE WHERE sealed");
  await expect(p.locator("#result .retry")).toBeVisible();
  expect(await save(p)).toEqual(initial);
  await run(p, surfaceLessons[11].sql);
  await expect(p.locator("#result .pass")).toBeVisible();
  await click(p, "transit-next");
  await expect(p.locator(".transit-film")).toHaveAttribute(
    "data-frame",
    "sprout-0",
  );
  await reload(p);
  await expect(p.locator(".transit-film")).toHaveAttribute(
    "data-frame",
    "sprout-0",
  );
  await click(p, "transit-skip");
  await expect(p.locator(".transit-head")).toContainText(
    "In the shadow of the ridge",
  );
  const original = await save(p);
  const tampered = structuredClone(original);
  tampered.surface.events.find((e) => e[0] === "pass" && e[1] === "prime")[2] =
    "UPDATE loops SET active=TRUE WHERE sealed";
  await upload(p, tampered, false);
  expect(await save(p)).toEqual(original);
  await click(p, "chapters");
  await p
    .locator(
      '[data-act="surface-practice"][data-chapter="5"][data-mission="4"]',
    )
    .click();
  await expect(p.locator(".transit-head")).toContainText("Water in the pipes");
  await run(p, surfaceLessons[11].sql);
  await expect(p.locator("#result .pass")).toBeVisible();
  await click(p, "practice-end");
  await expect(p.locator(".transit-head")).toContainText(
    "In the shadow of the ridge",
  );
  expect(await save(p)).toEqual(original);
  await p.locator(".cm-content").fill("SELECT loop");
  await p.locator("header select").selectOption("de");
  await expect(p.locator(".cm-content")).toHaveText("SELECT loop");
  await expect(p.locator(".lesson summary")).toContainText("Lernhilfe");
  await expect(p.locator(".lesson summary")).toContainText("HAVING");
  await click(p, "deck");
  for (const width of [360, 390, 768]) {
    await p.setViewportSize({ width, height: 840 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await p.screenshot({
    path: info.outputPath("mobile-colony.png"),
    fullPage: true,
  });
  await click(p, "transit-restart-prompt");
  await click(p, "transit-restart");
  await expect(p.locator(".transit-film")).toHaveAttribute(
    "data-frame",
    "storm-0",
  );
  await upload(p, original);
  await click(p, "continue");
  await expect(p.locator("#instruction")).toContainText("Beet");
  expect(errors).toEqual([]);
});

test("Mars workshop preserves a staged tray, clears it and spends stock only once", async ({
  page: p,
}) => {
  test.setTimeout(120000);
  await p.goto("./");
  await upload(
    p,
    missionCheckpoint(
      { ...ready, roster: "ares-25-v2" },
      { chapter: 4, mission: 6 },
    ),
  );
  await click(p, "continue");
  await run(p, "INSERT INTO crafting VALUES ('Solar Cell',1)");
  await expect(p.locator("#station")).toContainText("Solar Cell × 1");
  const staged = await save(p);
  await reload(p);
  await expect(p.locator("#station")).toContainText("Solar Cell × 1");
  await run(p, "UPDATE inventory SET quantity=10 WHERE material='Solar Cell'");
  await expect(p.locator("#result .retry")).toBeVisible();
  expect(await save(p)).toEqual(staged);
  await run(p, "DELETE FROM crafting");
  await expect(p.locator("#station")).toContainText("Tray empty");
  await upload(p, staged);
  await click(p, "continue");
  await run(p, "UPDATE crafting SET quantity=2 WHERE material='Solar Cell'");
  await expect(p.locator("#station")).toContainText("Solar Cell × 2");
  await run(p, "INSERT INTO crafting VALUES ('Copper',1)");
  await expect(p.locator("#result .pass")).toBeVisible();
  await reload(p);
  await click(p, "inventory");
  await expect(
    p.locator(".stock-tile").filter({ hasText: "Solar Cell" }).locator("b"),
  ).toHaveText("3");
  await expect(
    p.locator(".stock-tile").filter({ hasText: "Solar Charger" }).locator("b"),
  ).toHaveText("1");
});
