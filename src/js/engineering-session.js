import data from "../../content/engineering.json" with { type: "json" };
import { inspectSQL } from "./engineering-sql.js";
import {
  seedTables, expandWarehouse,
  localTables,
  snapshot,
  unlockRecipes,
  adjustStock,
  readReport,
} from "./engineering-tables.js";

const initial = () => ({
  mission: 1,
  step: 0,
  passed: false,
  scene: "opening",
  frame: 0,
  tours: [],
  made: {},
  inspected: [],
  done: false,
});
export function engineeringLesson(s) {
  if (s.mission === 12 && !s.airlock) return s.inspection ? data.archivedInspection : data.legacyInspection;
  return data.missions[s.mission - 1];
}
export const tourIds = {
  1: "inventory",
  6: "changes",
  9: "manufacturing",
  10: "assembly",
};
export const filmFor = { 6: "delivery", 11: "power", 12: "alarm" };
const writable = (mission, step, name, type, inspection, airlock) => {
  if (mission === 12 && airlock) {
    if (step === 1) return name === "inventory" && type === "insert";
    if (step === 2) return name === "crafting" && ["insert","update","delete"].includes(type);
    return step === 3 && name === "spacecraft" && type === "update";
  }
  if (mission === 12 && inspection) {
    if (step === 6) return name === "crafting" && ["insert","update","delete"].includes(type);
    return [[3,"inventory","insert"],[4,"inventory","update"],[5,"warehouse","delete"],[7,"spacecraft","update"]]
      .some(([index,table,op]) => index === step && name === table && type === op);
  }
  if (name === "crafting")
    return (
      [9, 10, 11].includes(mission) &&
      ["insert", "update", "delete"].includes(type)
    );
  if (name === "inventory")
    return (
      (type === "insert" &&
        (mission === 6 || (mission === 12 && step === 3))) ||
      (type === "update" && mission === 7)
    );
  if (name === "warehouse") return mission === 8 && type === "delete";
  return (
    name === "spacecraft" &&
    type === "update" &&
    ([10, 11].includes(mission) || (mission === 12 && step === 4))
  );
};
function usesWildcard(node, wildcard) {
  if (!node || typeof node !== "object") return false;
  if (
    ["LIKE", "ILIKE"].includes(node.op) &&
    node.right?.type === "string" &&
    node.right.value.includes(wildcard)
  )
    return true;
  return Object.values(node).some((n) => usesWildcard(n, wildcard));
}
function diff(before, after) {
  const changes = [];
  for (const [name, id] of [
    ["inventory", "material"],
    ["warehouse", "item"],
    ["spacecraft", "system"],
  ]) {
    for (const key of new Set(
      [...before[name], ...after[name]].map((r) => r[id]),
    )) {
      const a = before[name].find((r) => r[id] === key),
        b = after[name].find((r) => r[id] === key);
      if (!a || !b)
        changes.push({
          name,
          key,
          kind: a ? "removed" : "added",
          before: a,
          after: b,
        });
      else
        for (const column of Object.keys(b).filter((k) => a[k] !== b[k]))
          changes.push({
            name,
            key,
            kind: "updated",
            column,
            before: a[column],
            after: b[column],
          });
    }
  }
  return changes;
}

// The durable record contains accepted commands only. Restoring replays them against
// freshly seeded SQL tables, including every stock deduction and physical installation.
export class EngineeringSession {
  constructor(decide) {
    this.decide = decide;
    this.events = [];
    this.state = null;
    this.rows = null;
    this.checkpoint = 0;
  }
  fork() {
    const copy = new EngineeringSession(this.decide);
    copy.events = this.events.slice();
    copy.state = structuredClone(this.state);
    copy.rows = this.rows;
    copy.checkpoint = this.checkpoint;
    return copy;
  }
  view() {
    return this.state ? { ...this.state, rows: this.rows } : null;
  }
  async restore(tx, events) {
    if (!Array.isArray(events))
      throw new Error("Incomplete engineering record.");
    this.events = [];
    this.state = null;
    this.rows = null;
    this.checkpoint = 0;
    for (const entry of events) {
      if (
        !Array.isArray(entry) ||
        entry.length !== 2 ||
        !["start", "upgrade", "scene", "tour", "run", "next", "consult"].includes(entry[0])
      )
        throw new Error("Unsupported engineering record.");
      const length = this.events.length;
      await this.command(tx, ...entry, true);
      if (this.events.length !== length + 1)
        throw new Error("Inconsistent engineering record.");
    }
  }
  async upgrade(tx) {
    const s=this.state;
    if (!s || s.modern || s.mission === 12) return;
    await expandWarehouse(tx, s.mission > 8 || (s.mission === 8 && s.passed));
    s.modern = true;
    this.rows = await snapshot(tx);
    this.events.push(["upgrade",null]);
  }
  async command(tx, action, value = null, replay = false) {
    if (action === "reset-mission") {
      if (!this.state) throw new Error("Start engineering first.");
      const keep = this.events.slice(0, this.checkpoint);
      const modern = this.state.modern;
      await this.restore(tx, keep);
      if (modern) await this.upgrade(tx);
      return { message: "Mission checkpoint restored." };
    }
    if (action === "restart") {
      this.events = [];
      this.state = null;
      action = "start";
      value = null;
    }
    if (action === "start") {
      if (this.state) return {};
      if (!replay) value = "assembly-v2";
      const modern = value === "assembly-v2";
      await seedTables(tx, modern);
      this.state = {...initial(), modern};
      this.rows = await snapshot(tx);
    } else {
      const s = this.state;
      if (!s || s.done) throw new Error("No active engineering assignment.");
      if (action === "upgrade") { await this.upgrade(tx); return {}; }
      if (action === "scene") {
        if (!s.scene || !["back", "next", "skip"].includes(value))
          throw new Error("No pending transmission.");
        const count = data.scenes[s.scene].length;
        if (value === "back" && !s.frame)
          throw new Error("At the first frame.");
        if (value === "back") s.frame--;
        else if (value === "next" && s.frame + 1 < count) s.frame++;
        else {
          s.done = s.scene === "ending";
          s.frame = 0;
          s.scene = null;
        }
      } else if (action === "tour") {
        if (
          !Object.entries(tourIds).some(
            ([m, id]) => Number(m) <= s.mission && id === value,
          )
        )
          throw new Error("Tutorial unavailable.");
        if (s.tours.includes(value)) return {};
        s.tours.push(value);
      } else if (action === "consult") {
        // Original version-4 records used null for opening the recipe book.
        const section = value ?? "recipes";
        if (!["inventory", "recipes"].includes(section))
          throw new Error("Unknown inventory section.");
        if (
          s.mission !== 11 ||
          s.passed ||
          s.scene ||
          s.inspected.includes(section)
        )
          return {};
        s.inspected.push(section);
        if (
          s.inspected.length === 2 &&
          this.rows.spacecraft.every((r) => r.installed)
        )
          s.passed = true;
      } else if (action === "next") {
        if (!s.passed || s.scene)
          throw new Error("Complete the current assignment first.");
        if (s.mission === 12) s.scene = "ending";
        else {
          if (s.mission === 11) {
            if (!replay) value = s.modern ? "airlock" : "inspection";
            s.airlock = value === "airlock";
            if (s.airlock) {
              for (const schema of ["engineering","engineering_probe"])
                await tx.exec("UPDATE "+schema+".warehouse SET quality=15 WHERE item='Hatch Seal'");
            }
            s.inspection = value === "inspection";
            if (s.inspection) await tx.exec(`UPDATE engineering.warehouse SET quality=24 WHERE item='Solar Cable';
              UPDATE engineering_probe.spacecraft SET verified=true WHERE system IN ('Power Module','Life Support');
              UPDATE engineering_probe.spacecraft SET installed=true WHERE system='Navigation System'`);
          }
          s.mission++;
          s.step = 0;
          s.passed = false;
          s.scene = s.mission === 12 && !s.airlock ? null : filmFor[s.mission] ?? null;
          if (s.mission !== 12 || s.inspection || s.airlock) await unlockRecipes(tx, s.mission);
          this.rows = await snapshot(tx);
        }
      } else if (action === "run") {
        if (s.passed || s.scene)
          throw new Error(
            "Continue the transmission to open the next work order.",
          );
        await localTables(tx);
        const before = this.rows,
          statements = inspectSQL(value, s.mission);
        let answer = {};
        for (const stmt of statements) {
          if (this.state.passed)
            throw new Error(
              "The work order is complete. Send the next operation separately.",
            );
          answer = await this.operate(tx, stmt);
        }
        answer.changes = diff(before, this.rows);
        if (answer.changed || statements.length > 1)
          this.events.push([action, value]);
        return answer;
      } else throw new Error("Unknown engineering command.");
    }
    this.events.push([action, value]);
    if (action === "start" || (action === "next" && !this.state.passed))
      this.checkpoint = this.events.length;
    return {};
  }
  async operate(tx, stmt) {
    const s = this.state,
      before = this.rows;
    let report = {},
      after = before;
    const lesson = engineeringLesson(s);
    if (stmt.type === "select") {
      const reference = lesson.queries[s.step];
      report = await readReport(tx, stmt, reference);
      if (
        s.mission === 3 &&
        !usesWildcard(stmt.filter, s.step === 0 ? "%" : "_")
      )
        report.match = false;
    } else {
      if (!writable(s.mission, s.step, stmt.name, stmt.type, s.inspection,s.airlock))
        throw new Error(
          "This table is protected for the current work order. No changes were saved.",
        );
      await tx.query(stmt.sql);
      after = await snapshot(tx);
    }
    // The three bench reports are independent. Compare pending reports on both
    // datasets and credit whichever request the player actually answered.
    let assessed = s;
    if (s.inspection && s.step < 3 && stmt.type === "select" && !report.match) {
      for (const index of [0, 1, 2]) {
        if (index === s.step || s.inspections?.includes(index)) continue;
        const other = await readReport(tx, stmt, lesson.queries[index]);
        if (other.match) {
          assessed = {...s, step:index};
          report = other;
          break;
        }
      }
    }
    const [next, decision] = await this.decide(
      assessed,
      { name: stmt.name, type: stmt.type },
      before,
      after,
      report,
    );
    for (const [item, amount, category] of decision.stock)
      await adjustStock(tx, item, amount, category);
    if (decision.clear) await tx.exec("DELETE FROM engineering.crafting");
    this.state = next;
    this.rows = decision.stock.length ? await snapshot(tx) : after;
    const success =
      decision.advance ||
      Boolean(decision.product) ||
      (stmt.name === "spacecraft" && stmt.type === "update");
    const gradedReport =
      stmt.type === "select" &&
      Boolean(lesson.queries[s.step]);
    return {
      ...decision,
      accepted: success || (gradedReport ? false : null),
      preview: report.preview,
    };
  }
}
