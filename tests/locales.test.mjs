import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const read = name => JSON.parse(readFileSync("content/"+name+".json","utf8"));
const translations = name => read("locales/de/"+name);
const flight = read("missions"), yard = read("engineering");
const words = {de:0, messages:0};
function check(en, de, path) {
  if (typeof en === "string") {
    assert.equal(typeof de,"string",path);
    assert.ok(de.trim() && !de.includes("ß"),path);
    assert.deepEqual(de.match(/\{\w+\}/g)?.sort(),en.match(/\{\w+\}/g)?.sort(),path);
    words.de++;
  } else {
    assert.equal(en.length,de.length,path);
    en.forEach((v,i)=>check(v,de[i],path+"."+i));
  }
}
function fields(source, de, keys, prefix) {
  for(const key of keys) check(source[key],de[key],prefix+"."+key);
}
test("every authored objective, hint, story frame, guide and interface key has Swiss Standard German copy",()=>{
  const c=translations("crew"), e=translations("engineering"),g=translations("guide");
  flight.forEach((m,i)=>{
    fields(m,c[i],["title","task","dialogue","hints","reward"],"crew."+m.id);
    m.reports?.forEach((r,j)=>fields(r,c[i].reports[j],["label","dialogue","task","hints"],"report."+r.id));
  });
  yard.missions.forEach((m,i)=>fields(m,e[i],["title","objectives","dialogue","hints","lesson","explanation","result","reward",...(m.phaseDialogue?["phaseDialogue"]:[]),...(m.followup?["followup"]:[]),...(m.labels?["labels"]:[])],"yard."+i));
  read("guide").forEach((m,i)=>fields(m,g[i],["name","explanation","result","mistake"],"guide."+i));
  const film=read("cinematics"), captions=translations("cinematics");
  film.intro.forEach((s,i)=>fields(s,captions.intro[i],["alt","text"],"intro."+i));
  for(const [id,s] of Object.entries(film.milestones)) fields(s,captions.milestones[id],["title","text","alt"],"film."+id);
  for(const [id,frames] of Object.entries(yard.scenes)) frames.forEach((f,i)=>check(f.slice(1),translations("engineering-scenes")[id][i].slice(1),"yard.film."+id+i));
  check(read("chapters"),translations("chapters"),"directory");
  for(const file of readdirSync("content/locales").filter(f=>f.endsWith(".json"))) {
    for(const [key,[en,de]] of Object.entries(read("locales/"+file.slice(0,-5)))) {
      check(en,de,key); words.messages++;
    }
  }
  const forms=read("locales/plurals/forms");
  for(const [key,{one:[en,de]}] of Object.entries(forms)) check(en,de,key+".one");
  const legacy=translations("legacy");
  fields(yard.legacyInspection,legacy,["title","dialogue","objectives","lesson","explanation","hints"],"legacy");
  console.log(words.de+" checked translations, including "+words.messages+" interface, glossary and feedback messages.");
});
