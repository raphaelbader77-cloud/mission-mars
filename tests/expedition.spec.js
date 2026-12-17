import {surfaceLessons, surfaceFrames} from "../src/js/surface-course.js";
import surfaceText from "../content/locales/surface.json" with {type:"json"};
import {lessons} from "../src/js/transit-course.js";
import copy from "../content/locales/transit.json" with {type:"json"};
import alternatives from "./fixtures/transit-alternatives.json" with {type:"json"};
import { expect, test } from "@playwright/test";
import crew from "../content/missions.json" with {type:"json"};
import deCrew from "../content/locales/de/crew.json" with {type:"json"};
import deYard from "../content/locales/de/engineering.json" with {type:"json"};
import engineering from "../content/engineering.json" with {type:"json"};
import { solution } from "./engineering-solutions.js";

for (const locale of ["en","de"]) {
  test("new regular crew completes all five chapters in "+locale, async ({page},info)=>{
    test.setTimeout(300000);
    await page.setViewportSize({width:1440,height:900});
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
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("requestfailed", (r) => errors.push(r.url()));
    await button("transit-start").click();
    const film = async (frame) => {
      await expect(page.locator(".transit-film")).toHaveAttribute("data-frame", String(frame));
      await expect
        .poll(() => page.locator(".film-image img").evaluate((img) => img.naturalWidth))
        .toBe(512);
      if (locale === "en" && [4, 5].includes(frame)) {
        await page.reload();
        await button("continue").click();
        await expect(page.locator(".transit-film")).toHaveAttribute("data-frame", String(frame));
      }
      if (locale === "en")
        await page.screenshot({ path: info.outputPath("film-" + frame + ".png"), fullPage: true });
      await button(locale === "de" ? "transit-skip" : "transit-forward").click();
    };
    await film(1);
    if (locale === "en") {
      await film(2);
      await film(3);
    }
    if (locale === "en") {
      for (const topic of ["Route and ship systems", "Flight Deck", "Tables Overview", "Mission help", "NOVA"]) {
        await expect(page.locator("#tour-title")).toHaveText(topic);
        await page.locator('.nova-tour [value="next"]').click();
      }
      await expect(page.locator(".nova-tour")).toHaveCount(0);
    } else await skipTour();
    const times = [];
    for (const [slot, m] of lessons.entries()) {
      await expect(page.locator("#instruction")).toHaveText(
        locale === "de" ? copy["r" + slot + ".objective"][1] : m.objective,
      );
      await expect(page.locator(".briefing-panel + .lesson summary")).toContainText(locale === "de" ? "Lernhilfe" : "Learning");
      await expect(page.locator('[data-act="guide"]')).toHaveCount(1);
      await expect(page.locator("#worked-example")).toBeEmpty();
      if (slot === 6) {
        await expect(page.locator(".step-progress")).toContainText(locale === "de" ? "Schritt 2 / 2" : "Step 2 / 2");
        await expect(page.locator(".lesson summary")).toContainText("HAVING");
        await expect(page.locator(".carry-query")).toBeVisible();
      }
      await button("hint").click();
      await expect(page.locator("#hint-log p")).toHaveText(
        (locale === "de" ? copy["r" + slot + ".1"][1] : m.hints[0]).replaceAll("`", ""),
      );
      await button("hint").click();
      await expect(page.locator("#worked-example")).toBeEmpty();
      await button("hint").click();
      await page.locator("#worked-example summary").click();
      await expect(page.locator("#worked-example pre")).toHaveText(m.sql);
      await page.locator("#worked-example summary").click();
      await button("tables").click();
      if (slot === 0) {
        await page.locator(".table-archive > summary").click();
        await expect(page.locator(".archive-entry")).toHaveCount(7);
        await expect(page.locator(".archive-entry").nth(1).locator("tbody").first().locator("tr")).toHaveCount(6);
        await page.locator(".archive-entry").last().locator("summary").first().click();
        await expect(page.locator(".archive-entry").last()).toContainText("Power Module");
      }
      await expect(page.locator(".table-entry")).toHaveCount([1, 1, 2, 3, 3, 4, 4, 4][slot]);
      if (slot >= 5)
        await expect(
          page.locator(".table-entry").last().locator("tbody").first().locator("tr"),
        ).toHaveCount(slot === 7 ? 31 : 13);
      await button("close").click();
      await button("guide").click();
      await expect(page.locator("#guide-" + Math.min(slot, 6))).toBeVisible();
      await button("close").click();
      if ([0,6,7].includes(slot)) await page.screenshot({path:info.outputPath("lesson-"+locale+"-"+slot+".png"), fullPage:true});
      const editor = page.locator(".cm-content");
      if (slot === 6) await expect(editor).toContainText("COUNT");
      await editor.fill((locale === "en" ? m.sql : alternatives[slot]).replaceAll("\n", " "));
      await button("deck").click();
      const start = await page.evaluate(() => performance.now());
      await editor.press("Control+Enter");
      await page.waitForFunction(
        (i) =>
          document.querySelector("#result .pass") &&
          (i === 5
            ? document.querySelector("#deck .coverage")
            : document.querySelector('[data-act="transit-next"]')),
        slot,
        { timeout: 5000 },
      );
      times.push(Math.round((await page.evaluate(() => performance.now())) - start));
      if (slot === 4)
        await expect(page.locator(".band + span ~ div b").first()).toHaveText(
          locale === "de" ? "20,5 °C" : "20.5 °C",
        );
      if ([4, 5, 6, 7].includes(slot))
        await page.screenshot({
          path: info.outputPath("deck-" + locale + "-" + slot + ".png"),
          fullPage: true,
        });
      if (slot === 5) {
        await button("deck").click();
        continue;
      }
      await button("transit-next").click();
      if ([1, 4, 6, 7].includes(slot)) await film({ 1: 4, 4: 5, 6: 6, 7: 7 }[slot]);
    }
    console.log("Liftoff " + locale + " submission to receipt (ms)", times);
    if (locale === "en") await film(8);
    await expect(page.locator(".finale")).toContainText(copy.s8[locale === "en" ? 0 : 1]);
    await expect(page.locator(".finale")).toContainText("2 · 16 dB");
    await page.reload();
    await button("continue").click();
    await expect(page.locator(".finale")).toContainText("2 · 16 dB");
    const lang=locale==="de"?1:0;
    async function surfaceFilm(gate) {
      for (const [index,f] of surfaceFrames[gate].entries()){
        const frame=page.locator('[data-frame="'+gate+'-'+index+'"]');
        await expect(frame).toBeVisible();
        await expect(frame.locator("img")).toHaveAttribute("src",new RegExp(f.art+"$"));
        await expect.poll(()=>frame.locator("img").evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
        if(lang){await button("transit-skip").click();break;}
        await button("transit-forward").click();
      }
    }
    for(const [i,m] of surfaceLessons.entries()){
      if(i===0||i===8){
        await button("surface-enter").click();
        await surfaceFilm(i===0?"valley":"storm");
        await page.locator(".nova-tour [value=skip]").click();
      }
      await expect(page.locator(".transit-head h2")).toHaveText(surfaceText[m.id][lang]);
      await expect(page.locator("#instruction")).toHaveText(surfaceText[m.id+".goal"][lang].replaceAll("`",""));
      if(m.product) {
        await button("eng-book").click();
        await expect(page.locator(".recipes")).toContainText(m.product);
        await button("close").click();
      }
      await button("tables").click();
      await expect(page.locator(".table-entry")).toHaveCount([2,2,4,4,5,8,6,6,2,3,6,4,5,8,7,8][i]);
      await expect(page.locator(".archive-entry")).toHaveCount(i>=8?17:11);
      await button("close").click();
      await button("guide").click();
      await expect(page.locator(".guide-entry").first()).toContainText(surfaceText[m.id][lang]);
      await button("close").click();
      for(let j=0;j<3;j++)await button("hint").click();
      await page.locator("#worked-example summary").click();
      await expect(page.locator("#worked-example pre")).toHaveText(m.sql);
      await page.locator("#worked-example summary").click();
      if([0,5,7,10,13,15].includes(i))await page.screenshot({path:info.outputPath("mars-"+locale+i+".png"),fullPage:true});
      await page.locator(".cm-content").fill(m.sql.replaceAll("\n"," "));
      await button("transit-run").click();
      await expect(page.locator("#result .pass")).toContainText(surfaceText[m.id+".ok"][lang]);
      await button("deck").click();
      await expect(page.locator("#instruments details[open] table")).toBeVisible();
      await button("transit-next").click();
      const gate={1:"landing",5:"workshop",7:"sheltered",11:"sprout",15:"home"}[i];
      if(gate)await surfaceFilm(gate);
    }
    await expect(page.locator(".finale")).toContainText(surfaceText.complete[lang]);
    await expect(page.locator(".mars-facts code").first()).toHaveText("Copper");
    await page.reload();
    await button("continue").click();
    await expect(page.locator(".finale")).toContainText("Tide");
    await page.screenshot({path:info.outputPath("colony-"+locale+".png"),fullPage:true});
    expect(errors).toEqual([]);
  });
}
