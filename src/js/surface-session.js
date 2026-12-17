import { manufacture, openWorkshop, trayInsert } from "./surface-workshop.js";
import data from "../../content/surface-data.json" with { type: "json" };
import { surfaceLessons as lessons, surfaceFrames } from "./surface-course.js";
import { analyseReport, matches, options, tuples } from "./transit-sql.js";

const ensure = (ok) => {
  if (!ok) throw new Error("invalid");
};
const version = "surface-v2";

// Rebuild the extra prerequisites only for milestones already solved on v1.
// A player still working on one of those milestones gets the new missions first.
function migrate(record) {
  ensure(
    Array.isArray(record.events) &&
      record.events.length <= 26 &&
      Object.keys(record).length === 2,
  );
  const events = [];
  const added = { shelter: [4, 5, 6], prime: [10], harvest: [12, 13, 14] };
  for (const event of record.events) {
    ensure(Array.isArray(event));
    const [op, id] = event;
    ensure(
      op !== "stage" &&
        id !== "workshop" &&
        ![4, 5, 6, 10, 12, 13, 14].some((i) => lessons[i].id === id),
    );
    if (op === "pass" && Object.hasOwn(added, id)) {
      for (const slot of added[id]) {
        const lesson = lessons[slot];
        events.push(["pass", lesson.id, lesson.sql], ["next", lesson.id]);
        if (slot === 5) events.push(["scene", "workshop", 0, 0, true]);
      }
    }
    if (op === "scene" && id === "home" && event[4] === true) {
      ensure(event.length === 5 && event[2] === 1 && event[3] === 1);
      events.push(["scene", "home", 4, 4, true]);
    } else events.push(event);
  }
  return { version, events };
}
const visible = (slot) =>
  Object.keys(data.tables).filter((k) => data.tables[k][0] <= slot);
const schemaNames = (practice) =>
  ["mars", "mars_probe", "mars_edge"].map((schema) =>
    practice ? "practice_" + schema : schema,
  );
const setSchema = (tx, name) =>
  tx.exec("SET LOCAL search_path TO " + name + ",pg_catalog");
const preview = (r) => ({
  columns: r.fields.map((f) => f.name),
  rows: tuples(r),
});

async function seed(tx, crew, practice) {
  for (const [index, schema] of schemaNames(practice).entries()) {
    const fixture =
      index === 2
        ? {
            ...data.probe,
            // No safe valley, no complete pair and no circuit meeting both minima.
            scans: data.probe.scans.map(([id, site, slope, ice]) => [
              id,
              site,
              slope,
              ice + 1,
            ]),
            crates: data.probe.crates.filter((row) => row[2] === "Shell"),
            yields: data.probe.yields.map(([id, loop, day, meals, water]) => [
              id,
              loop,
              day,
              day === 2 ? 5 : meals,
              water,
            ]),
          }
        : index
          ? data.probe
          : data.live;
    await tx.exec(
      "DROP SCHEMA IF EXISTS " + schema + " CASCADE; CREATE SCHEMA " + schema,
    );
    await setSchema(tx, schema);
    for (const [name, [, columns]] of Object.entries(data.tables)) {
      await tx.exec("CREATE TABLE " + name + " (" + columns + ")");
      const rows =
        name === "pioneers" ? crew.map((p, i) => [i, p.name]) : fixture[name];
      const values = [];
      const placeholders = rows.map(
        (row) => "(" + row.map((v) => "$" + values.push(v)).join(",") + ")",
      );
      await tx.query(
        "INSERT INTO " + name + " VALUES " + placeholders.join(","),
        values,
      );
    }
  }
}
const fields = Object.fromEntries(
  Object.entries(data.tables).map(([name, [, ddl]]) => [
    name,
    ddl
      .split(", ")
      .filter((c) => !c.startsWith("UNIQUE"))
      .map((c) => c.split(" ")[0]),
  ]),
);

// Both schemas and the save share one transaction. A failed probe also undoes
// a live write. Only the trial report can update the water circuits.
export async function gradeSurface(tx, slot, input, practice = false) {
  const tables = Object.fromEntries(
    visible(slot)
      .filter((k) => slot < 8 || data.tables[k][0] >= 8)
      .map((name) => [name, fields[name]]),
  );
  const analyse = (sql) => analyseReport(sql, tables, true, slot === 11);
  await tx.exec("SAVEPOINT surface_attempt");
  let result;
  try {
    const actual = analyse(input),
      expected = analyse(lessons[slot].sql);
    await tx.exec("SET LOCAL statement_timeout='1500ms'");
    for (const [i, schema] of schemaNames(practice).entries()) {
      if (i === 2 && ![1, 7, 11, 15].includes(slot)) continue;
      await setSchema(tx, schema);
      let a, b;
      if (actual.write) {
        b = await tx.query(
          "SELECT loop,energy_kwh FROM loops WHERE sealed AND energy_kwh <= 18 ORDER BY loop",
          [],
          options,
        );
        await tx.query(actual.sql);
        a = await tx.query(
          "SELECT loop,energy_kwh FROM loops WHERE active ORDER BY loop",
          [],
          options,
        );
      } else {
        a = await tx.query(actual.sql, [], options);
        result ??= preview(a);
        if (expected.write) throw new Error("read");
        if (
          expected.order.length &&
          (actual.cap !== 1 ||
            expected.order.some(
              ([key, dir], j) =>
                actual.order[j]?.[0] !== key || actual.order[j]?.[1] !== dir,
            ))
        )
          throw new Error("order");
        b = await tx.query(expected.sql, [], options);
      }
      if (!matches(a, b, !!expected.order?.length))
        throw new Error(i ? "probe" : "wrong");
      result ??= preview(a);
    }
    await tx.exec("RELEASE SAVEPOINT surface_attempt");
    return { accepted: true, preview: result };
  } catch (e) {
    await tx.exec(
      "ROLLBACK TO SAVEPOINT surface_attempt; RELEASE SAVEPOINT surface_attempt",
    );
    const reason =
      { 42702: "ambiguous", 42703: "fields", 57014: "timeout", 42803: "shape" }[
        e.code
      ] ??
      (["probe", "wrong", "fields", "read", "order", "policy"].includes(
        e.message,
      )
        ? e.message
        : "syntax");
    return { accepted: false, reason, preview: result };
  }
}

export class SurfaceSession {
  constructor(decide, practice = false) {
    this.decide = decide;
    this.practice = practice;
    this.state = null;
    this.events = [];
  }
  fork() {
    const next = new SurfaceSession(this.decide, this.practice);
    next.events = this.events.slice();
    next.state = this.state;
    return next;
  }
  view() {
    return this.state;
  }
  pack() {
    return { version, events: this.events };
  }
  async inspect(database) {
    const [schema] = schemaNames(this.practice);
    const cols = await database.describe(schema);
    const output = [];
    for (const table of visible(this.state.slot)) {
      const { rows } = await database.pg.query(
        "SELECT * FROM " + schema + "." + table + " ORDER BY 1",
        [],
        { rowMode: "array" },
      );
      output.push({
        table,
        columns: cols[table],
        rows,
        archived: this.state.chapter === 5 && data.tables[table][0] < 8,
      });
    }
    return output;
  }
  async enter(tx, trip, chapter) {
    this.state = this.decide(this.state, "enter", chapter, trip);
    if (chapter === 4) await seed(tx, trip.crew, this.practice);
    this.events.push(["enter", chapter]);
  }
  frame(e) {
    this.state = this.decide(this.state, ...e);
    if (this.events.at(-1)?.[0] === "scene") this.events.pop();
    this.events.push(e);
  }
  scene(move) {
    ensure(["skip", "next", "back"].includes(move));
    const { scene, frame, high } = this.state;
    const last = surfaceFrames[scene].length - 1;
    const ack = move === "skip" || (move === "next" && frame === last);
    const to = ack ? last : frame + (move === "next" ? 1 : -1);
    this.frame(["scene", scene, Math.max(high, to), to, ack]);
  }
  next(id) {
    ensure(lessons[this.state.slot].id === id);
    this.state = this.decide(this.state, "next");
    this.events.push(["next", id]);
  }
  async run(tx, sql) {
    const s = this.state;
    ensure(!s.scene && !s.done && !s.passed);
    const lesson = lessons[s.slot];
    const [schema] = schemaNames(this.practice);
    let answer;
    if (lesson.product) {
      await setSchema(tx, schema);
      answer = await manufacture(tx, lesson, sql, (rows) =>
        this.decide(s, "match", rows),
      );
    } else {
      answer = await gradeSurface(tx, s.slot, sql, this.practice);
      if (lesson.id === "recover" && answer.accepted) {
        await setSchema(tx, schema);
        answer.rows = await openWorkshop(tx, answer.preview);
      }
    }
    if (answer.rows) {
      this.state = { ...s, rows: answer.rows };
      delete answer.rows;
    }
    if (answer.partial) {
      if (this.events.at(-1)?.[0] === "stage") this.events.pop();
      const tray = this.state.rows.crafting;
      if (tray.length) this.events.push(["stage", lesson.id, trayInsert(tray)]);
    }
    if (answer.accepted) {
      this.state = this.decide(this.state, "pass", answer.preview);
      this.events.push(["pass", lesson.id, sql]);
    }
    return answer;
  }
  checkpoint(chapter, mission) {
    const i = this.events.findIndex(([op, id]) =>
      mission
        ? ["pass", "stage"].includes(op) &&
          id === lessons[(chapter === 4 ? 0 : 8) + mission - 1]?.id
        : op === "enter" && id === chapter,
    );
    ensure(
      i >= 0 ||
        (mission === this.state.mission &&
          chapter === this.state.chapter &&
          !this.state.scene),
    );
    return {
      version,
      events: this.events.slice(0, i < 0 ? undefined : mission ? i : i + 1),
    };
  }
  async restore(tx, trip, record) {
    if (record?.version === "surface-v1") record = migrate(record);
    ensure(
      record?.version === version &&
        Object.keys(record).length === 2 &&
        Array.isArray(record.events) &&
        record.events.length > 0 &&
        record.events.length <= 44,
    );
    this.state = null;
    this.events = [];
    for (const e of record.events) {
      ensure(Array.isArray(e));
      const [op, id, sql] = e;
      if (op === "enter") await this.enter(tx, trip, id);
      else if (op === "scene" && e.length === 5) this.frame(e);
      else if (op === "stage") ensure((await this.run(tx, sql)).partial);
      else if (op === "pass") ensure((await this.run(tx, sql)).accepted);
      else if (op === "next") this.next(id);
      else throw new Error("invalid");
    }
    ensure(JSON.stringify(this.events) === JSON.stringify(record.events));
  }
}
