import { gates } from "./transit-course.js";
import course from "../../content/transit.json" with { type: "json" };
import { grade, seedTransit, unlockTransit, openLogs } from "./transit-sql.js";

const version = "transit-v1";
export const reportId = (slot) => [
  course.lessons[slot].id,
  { 5: "A", 6: "B" }[slot] ?? null,
];
const assert = (valid) => {
  if (!valid) throw new Error("invalid");
};
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export class TransitSession {
  constructor(decide) {
    this.decide = decide;
    this.state = null;
    this.events = [];
  }
  fork() {
    const copy = new TransitSession(this.decide);
    copy.state = this.state;
    copy.events = this.events.slice();
    return copy;
  }
  pack() {
    return { version, events: this.events };
  }
  view() {
    const s = this.state;
    if (!s) return null;
    return {
      ...s,
      starter:
        s.slot === 6
          ? this.events.find((e) => e[0] === "pass" && e[2] === "A")[3]
          : "",
    };
  }
  start(crew, yard) {
    this.state = this.decide(
      null,
      "start",
      crew,
      yard.state,
      yard.rows?.spacecraft,
    );
    this.events = [["start", version]];
  }
  scene(action) {
    const { scene, high, frame } = this.state;
    assert(scene && ["next", "skip", "back"].includes(action));
    const last = gates[scene].length - 1;
    const ack = action === "skip" || (action === "next" && frame === last);
    const target = ack ? last : frame + (action === "next" ? 1 : -1);
    this.frame(["scene", scene, Math.max(high, target), target, ack]);
  }
  frame(event) {
    this.state = this.decide(this.state, ...event);
    // A gate has one bounded cursor including the furthest reached frame.
    if (this.events.at(-1)?.[0] === "scene") this.events.pop();
    this.events.push(event);
  }
  next(id) {
    assert(course.lessons[this.state.slot].id === id);
    this.state = this.decide(this.state, "next");
    this.events.push(["next", id]);
  }
  async run(pg, sql, replay = false) {
    const s = this.state;
    assert(!s.scene && !s.passed && !s.done);
    const answer = await grade(pg, s, sql, replay);
    if (answer.accepted) {
      this.state = this.decide(s, "pass", answer.preview.rows);
      this.events.push(["pass", ...reportId(s.slot), sql]);
    }
    return answer;
  }
  async replay(pg, record, checked) {
    assert(record?.version === version && Object.keys(record).length === 2);
    const { events } = record;
    assert(
      Array.isArray(events) &&
        events.length <= 21 &&
        equal(events[0], this.events[0]),
    );
    for (const event of events.slice(1)) {
      assert(Array.isArray(event));
      const [op, id, step, sql] = event;
      const count = this.events.length;
      if (op === "scene") {
        assert(event.length === 5 && Object.hasOwn(gates, id));
        this.frame(event);
      } else if (op === "pass") {
        assert(
          event.length === 4 && equal([id, step], reportId(this.state.slot)),
        );
        if (checked) {
          const answer = checked[this.state.slot];
          assert(answer?.accepted && answer.sql === sql);
          this.state = this.decide(this.state, "pass", answer.preview.rows);
          this.events.push(event);
        } else assert((await this.run(pg, sql, true)).accepted);
      } else if (op === "next") {
        assert(event.length === 2);
        this.next(id);
      } else throw new Error("invalid");
      assert(this.events.length === count + 1);
    }
  }
  checkpoint(mission) {
    assert(
      Number.isInteger(mission) &&
        mission >= 1 &&
        mission <= this.state.mission,
    );
    const id = course.lessons[mission === 7 ? 7 : mission - 1].id;
    const index = this.events.findIndex((e) => e[0] === "pass" && e[1] === id);
    return {
      version,
      events: this.events.slice(0, index < 0 ? this.events.length : index),
    };
  }
  async writeLogs(tx, previous) {
    if (!previous) await seedTransit(tx, this.state.mission);
    else if (previous.mission !== this.state.mission)
      await unlockTransit(tx, this.state.mission);
  }
  async inspect(database, practice) {
    const schema = practice ? "review_transit" : "transit";
    const fields = await database.describe(schema);
    const result = [];
    for (const table of openLogs(this.state.mission)) {
      const from =
        practice && table === "link_samples" && this.state.mission === 7
          ? "mixed_transit"
          : schema;
      const { rows } = await database.pg.query(
        "SELECT * FROM " + from + "." + table + " ORDER BY 1",
        [],
        { rowMode: "array" },
      );
      result.push({ table, columns: fields[table], rows });
    }
    return result;
  }
}
