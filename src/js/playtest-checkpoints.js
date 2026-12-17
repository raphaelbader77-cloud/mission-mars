// Checkpoints are ordinary, replayable save records. Only the playtest build
// imports this module. The worker validates them through its normal import path.
import {surfaceLessons, surfaceFrames} from "./surface-course.js";
import course from "../../content/transit.json" with {type:"json"};
import {reportId} from "./transit-session.js";
import flight from "../../content/missions.json" with { type: "json" };
import yard from "../../content/engineering.json" with { type: "json" };

import cinematics from "../../content/cinematics.json" with { type: "json" };
import { tourIds, filmFor } from "./engineering-session.js";

const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
const run = (sql) => ["run", sql];
function manufacture(product) {
  const recipe = yard.recipes.find(([name]) => name === product);
  const ingredients = Object.entries(recipe[2]).map(([name, n]) => "(" + quote(name) + "," + n + ")");
  return run("INSERT INTO crafting(material,quantity) VALUES " + ingredients.join(","));
}
const install = (product) => run("UPDATE spacecraft SET installed=TRUE WHERE system=" + quote(product));

// One reproducible path through the manufacturing tree. All quantities,
// deductions and unlocks are determined by the ordinary engineering rules.
function engineeringPrerequisites(mission) {
  if (mission <= 5) return yard.missions[mission - 1].queries.map(run);
  switch (mission) {
    case 6: return [run("INSERT INTO inventory(material,quantity,category) VALUES('Nickel',15,'Metal')")];
    case 7: return [run("UPDATE inventory SET quantity=quantity+10 WHERE material='Copper'")];
    case 8: return [run("DELETE FROM warehouse WHERE quality<30")];
    case 9: return [manufacture("Battery")];
    case 10: return [
      ...["Circuit Board", "Metal Frame", "Power Module"].map(manufacture), install("Power Module"),
    ];
    case 11: return [
      ["consult", "inventory"], ["consult", "recipes"],
      ...["Metal Frame", "Circuit Board", "Life Support"].map(manufacture), install("Life Support"),
      ...["Battery", "Circuit Board", "Circuit Board", "Navigation System"].map(manufacture), install("Navigation System"),
    ];
    default: throw new Error("Missing engineering checkpoint prerequisites for mission " + mission);
  }
}

function engineeringCheckpoint(target) {
  const events = [["start", "assembly-v2"], ["scene", "skip"]];
  for (let mission = 1; mission <= target; mission++) {
    if (filmFor[mission]) events.push(["scene", "skip"]);
    if (tourIds[mission]) events.push(["tour", tourIds[mission]]);
    if (mission < target) events.push(...engineeringPrerequisites(mission), ["next", mission === 11 ? "airlock" : null]);
  }
  return events;
}
function transitCheckpoint(save, target) {
  const events = [
    ["start", "transit-v1"],
    ["scene", "opening", 2, 2, true],
  ];
  for (let i = 0; i < course.lessons.length; i++) {
    const mission = [1, 2, 3, 4, 5, 6, 6, 7][i];
    if (mission === target) break;
    const { sql, id } = course.lessons[i];
    events.push(["pass", ...reportId(i), sql]);
    if (i === 5) continue;
    events.push(["next", id]);
    const scene = { 2: "departure", 5: "crossing", 6: "approach" }[mission];
    if (scene) events.push(["scene", scene, 0, 0, true]);
  }
  if(target===8)events.push(["scene","ending",1,1,true]);
  const engineering = engineeringCheckpoint(12);
  engineering.push(
    run(yard.missions[11].queries[0]),
    run("INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',2,'Supply')"),
    run("INSERT INTO crafting VALUES('Seal Kit',2),('Nickel',1)"),
    run("UPDATE spacecraft SET verified=TRUE WHERE installed"),
    ["next", null],
    ["scene", "skip"],
  );
  return { ...save, version: 5, engineering, transit: { version: "transit-v1", events } };
}
function surfaceCheckpoint(save,chapter,mission){
  const events=[];
  const skip=id=>{
    const last=surfaceFrames[id].length-1;
    events.push(["scene",id,last,last,true]);
  };
  for (const [i,m] of surfaceLessons.entries()) {
    if(i===0||i===8){
      events.push(["enter",m.chapter]);
      skip(i===0?"valley":"storm");
    }
    if(i===(chapter===4?0:8)+mission-1)break;
    events.push(["pass",m.id,m.sql],["next",m.id]);
    const gate={1:"landing",5:"workshop",7:"sheltered",11:"sprout"}[i];
    if(gate)skip(gate);
  }
  return {...transitCheckpoint(save,8),version:6,surface:{version:"surface-v2",events}};
}
export function missionCheckpoint(previous, { chapter, mission }) {
  const total = chapter === 1 ? flight.length : chapter === 2 ? yard.missions.length : chapter===3 ? 7 : [4,5].includes(chapter) ? 8 : 0;
  if (!Number.isInteger(mission) || mission < 1 || mission > total)
    throw new Error("Choose a playable chapter and mission.");
  const inYard = chapter >= 2;
  const state = {
    ...previous.state, started: true, intro_seen: true, tour_seen: true, intro_frame: cinematics.intro.length - 1,
    current: inYard ? flight.length : mission, completed: inYard ? flight.length : mission - 1,
    crew_ids: inYard ? [1,2,4,6,11] : [], pending_film: 0, pilot: inYard ? "brown" : "",
  };
  delete state.final_reports;
  const save = { format: previous.format, roster: previous.roster, version: 3, state };
  if(chapter>=4)return surfaceCheckpoint(save,chapter,mission);
  if(chapter===3)return transitCheckpoint(save,mission);
  return inYard ? { ...save, version: 4, engineering: engineeringCheckpoint(mission) } : save;
}
