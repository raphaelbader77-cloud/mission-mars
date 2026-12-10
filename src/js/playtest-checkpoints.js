// Checkpoints are ordinary, replayable save records. Only the playtest build
// imports this module. The worker validates them through its normal import path.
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
export function missionCheckpoint(previous, { chapter, mission }) {
  const total = chapter === 1 ? flight.length : chapter === 2 ? yard.missions.length : 0;
  if (!Number.isInteger(mission) || mission < 1 || mission > total)
    throw new Error("Choose a playable chapter and mission.");
  const inYard = chapter === 2;
  const state = {
    ...previous.state, started: true, intro_seen: true, tour_seen: true, intro_frame: cinematics.intro.length - 1,
    current: inYard ? flight.length : mission, completed: inYard ? flight.length : mission - 1,
    crew_ids: inYard ? [1,2,4,6,11] : [], pending_film: 0, pilot: inYard ? "brown" : "",
  };
  delete state.final_reports;
  const save = { format: previous.format, roster: previous.roster, version: 3, state };
  return inYard ? { ...save, version: 4, engineering: engineeringCheckpoint(mission) } : save;
}
