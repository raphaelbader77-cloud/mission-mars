import { test, expect } from "@playwright/test";
import data from "../content/engineering.json" with { type: "json" };

import legacy from "./fixtures/crew-ready.json" with { type: "json" };

test("a veteran crew builds the full spacecraft in the browser", async ({
  page,
}, info) => {
  test.slow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const button = (n) => page.getByRole("button", { name: n, exact: true });
  const shot = async (name, fullPage = false) => {
    await expect(page.locator("#notice")).toBeHidden({ timeout: 7000 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: info.outputPath(name + ".png"),
      fullPage,
      animations: "disabled",
    });
  };
  const importFile = async (file) => {
    await button("Settings").click();
    await page.locator("#file").setInputFiles(file);
    await button("Import Save").click();
    await expect(button("Continue")).toBeEnabled({ timeout: 30000 });
  };
  const skipTour = async () => {
    await button("Skip Tutorial").click();
    await expect(page.locator(".nova-tour")).toHaveCount(0);
  };
  const run = async (sql) => {
    await expect(page.locator("#editor .cm-content")).toBeVisible();
    const editor = page.locator("#editor .cm-content");
    await editor.fill(sql);
    const previous = await page.locator("#eng-result").elementHandle();
    await button("Run Query").click();
    await expect
      .poll(() => previous.evaluate((el) => el.isConnected))
      .toBe(false);
    await expect(page.locator("#eng-result p.short")).toHaveCount(0);
  };
  const stage = async (product) => {
    const parts = Object.entries(data.recipes.find((r) => r[0] === product)[2]);
    await run(
      "INSERT INTO crafting(material,quantity) VALUES " +
        parts.map(([m, n]) => "('" + m + "'," + n + ")").join(","),
    );
    await expect(page.locator(".manufactured")).toContainText(product);
  };
  const install = (name) =>
    run("UPDATE spacecraft SET installed=TRUE WHERE system='" + name + "'");
  await page.goto("./");
  await importFile({
    name: "v3.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(legacy)),
  });
  await button("Continue").click();
  await expect(page.locator(".crewgrid")).toContainText("Sarah Miller");
  await button("Enter Chapter 2").click();
  for (const [i, scene] of data.scenes.opening.entries()) {
    await expect(page.locator(".eng-film #frame-title")).toHaveText(scene[2]);
    await expect(
      page.locator(".eng-film h1,.eng-film h2,.eng-film .eyebrow"),
    ).toHaveCount(0);
    await expect
      .poll(() =>
        page.locator(".eng-film img").evaluate((im) => im.naturalWidth),
      )
      .toBe(512);
    if (i === 1) {
      await shot("engineering-opening");
      await button("Back").click();
      await expect(page.locator("#frame-title")).toHaveText(
        data.scenes.opening[0][2],
      );
      await button("Continue").click();
      await expect(page.locator("#frame-title")).toHaveText(scene[2]);
    }
    await button("Continue").click();
  }
  await expect(page.locator(".nova-tour")).toContainText("Your workplace");
  await skipTour();
  for (let m = 1; m <= 12; m++) {
    await expect(
      page.getByRole("heading", {
        name: data.missions[m - 1].title,
        exact: true,
      }),
    ).toBeVisible();
    if (m === 1) {
      const editor = page.getByLabel("SQL query");
      await editor.fill("SELECT material");
      await button("Reveal hint 1 of 3").click();
      await expect(page.locator("#hint-log")).toContainText("Small clue");
      await expect(page.locator("#stock")).toHaveCount(0);
      await button("Inventory").click();
      await expect(page.locator("#stock")).toContainText("Copper");
      await button("Crafting Recipes").click();
      await expect(page.getByRole("dialog")).toContainText("first build sheet");
      await button("Close dialog").click();
      await button("Tables Overview").click();
      await page.locator(".table-archive > summary").click();
      await expect(page.locator(".archive-entry")).toHaveCount(2);
      const applicants = page.locator(".archive-entry").filter({ hasText: "applicants" });
      await applicants.locator("summary").first().click();
      await expect(applicants.locator("tbody").first().locator("tr")).toHaveCount(25);
      await expect(page.locator(".archive-entry").last()).toContainText("Sarah Miller");
      await page.locator(".table-archive > summary").click();
      await page
        .locator(".table-entry")
        .filter({ hasText: "warehouse" })
        .locator("summary")
        .first()
        .click();
      await expect(page.getByRole("dialog")).toContainText("Solar Panel");
      const cells=page.locator(".table-entry[open] .item-cell");
      await expect(cells).toHaveCount(data.warehouse.length);
      await expect.poll(()=>cells.locator("img").evaluateAll(images=>images.every(i=>i.complete && i.naturalWidth>0))).toBe(true);
      await cells.nth(12).evaluate(el=>el.scrollIntoView({block:"center"}));
      await shot("warehouse-items");
      await button("Close dialog").click();
      await expect(editor).toHaveText("SELECT material");
      await expect(button("Reveal hint 2 of 3")).toBeVisible();
      await run("SELECT * FROM inventory");
      await expect(page.locator("#eng-result")).toHaveClass(/retry/);
      await editor.fill("SELEC");
      await button("Run Query").click();
      await expect(page.locator("#eng-result")).toContainText("syntax");
      await expect(page.locator("#eng-result")).not.toHaveClass(/pass/);
    }
    if (m < 6) {
      if (m === 3) await button("Reveal hint 1 of 3").click();
      for (const [step, sql] of data.missions[m - 1].queries.entries()) {
        await run(sql);
        await expect(page.locator("#eng-result")).toHaveCSS(
          "border-top-color",
          "rgb(77, 139, 112)",
        );
        if (m === 3 && step === 0) {
          await expect(page.locator(".speech code")).toHaveText("'NS'");
          await button("Reveal hint 1 of 3").click();
          await expect(page.locator("#hint-log")).toContainText("'NS12'");
          await page.getByLabel("SQL query").fill("SELECT *");
          await expect(page.locator("#eng-result")).not.toHaveClass(/pass/);
        }
      }
    }
    if (m === 6) {
      await expect(page.locator(".nova-tour")).toContainText(
        "Write a work order",
      );
      await skipTour();
      await run(
        "INSERT INTO inventory(material,quantity,category) VALUES('Nickel',15,'Metal')",
      );
      await expect(page.locator("#eng-result")).toContainText("+15 added");
      await button("Inventory").click();
      await expect(
        page.locator(".stock-tile").filter({ hasText: "Nickel" }),
      ).toContainText("15");
      await button("Close dialog").click();
    }
    if (m === 7) {
      await run(
        "UPDATE inventory SET quantity=quantity+10 WHERE material='Copper'",
      );
      await expect(page.locator("#eng-result")).toContainText("20 → 30");
    }
    if (m === 8) await run("DELETE FROM warehouse WHERE quality<30");
    if (m === 9) {
      await button("Next").click();
      await expect(page.locator(".nova-tour")).toContainText(
        "Check material storage",
      );
      await skipTour();
      await button("Interface tour").click();
      await button("Read the recipe").click();
      await skipTour();
      await button("Open crafting recipes").click();
      await expect(page.getByRole("dialog")).toContainText("2 needed");
      await button("Close dialog").click();
      await run("INSERT INTO crafting(material,quantity) VALUES('Copper',1)");
      await expect(page.locator("#station")).toContainText("Copper × 1");
      await button("Settings").click();
      const download = page.waitForEvent("download");
      await button("Export Save").click();
      const exported = info.outputPath("engineering-save.json");
      await (await download).saveAs(exported);
      await page.reload();
      await button("Continue").click();
      await expect(page.locator("#station")).toContainText("Copper × 1");
      await button("ARES main menu").click();
      await importFile(exported);
      await button("Continue").click();
      await run("INSERT INTO crafting(material,quantity) VALUES('Lithium',2)");
      await expect(page.locator(".manufactured")).toContainText("Battery");
      await button("Restore mission checkpoint").click();
      await button("Restore mission").click();
      await skipTour();
      await expect(page.locator("#station")).toContainText("Tray empty");
      await stage("Battery");
    }
    if (m === 10) {
      await skipTour();
      await stage("Circuit Board");
      await stage("Metal Frame");
      await stage("Power Module");
      await install("Power Module");
      await expect(page.locator(".socket.online")).toHaveCount(1);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator("#assembly").scrollIntoViewIfNeeded();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(390);
      await shot("engineering-mobile");
      await page.setViewportSize({ width: 1280, height: 850 });
    }
    if (m === 11) {
      await button("Inventory").click();
      await expect(page.locator("#stock")).toContainText("Metal Frame");
      await page
        .getByRole("dialog", { name: "Inventory" })
        .getByRole("button", { name: "Crafting Recipes" })
        .click();
      await expect(page.getByRole("dialog")).toContainText("Navigation System");
      await shot("engineering-recipes");
      await button("Close dialog").click();
      for (const part of ["Metal Frame", "Circuit Board", "Life Support"])
        await stage(part);
      await install("Life Support");
      await expect(page.locator(".socket.online")).toHaveCount(2);
      for (const part of [
        "Battery",
        "Circuit Board",
        "Circuit Board",
        "Navigation System",
      ])
        await stage(part);
      await install("Navigation System");
      await expect(page.locator(".socket.online")).toHaveCount(3);
      await page.evaluate(() => scrollTo(0, 0));
      await shot("engineering-console", true);
    }
    if (m === 12) {
      await run(data.missions[11].queries[0]);
      await run("INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',2,'Supply')");
      await run("INSERT INTO crafting VALUES('Seal Kit',2),('Nickel',1)");
      await expect(page.locator(".repair-state")).toContainText("Pressure stable");
      await run("UPDATE spacecraft SET verified=TRUE WHERE installed");
    }
    await button(
      m === 12 ? "Transfer to launch control" : "Next mission",
    ).click();
    if (m === 5) {
      for (const scene of data.scenes.delivery) {
        await expect(page.locator("#frame-title")).toHaveText(scene[2]);
        await button("Continue").click();
      }
    }
    if(m===11) {
      await expect(page.locator(".pressure-alarm")).toBeVisible();
      await shot("pressure-alarm");
      await button("Skip").click();
    }
    if (m === 10) {
      await expect(page.locator("#frame-title")).toContainText("she's alive");
      await button("Skip").click();
    }
  }
  await expect(page.locator("#frame-title")).toContainText(
    "leaving everything behind",
  );
  await shot("engineering-launchpad", true);
  await button("Continue").click();
  await expect(page.locator(".launch-manifest")).toContainText("LaunchCleared");
  await page.reload();
  await button("Continue").click();
  await expect(
    page.getByText("CHAPTER 2 COMPLETE", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
