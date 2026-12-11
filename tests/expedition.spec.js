import { expect, test } from "@playwright/test";
import crew from "../content/missions.json" with {type:"json"};
import deCrew from "../content/locales/de/crew.json" with {type:"json"};
import deYard from "../content/locales/de/engineering.json" with {type:"json"};
import engineering from "../content/engineering.json" with {type:"json"};
import { solution } from "./engineering-solutions.js";

for (const locale of ["en","de"]) {
  test("new regular crew flies both chapters in "+locale, async ({page},info)=>{
    test.setTimeout(180000);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const button=action=>page.locator('[data-act="'+action+'"]:visible').last();
    async function submit(sql,chapter) {
      await page.locator(".cm-content").fill(sql);
      if (chapter===2) {
        const prior=await page.locator("#eng-result").elementHandle();
        await button("eng-run").click();
        await expect.poll(()=>prior.evaluate(el=>el.isConnected)).toBe(false);
        await expect(page.locator("#eng-result p.short")).toHaveCount(0);
      } else {
        await button("run").click();
        await expect(page.locator("#result .pass")).toBeVisible();
      }
    }
    async function skipTour() {
      await page.locator('.nova-tour [value="skip"]').click();
      await expect(page.locator(".nova-tour")).toHaveCount(0);
    }
    await page.goto("./");
    await page.locator("header .language-select").selectOption(locale);
    await button("new").click();
    await button("film-skip").click();
    await expect(page.locator(".nova-link img")).toBeVisible();
    await button("film-next").click(); await skipTour();
    for(const m of crew) {
      await expect(page.locator(".mission-heading h2")).toHaveText((locale==="de" ? deCrew : crew)[m.id-1].title);
      await expect(page.locator(".crew-capacity")).toContainText("1 / 6");
      for(const r of m.reports ?? [{solution:m.solution}]) await submit(r.solution,1);
      await button("next").click();
      if([3,6,9].includes(m.id)) await button("film-next").click();
    }
    await expect(page.locator(".crewgrid > div")).toHaveCount(6);
    await button("eng-start").click(); await button("eng-skip").click();
    for(const index of engineering.missions.keys()) {
      const number=index+1;
      if ([1,6,9,10].includes(number)) await skipTour();
      await expect(page.locator(".eng-head h2")).toHaveText((locale==="de" ? deYard : engineering.missions)[index].title);
      if (number===12) await expect(page.locator(".repair-state")).toBeVisible();
      for(const sql of solution(number)) await submit(sql,2);
      await expect(page.locator("#eng-result")).toHaveClass(/pass/);
      if (number===12) {
        await page.screenshot({path:info.outputPath("verified-"+locale+".png"),fullPage:true});
        await expect(page.locator(".socket.online")).toHaveCount(3);
      }
      await button("eng-next").click();
      if([5,10,11].includes(number)) await button("eng-skip").click();
    }
    await button("eng-forward").click();
    await expect(page.locator(".launch-manifest")).toContainText(locale==="de"?"Freigegeben":"Cleared");
    await page.reload(); await button("continue").click();
    await expect(page.locator(".launch-manifest")).toBeVisible();
    expect(errors).toEqual([]);
  });
}
