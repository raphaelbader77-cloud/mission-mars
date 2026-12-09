import { expect, test } from "@playwright/test";
import { readFile, readdir } from "node:fs/promises";
import crew from "../content/missions.json" with { type: "json" };
import yard from "../content/engineering.json" with { type: "json" };
import film from "../content/cinematics.json" with { type: "json" };
import traySave from "./fixtures/engineering-tray.json" with { type: "json" };

const review = "http://127.0.0.1:4191/mission-mars/";
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function picker(page) {
  await button(page, "DEV MODE · Mission picker").click();
  await expect(page.getByRole("dialog", { name: "DEV MODE · Mission picker" })).toBeVisible({ timeout: 45000 });
}
async function jump(page, chapter, mission) {
  await picker(page);
  await page.locator(`[data-act="dev-chapter"][data-chapter="${chapter}"]`).click();
  await page.locator(`[data-act="dev-jump"][data-chapter="${chapter}"][data-mission="${mission}"]`).click();
  const definition = (chapter === 1 ? crew : yard.missions)[mission - 1];
  await expect(page.getByRole("heading", { name: definition.title, exact: true })).toBeVisible();
  await expect(page.locator("#editor .cm-placeholder")).toBeVisible();
  await expect(button(page, "Run Query")).toBeEnabled();
  await expect(page.locator("#result .pass, #eng-result.pass")).toHaveCount(0);
}

async function importRecord(page, record) {
  await button(page, "Settings").click();
  await page.locator("#file").setInputFiles({
    name: "checkpoint.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(record)),
  });
  await button(page, "Import Save").click();
}
async function exportRecord(page) {
  await button(page, "Settings").click();
  const downloading = page.waitForEvent("download");
  await button(page, "Export Save").click();
  const download = await downloading;
  const record = JSON.parse(await readFile(await download.path(), "utf8"));
  await button(page, "Close dialog").click();
  return record;
}

// Submit through the editor, independently of how the checkpoint was built.
const recipe = (product) => {
  const parts = Object.entries(yard.recipes.find(([name]) => name === product)[2]);
  return "INSERT INTO crafting VALUES " + parts.reverse().map(([m, n]) => "('" + m + "'," + n + ")").join(",");
};
const install = (name) => "UPDATE spacecraft SET installed=true WHERE system='" + name + "'";
function solution(m) {
  if (m <= 5) return yard.missions[m - 1].queries;
  switch (m) {
    case 6: return ["INSERT INTO inventory(category,quantity,material) VALUES('Metal',15,'Nickel')"];
    case 7: return ["UPDATE inventory SET quantity=10+quantity WHERE material='Copper'"];
    case 8: return ["DELETE FROM warehouse WHERE 30>quality"];
    case 9: return [recipe("Battery")];
    case 10: return [recipe("Metal Frame"), recipe("Circuit Board"), recipe("Power Module"), install("Power Module")];
    case 11: return [
      "SELECT * FROM recipes", "SELECT * FROM inventory",
      ...["Battery", "Circuit Board", "Circuit Board", "Navigation System"].map(recipe), install("Navigation System"),
      ...["Circuit Board", "Metal Frame", "Life Support"].map(recipe), install("Life Support"),
    ];
    case 12: return [
      ...yard.missions[11].queries.slice(0,3),
      "INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',4,'Supply')",
      "UPDATE inventory SET quantity=5 WHERE material='Seal Kit'",
      "DELETE FROM warehouse WHERE quality<30",
      "INSERT INTO crafting VALUES('Seal Kit',2),('Nickel',1)",
      "UPDATE spacecraft SET verified=TRUE WHERE installed", yard.missions[11].queries.at(-1),
    ];
  }
}
async function writeSQL(page, sql) {
  const editor = page.getByLabel("SQL query");
  await editor.click();
  await editor.press("Control+a");
  await page.keyboard.insertText(sql.replaceAll("\n", " "));
  await expect(editor).toContainText(sql.trim().split(/\s+/)[0]);
}
async function runYard(page, sql) {
  await writeSQL(page, sql);
  const receipt = await page.locator("#eng-result").elementHandle();
  await button(page, "Run Query").click();
  await expect.poll(() => receipt.evaluate(el => el.isConnected)).toBe(false);
  await expect(page.locator("#eng-result .short")).toHaveCount(0);
}

test("every playable mission opens unfinished and can be solved from its own checkpoint", async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(process.env.MARS_LIVE_URL || review);
  await picker(page);
  await expect(page.locator('[data-act="dev-jump"]:enabled')).toHaveCount(21);
  await button(page, "Close dialog").click();
  for (const id of [9, 1, 7, 2, 6, 3, 8, 4, 5]) {
    await jump(page, 1, id);
    for (const report of (crew[id - 1].reports ?? []).slice(0,2)) {
      await writeSQL(page,report.solution); await button(page,"Run Query").click();
      await expect(page.locator('[data-report="'+report.id+'"]')).toBeDisabled();
    }
    await writeSQL(page, crew[id - 1].solution);
    await button(page, "Run Query").click();
    await expect(page.locator("#result .pass")).toBeVisible();
  }
  for (const id of [12, 1, 10, 2, 11, 3, 9, 4, 8, 5, 7, 6]) {
    await jump(page, 2, id);
    if (id >= 10) {
      await expect(page.locator(".socket.online")).toHaveCount(({10:0,11:1,12:3})[id]);
      await expect(page.getByText("Verified", {exact:true})).toHaveCount(0);
    }
    if (id === 6 || id === 12) {
      await button(page, "Inventory").click();
      const stock = material => page.locator(".stock-tile").filter({ has: page.getByText(material, { exact: true }) });
      if (id === 6) {
        await expect(stock("Nickel")).toHaveCount(0);
        await expect(stock("Copper").locator("b")).toHaveText("20");
      } else {
        for (const [material, units] of [["Nickel", 15], ["Copper", 24], ["Lithium", 8], ["Silicon", 7]]) {
          await expect(stock(material).locator("b")).toHaveText(String(units));
        }
        await expect(stock("Seal Kit")).toHaveCount(0);
      }
      await button(page, "Close dialog").click();
    }
    for (const sql of solution(id)) await runYard(page, sql);
    await expect(button(page, id === 12 ? "Transfer to launch control" : "Next mission")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("developer replay, restart, reload and reset preserve the separate regular warehouse", async ({ context, page }) => {
  test.setTimeout(120000);
  await page.goto(review + "?mode=regular");
  await importRecord(page, traySave);
  await button(page, "Continue").click();
  await expect(page.locator("#station")).toContainText("Copper × 1");
  const regular = await exportRecord(page);
  expect(regular).toEqual({...traySave,language:"en"});

  // Both tabs share the same origin and path. Each holds its own database lock.
  const dev = await context.newPage();
  await dev.goto(review);
  await jump(dev, 2, 9);
  await expect(dev.locator("#station")).toContainText("Tray empty");
  const start = await exportRecord(dev);
  expect(start.format).toBe("mission-mars-playtest");
  await runYard(dev, "INSERT INTO crafting VALUES('Lithium',1)");
  const partial = await exportRecord(dev);
  for (const chapter of [1, 2]) {
    await picker(dev);
    await dev.locator(`[data-act="dev-chapter"][data-chapter="${chapter}"]`).click();
    await button(dev, "Replay chapter " + chapter + " introduction").click();
    await expect(dev.locator("#frame-title")).toHaveText(chapter === 1 ? film.intro[0].text : yard.scenes.opening[0][2]);
    if (chapter === 1) {
      await button(dev, "Skip Intro").click();
      await button(dev, "Return").click();
    } else {
      await button(dev, "Continue").click();
      await button(dev, "Back").click();
      await button(dev, "Skip").click();
    }
    await expect(dev.locator("#station")).toContainText("Lithium × 1");
  }
  await dev.reload();
  await button(dev, "Continue").click();
  expect(await exportRecord(dev)).toEqual(partial);
  await picker(dev);
  await button(dev, "Restart current mission").click();
  await expect(dev.locator("#station")).toContainText("Tray empty");
  expect(await exportRecord(dev)).toEqual(start);
  await jump(dev, 2, 12);
  await jump(dev, 1, 1);
  await jump(dev, 2, 9);
  expect(await exportRecord(dev)).toEqual(start);
  await importRecord(dev, partial);
  await button(dev, "Continue").click();
  await expect(dev.locator("#station")).toContainText("Lithium × 1");
  await picker(dev);
  await button(dev, "Reset playtest save").click();
  await button(dev, "Reset playtest save").click();
  await expect(button(dev, "Continue")).toBeDisabled();
  expect(await exportRecord(page)).toEqual(regular);

  await page.close();
  await picker(dev);
  await button(dev, "Exit Developer Mode").click();
  await expect(dev).toHaveURL(review + "?mode=regular");
  await expect(button(dev, "DEV MODE · Mission picker")).toHaveCount(0);
  await button(dev, "Continue").click();
  await expect(dev.locator("#station")).toContainText("Copper × 1");
  expect(await exportRecord(dev)).toEqual(regular);
  await importRecord(dev, partial);
  await expect(dev.locator("#notice, #modal-notice").filter({hasText:"not a supported Mission Mars save"})).toBeVisible();
  await button(dev, "Close dialog").click();
  expect(await exportRecord(dev)).toEqual(regular);
});

test("the final release build contains no developer entry point and keeps normal progression locked", async ({ page }) => {
  const files = await readdir("dist/assets");
  expect(files.filter(name => name.startsWith("playtest"))).toEqual([]);
  for (const name of files.filter(name => name.endsWith(".js"))) {
    const source = await readFile("dist/assets/" + name, "utf8");
    expect(source.includes("dev-jump") || source.includes("DEV MODE") || source.includes("mission-mars-playtest")).toBe(false);
  }
  await page.goto("./?playtest=1");
  await expect(button(page, "DEV MODE · Mission picker")).toHaveCount(0);
  await page.locator('[data-act="chapters"]').click();
  await expect(page.getByRole("dialog", { name: "Chapter Selection" })).toBeVisible({ timeout: 45000 });
  await expect(page.locator('[data-act="mission-select"]:enabled')).toHaveCount(1);
  await expect(button(page, "Enter Chapter 2")).toBeDisabled();
  await button(page, "Close dialog").click();
  await button(page, "New Game").click();
  await button(page, "Skip Intro").click();
  await button(page, "Open workstation").click();
  await button(page, "Skip Tutorial").click();
  await expect(page.locator(".nova-tour")).toHaveCount(0);
  await writeSQL(page, crew[0].solution);
  await button(page, "Run Query").click();
  await expect(page.locator("#result .pass")).toBeVisible();
  await button(page, "Mission directory").click();
  await expect(page.locator('[data-act="mission-select"]:enabled')).toHaveCount(2);
  await expect(button(page, "Enter Chapter 2")).toBeDisabled();
});
