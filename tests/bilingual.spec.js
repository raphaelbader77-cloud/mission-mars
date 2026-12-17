import {chapterLessons} from "../src/js/surface-course.js";
import marsCopy from "../content/locales/surface.json" with {type:"json"};
const surfaceTitles=n=>chapterLessons(n).map(m=>({title:marsCopy[m.id][1]}));
import {missions as transit} from "../src/js/transit-course.js";
import copy from "../content/locales/transit.json" with {type:"json"};
const deTransit=transit.map(m=>({title:copy[m.id][1]}));
import { expect, test } from "@playwright/test";
import crew from "../content/missions.json" with {type:"json"};
import yard from "../content/engineering.json" with {type:"json"};
import deCrew from "../content/locales/de/crew.json" with {type:"json"};
import deYard from "../content/locales/de/engineering.json" with {type:"json"};

const url = process.env.MARS_LIVE_URL || "http://127.0.0.1:4191/mission-mars/";
const act = (p,name) => p.locator('[data-act="'+name+'"]:visible').last();
const editor = p=>p.locator(".cm-content");
const lang = (p,id)=>p.locator("dialog[open] .language-select, body:not(:has(dialog[open])) header .language-select").selectOption(id);
async function jump(p,c,m) {
  await act(p,"chapters").click();
  const tabs=p.locator('dialog [data-act="dev-chapter"]');
  await expect(tabs).toHaveCount(5,{timeout:45000});
  await tabs.nth(c-1).click();
  await p.locator('[data-act="dev-jump"][data-chapter="'+c+'"][data-mission="'+m+'"]').click();
  await expect(p.locator("#dialog")).not.toBeVisible({timeout:45000});
  await expect(p.locator(".mission-heading h2,.eng-head h2,.transit-head h2")).toHaveText((c===1?deCrew:c===2?deYard:c===3?deTransit:surfaceTitles(c))[m-1].title);
  await expect(p.locator(".cm-editor")).toBeVisible();
}
async function submit(p,sql,chapter) {
  const receipt = p.locator(chapter===1?"#result":"#eng-result");
  await editor(p).fill(sql);
  const previous=chapter===2 ? await receipt.elementHandle() : null;
  await act(p,chapter===1?"run":"eng-run").click();
  if(previous) await expect.poll(()=>previous.evaluate(el=>el.isConnected)).toBe(false);
  await expect(receipt.locator(chapter===1?".pass":"p").first()).toBeVisible();
}
test.use({locale:"de-CH"});
test("bilingual flight deck keeps editor, tutorials, inventory and inspection checkpoints", async ({page:p},info)=>{
  test.setTimeout(240000);
  const errors=[]; p.on("pageerror",e=>errors.push(e.message));
  await p.goto(url);
  await expect(act(p,"new")).toHaveText("Neues Spiel");
  await lang(p,"en"); await expect(act(p,"new")).toHaveText("New Game");
  await p.screenshot({path:info.outputPath("menu-en.png")});
  await lang(p,"de"); await p.screenshot({path:info.outputPath("menu-de.png")});
  await act(p,"settings").click();
  await expect(p.locator("dialog .score-volume")).toBeVisible({timeout:45000});
  await lang(p,"en"); await expect(p.locator("#dialog-title")).toHaveText("Settings");
  await lang(p,"de"); await act(p,"close").click();
  await act(p,"new").click();
  const first=p.locator("#frame-title");
  await expect(first).toContainText("einziges Zuhause",{timeout:45000});
  await lang(p,"en"); await expect(first).toContainText("only home");
  await act(p,"film-skip").click(); await expect(act(p,"film-next")).toHaveText("Open workstation"); await act(p,"film-next").click();
  await expect(p.locator(".nova-tour")).toBeVisible();
  await p.locator('.nova-tour [value="next"]').click();
  await lang(p,"de"); await expect(p.locator("#tour-title")).toHaveText("Einsatzbesprechung");
  await p.locator('.nova-tour [value="skip"]').click();
  for(const [chapter,list] of [[1,deCrew],[2,deYard],[3,deTransit],[4,surfaceTitles(4)],[5,surfaceTitles(5)]]) for(const [index,m] of list.entries()){
    await jump(p,chapter,index+1);
    await expect(p.locator(".mission-heading h2,.eng-head h2,.transit-head h2")).toHaveText(m.title);
    await act(p,"hint").click();
    await expect(p.locator("#hint-log p")).not.toBeEmpty();
    await expect(p.locator("#hint-btn")).toHaveText("Hinweis 2 von 3 anzeigen");
  }
  await jump(p,1,9);
  async function revealSolution(sql) {
    for (let i = 0; i < 3; i++) await act(p, "hint").click();
    await p.locator("#worked-example summary").click();
    await expect(p.locator("#worked-example pre").first()).toHaveText(sql);
  }
  // File the two independent reports in reverse order.
  await p.locator('[data-report="watch"]').click();
  await revealSolution(crew[8].reports[1].solution);
  await submit(p,crew[8].reports[1].solution,1);
  await expect(p.locator(".step-progress")).toContainText("Schritt 2 / 3");
  await expect(p.locator("#worked-example")).toBeEmpty();
  await expect(p.locator('[data-report="watch"]')).toBeDisabled();
  await p.reload(); await act(p,"continue").click();
  await expect(p.locator('[data-report="watch"]')).toBeDisabled();
  await editor(p).fill("SELECT DISTINCT role");
  await lang(p,"en"); await expect(editor(p)).toHaveText("SELECT DISTINCT role");
  await p.screenshot({path:info.outputPath("crew-final-en.png")});
  await lang(p,"de"); await p.screenshot({path:info.outputPath("crew-final-de.png")});
  await submit(p,crew[8].reports[0].solution,1);
  await expect(p.locator('[data-report="coverage"]')).toBeDisabled();
  await revealSolution(crew[8].solution);
  await submit(p,crew[8].solution,1);
  await expect(act(p,"next")).toHaveText("Besatzung ansehen");
  await jump(p,2,12);
  const q=yard.missions[11].queries;
  await revealSolution(q[0]+";");
  const steps=[q[0],"INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',2,'Supply')"];
  for(const [i,sql] of steps.entries()){
    await submit(p,sql,2);
    await expect(p.locator("#worked-example")).toBeEmpty();
    await expect(p.locator(".objective .eyebrow")).toContainText((i+2)+" / 4");
  }
  await submit(p,"INSERT INTO crafting VALUES ('Nickel',1)",2);
  await expect(p.locator("#station")).toContainText("Nickel × 1");
  await act(p,"inventory").click(); await p.locator('[data-section="recipes"]').click();
  await expect(p.locator("dialog")).toContainText("Schleusendichtung (Hatch Seal)");
  await lang(p,"en"); await expect(p.locator("dialog")).toContainText("Hatch Seal");
  await act(p,"close").click(); await expect(editor(p)).toContainText("'Nickel'");
  await p.screenshot({path:info.outputPath("inspection-en.png")});
  await p.reload(); await act(p,"continue").click();
  await expect(p.locator("#station")).toContainText("Nickel × 1");
  await lang(p,"de"); await p.setViewportSize({width:390,height:844});
  await p.locator(".challenge-list summary").click();
  await expect(p.locator(".challenge-list li")).toHaveCount(4);
  expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await p.screenshot({path:info.outputPath("inspection-mobile-de.png"),fullPage:true});
  await p.setViewportSize({width:1280,height:850});
  await p.evaluate(()=>window.scrollTo(0,0));
  await expect(p.locator(".cm-placeholder")).toHaveText("Schreibe hier deine SQL-Abfrage …");
  await p.screenshot({path:info.outputPath("inspection-de.png")});
  await submit(p,"INSERT INTO crafting VALUES ('Seal Kit',2)",2);
  await expect(p.locator(".manufactured")).toContainText("gefertigt");
  await expect(p.locator(".objective .eyebrow")).toContainText("4 / 4");
  await submit(p,"UPDATE spacecraft SET verified=true WHERE installed",2);
  await expect(p.locator(".step-progress")).toContainText("Alle Schritte erledigt");
  await act(p,"eng-next").click();
  await expect(first).toContainText("Eine Zukunft");
  await act(p,"eng-forward").click(); await expect(p.locator(".launch-manifest")).toContainText("Freigegeben");
  expect(errors).toEqual([]);
});
