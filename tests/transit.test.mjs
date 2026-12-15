import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPyodide } from "pyodide";
import { PGlite } from "@electric-sql/pglite";
import { Database } from "../src/js/database.js";
import { TransitSession } from "../src/js/transit-session.js";
import { EngineeringSession } from "../src/js/engineering-session.js";
import { missionCheckpoint } from "../src/js/playtest-checkpoints.js";
import {
  analyseTransit,
  grade,
  matches,
  seedTransit,
  tuples,
} from "../src/js/transit-sql.js";
import { lessons } from "../src/js/transit-course.js";
import alternatives from "./fixtures/transit-alternatives.json" with { type: "json" };
import copy from "../content/locales/transit.json" with { type: "json" };
import yardData from "../content/engineering.json" with { type: "json" };
import ready from "./fixtures/crew-ready.json" with { type: "json" };

const q = lessons.map((m) => m.sql);
// Independent golden tuples, with PostgreSQL's exact numeric average.
const golden = [
  [
    [
      [31, 70, "Ready"],
      [6, 56, "Ready"],
      [4, 44, "Hold"],
      [7, 28, "Ready"],
      [14, 28, "Ready"],
      [22, 28, "Ready"],
      [19, 15, "Hold"],
    ],
    [
      [57, 68, "Ready"],
      [91, 68, "Ready"],
      [51, 49, "Hold"],
      [52, 42, "Ready"],
      [60, 31, "Ready"],
      [76, 31, "Ready"],
      [80, 31, "Ready"],
      [88, 17, "Hold"],
    ],
  ],
  [
    [
      [7, 28],
      [14, 28],
    ],
    [
      [60, 31],
      [76, 31],
    ],
  ],
  [[[3]], [[2]]],
  [[[18]], [[20]]],
  [[[20.5, 18, 23]], [["20.8333333333333333", 16.5, 24.5]]],
  [
    [
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
      [5, 3],
    ],
    [
      [11, 3],
      [12, 2],
      [13, 5],
      [14, 4],
      [15, 1],
    ],
  ],
  [
    [
      [2, 3],
      [3, 4],
      [5, 3],
    ],
    [
      [11, 3],
      [13, 5],
      [14, 4],
    ],
  ],
  [[[2, 16]], [[12, 12]]],
];
const wrong = [
  [
    q[0].replace("DESC", "ASC"),
    q[0].replace("status", "pass_id"),
    q[0].replace("ORDER", "WHERE status='Ready' ORDER"),
    q[0].split(", pass_id")[0],
    "SELECT * FROM relay_passes",
  ],
  [
    q[1].replace("Ready", "Hold"),
    q[1].replace("status = 'Ready'", "pass_id IN (7,14)"),
    q[1].split("LIMIT")[0],
    q[1].replace(", pass_id ASC", ""),
    q[1].replace("pass_id ASC", "pass_id DESC"),
    q[1].replace("minute ASC", "minute DESC"),
  ],
  [
    q[2].split(" AND")[0],
    q[2].replace("kind = 'Link' AND ", ""),
    q[2].replace("COUNT(*)", "check_id"),
    q[2].replace("COUNT(*)", "3"),
    q[2].replace("Link", "link"),
  ],
  [
    q[3].replace("SUM", "COUNT"),
    q[3].replace("SUM(", "SUM(DISTINCT "),
    q[3].split(" AND")[0],
    q[3].replace("purpose = 'Receiver' AND ", ""),
  ],
  [
    q[4].replace("MIN", "MAX").replace("MAX(temp_c)\n", "MIN(temp_c)\n"),
    q[4].split("WHERE")[0],
    q[4].replace(";", " AND passed;"),
    q[4].replace(";", " AND temp_c BETWEEN 15 AND 25;"),
  ],
  [
    q[6],
    "SELECT COUNT(*) FROM link_samples",
    q[5].replaceAll("window_id", "sample_minute"),
  ],
  [
    q[5],
    q[6].replace(">= 3", "> 3"),
    q[6].replaceAll("COUNT(*)", "COUNT(DISTINCT margin_db)"),
    "SELECT window_id,COUNT(*) FROM link_samples WHERE COUNT(*)>=3 GROUP BY window_id",
  ],
  [
    q[7].replace("COUNT(*) >= 3 AND ", ""),
    q[7].replace("MIN(margin_db) >= 8 AND ", ""),
    q[7].replace(" AND AVG(margin_db) >= 12", ""),
    q[7].replace("MIN", "MAX"),
    q[7].replace("WHERE phase = 'Approach'", ""),
    q[7].replace("WHERE", "WHERE margin_db>=8 AND"),
    q[7].replace(">= 8", "> 8"),
    q[7].replace(">= 12", "> 12"),
    q[7].replace(">= 3", "> 3"),
    q[7].replace(", window_id ASC", ""),
    q[7].replace("window_id ASC", "window_id DESC"),
    q[7].replace("WHERE", "WHERE window_id=2 AND"),
    q[7].replace("LIMIT 1", ""),
  ],
];
const fixture = (type, rows) => ({
  fields: [{ dataTypeID: type }],
  rows: rows.map((v) => [v]),
});
test("numeric precision, type boundaries, multiplicity and ordering", () => {
  const a = fixture(1700, ["1.00", "2", "2.0"]);
  assert.ok(matches(a, fixture(20, [2, 1, 2]), false));
  assert.ok(!matches(a, fixture(20, [2, 1, 2]), true));
  assert.ok(!matches(a, fixture(20, [1, 2]), false));
  for (const b of [
    fixture(16, [true]),
    fixture(25, ["1"]),
    fixture(20, [null]),
    fixture(1700, ["1.00000000000000001"]),
  ])
    assert.ok(!matches(fixture(23, [1]), b, false));
});
test("policy restricts structure, schemas, columns and expressions", () => {
  for (const text of [
    "SELECT * FROM power_reserve",
    "SELECT * FROM transit.relay_passes",
    "SELECT * FROM pg_class",
    "SELECT * FROM crew",
    "DELETE FROM relay_passes",
    "SELECT 2 FROM relay_passes",
    "SELECT pass_id::text FROM relay_passes",
    "SELECT * FROM relay_passes; SELECT * FROM relay_passes",
    "SELECT * INTO x FROM relay_passes",
    "SELECT * FROM relay_passes FOR UPDATE",
    "SELECT * FROM relay_passes OFFSET 1",
    "SELECT * FROM relay_passes LIMIT pass_id",
    "SELECT * FROM relay_passes JOIN relay_passes r USING(pass_id)",
    "SELECT * FROM (SELECT * FROM relay_passes) r",
    "WITH x AS (SELECT * FROM relay_passes) SELECT * FROM x",
    "SELECT * FROM relay_passes UNION SELECT * FROM relay_passes",
    "SELECT COUNT(*) FILTER (WHERE pass_id>0) FROM relay_passes",
    "SELECT COUNT(*) OVER () FROM relay_passes",
    "SELECT pg_catalog.count(*) FROM relay_passes",
    "SELECT lower(status) FROM relay_passes",
    "SELECT * FROM relay_passes WHERE count(*)>1",
    "SELECT r.* FROM relay_passes p",
    "SELECT * FROM relay_passes WHERE pass_id IN (SELECT pass_id FROM relay_passes)",
    "SELECT * FROM relay_passes WHERE " + "NOT ".repeat(25) + "TRUE",
    " ".repeat(3501) + q[0],
    "SELECT " + Array(13).fill("pass_id").join(",") + " FROM relay_passes",
  ])
    assert.throws(() => analyseTransit(text, 1), undefined, text);
});
test("post-commit sync failure fences off retries and reads back the committed payload", async () => {
  let mutations = 0;
  const db = new Database({
    transaction: (fn) => fn(),
    syncToFs: async () => {
      throw Error();
    },
    query: async () => ({ rows: [{ payload: 123 }] }),
  });
  for (let i = 0; i < 2; i++)
    await assert.rejects(
      db.commit(() => ++mutations),
      /transit.save/,
    );
  assert.equal(mutations, 1);
  assert.equal(db.recoveryPayload, 123);
});
test("all transit dialogue, guide, hints, frames and feedback have locale bindings", () => {
  const localized = new Set(Object.values(copy).map((pair) => pair[0]));
  for (const m of lessons) {
    assert.equal(m.hints.length, 3);
    for (const line of [
      m.title,
      ...m.say.map((s) => s[1]),
      ...m.hints,
      ...m.wrong,
      m.success,
      m.objective,
      m.intro,
      m.explanation,
      m.caption,
      m.result,
    ].filter(Boolean))
      assert.ok(localized.has(line), line);
  }
  assert.deepEqual(lessons.at(-1).focus, []);
});
test("Liftoff on PGlite and Pyodide with both historical endings", async (t) => {
  const [py, pg] = await Promise.all([loadPyodide(), PGlite.create()]);
  for (const file of ["engineering", "transit"])
    py.runPython(await readFile("src/python/" + file + ".py", "utf8"));
  const decide = py.globals.get("transit_decision"),
    engineering = py.globals.get("engineering_decision");
  const create = () =>
    new TransitSession((...args) => JSON.parse(decide(JSON.stringify(args))));
  const yard = new EngineeringSession((...args) =>
    JSON.parse(engineering(JSON.stringify(yardData), JSON.stringify(args))),
  );
  const checkpoint = (n) =>
    missionCheckpoint(ready, { chapter: 3, mission: n });
  const crew = ["Player", "Alex", "Sarah", "Maya", "Daniel", "Oliver"];
  const db = new Database(pg);
  try {
    const build = checkpoint(1).engineering,
      cut = build.findIndex((e) => e[1] === "airlock");
    const seal =
      "INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',4,'Supply')";
    const verify = "UPDATE spacecraft SET verified=TRUE WHERE installed";
    for (const inspection of [null, "inspection"]) {
      const sql = inspection
        ? [
            ...yardData.archivedInspection.queries.slice(0, 3),
            seal,
            "UPDATE inventory SET quantity=5 WHERE material='Seal Kit'",
            "DELETE FROM warehouse WHERE quality<30",
            "INSERT INTO crafting VALUES('Seal Kit',2),('Nickel',1)",
            verify,
            yardData.archivedInspection.queries[8],
          ]
        : [...yardData.legacyInspection.queries, seal, verify];
      const old = [
        ...build.slice(0, cut),
        ["next", inspection],
        ...sql.map((x) => ["run", x]),
        ["next", null],
        ["scene", "skip"],
      ];
      await pg.transaction((tx) => yard.restore(tx, old));
      create().start(crew, yard);
    }
    await pg.transaction((tx) => yard.restore(tx, build.slice(0, -1)));
    assert.throws(() => create().start(crew, yard));
    await pg.transaction((tx) => yard.restore(tx, build));
    assert.throws(() => create().start(crew.slice(1), yard));
    const invalid = yard.fork();
    invalid.state.pressurePassed = false;
    assert.throws(() => create().start(crew, invalid));
    await pg.transaction((tx) => seedTransit(tx, 6, false, true));
    const flight = create();
    flight.start(crew, yard);
    await pg.transaction((tx) => flight.writeLogs(tx));
    function replay(record) {
      const other = create();
      other.start(crew, yard);
      return other.replay(pg, structuredClone(record)).then(() => other);
    }
    for (let i = 0; i < 30; i++) {
      flight.scene("next");
      flight.scene("back");
    }
    assert.equal(flight.events.length, 2);
    flight.scene("next");
    flight.scene("next");
    flight.scene("back");
    assert.equal(flight.state.stage, 0);
    flight.scene("skip");
    for (const [i, m] of lessons.entries()) {
      await t.test(m.id + " report " + i, async () => {
        const saved = JSON.stringify(flight.pack());
        assert.equal(flight.state.slot, i);
        assert.deepEqual((await replay(flight.pack())).view(), flight.view());
        assert.deepEqual(
          (await replay(checkpoint(flight.state.mission).transit)).view(),
          (await replay(flight.checkpoint(flight.state.mission))).view(),
        );
        assert.equal(
          (await flight.inspect(db, false)).length,
          [1, 1, 2, 3, 3, 4, 4, 4][i],
        );
        for (const bad of wrong[i]) {
          const result = await flight.run(pg, bad);
          assert.equal(result.accepted, false, bad);
          assert.equal(JSON.stringify(flight.pack()), saved);
        }
        if (i === 4) {
          const unsafe = flight.fork();
          unsafe.state = unsafe.decide(unsafe.state, "pass", [
            ["21.6", "18", "26"],
          ]);
          assert.equal(unsafe.state.receiverReady, false);
        }
        if (i === 5 || i === 6)
          assert.equal(
            (await pg.query("SELECT * FROM transit.link_samples")).rows.length,
            13,
          );
        if (i === 7) {
          assert.equal(
            (await pg.query("SELECT * FROM transit.link_samples")).rows.length,
            31,
          );
          assert.ok(
            (
              await flight
                .fork()
                .run(
                  pg,
                  q[i].replace(
                    "AVG(margin_db) DESC, window_id ASC",
                    "2 DESC,1",
                  ),
                )
            ).accepted,
          );
        }
        assert.ok((await flight.fork().run(pg, alternatives[i])).accepted);
        if (i === 3) {
          const duplicate = await flight.run(pg, wrong[3][1]);
          assert.equal(duplicate.reason, "probe");
        }
        if (i === 2)
          assert.ok(
            (
              await flight
                .fork()
                .run(pg, q[2].replace("COUNT(*)", "COUNT(DISTINCT check_id)"))
            ).accepted,
          );
        for (const [j, schema] of ["transit", "transit_probe"].entries()) {
          const result = await pg.query(
            m.sql.replace("FROM ", "FROM " + schema + "."),
            [],
            { rowMode: "array", parsers: { 1700: String } },
          );
          const actual = tuples(result);
          if (i === 5 || i === 6) actual.sort(([a], [b]) => a - b);
          assert.deepEqual(
            actual,
            golden[i][j].map((row) => row.map(String)),
          );
        }
        if (i === 4 || i === 7) {
          const name = i === 4 ? "transit_unsafe" : "transit_edge";
          const extra = await pg.query(
            m.sql.replace("FROM ", "FROM " + name + "."),
            [],
            { rowMode: "array" },
          );
          assert.deepEqual(
            tuples(extra),
            i === 4 ? [["21.6", "18", "26"]] : [],
          );
        }
        const result = await flight.run(pg, m.sql);
        assert.ok(result.accepted);
        assert.deepEqual((await replay(flight.pack())).view(), flight.view());
        if (i === 5) {
          assert.equal(flight.state.passed, false);
          assert.equal(flight.view().starter, q[5]);
          return;
        }
        await assert.rejects(flight.run(pg, m.sql));
        const previous = flight.state;
        flight.next(m.id);
        assert.throws(() => flight.next(m.id));
        await pg.transaction((tx) => flight.writeLogs(tx, previous));
        if (flight.state.scene) {
          assert.deepEqual((await replay(flight.pack())).view(), flight.view());
          if (i === 7) {
            assert.equal(flight.state.stage, 2);
            flight.scene("next");
            flight.scene("back");
            assert.equal(flight.state.stage, 3);
          }
          flight.scene("skip");
        }
      });
    }
    assert.deepEqual(flight.state.beacon, ["2", "16"]);
    assert.equal(flight.state.done, true);
    assert.deepEqual((await replay(flight.pack())).view(), flight.view());
    for (const entry of [
      ["scene", "ending", 1, 1, true],
      ["next", lessons[7].id],
      ["pass", lessons[0].id, null, q[0]],
    ]) {
      await assert.rejects(
        replay({ ...flight.pack(), events: [...flight.events, entry] }),
      );
    }
    const changed = structuredClone(flight.pack());
    changed.events[2][3] = "SELECT * FROM relay_passes";
    await assert.rejects(replay(changed));
    const mixed = await pg.query(
      "SELECT window_id, COUNT(*) FROM transit.link_samples WHERE phase='Rehearsal' GROUP BY window_id ORDER BY 1",
      [],
      { rowMode: "array" },
    );
    assert.deepEqual(tuples(mixed), flight.state.reports[5]);
    const empty = await pg.query(
      "SELECT COUNT(*), SUM(margin_db), AVG(margin_db) FROM transit.link_samples WHERE FALSE",
      [],
      { rowMode: "array" },
    );
    assert.deepEqual(tuples(empty), [["0", null, null]]);
    await pg.transaction((tx) => seedTransit(tx, 7, true));
    for (const slot of [0, 1, 7])
      assert.ok((await grade(pg, { slot, mission: 7 }, q[slot])).accepted);
  } finally {
    decide.destroy();
    engineering.destroy();
    await pg.close();
  }
});
