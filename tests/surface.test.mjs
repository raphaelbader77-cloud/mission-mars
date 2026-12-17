import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { loadPyodide } from "pyodide";
import { readFileSync } from "node:fs";
import { SurfaceSession } from "../src/js/surface-session.js";
import { surfaceLessons as lessons } from "../src/js/surface-course.js";
import { missionCheckpoint } from "../src/js/playtest-checkpoints.js";
import ready from "./fixtures/crew-ready.json" with { type: "json" };

test("surface story replays verified commands, rolls back rejected writes and keeps practice isolated", async () => {
  const pg = await PGlite.create(),
    py = await loadPyodide();
  py.runPython(readFileSync("src/python/engineering.py", "utf8"));
  py.runPython(readFileSync("src/python/surface.py", "utf8"));
  const rules = py.globals.get("surface_decision");
  const session = (practice) =>
    new SurfaceSession(
      (...args) => JSON.parse(rules(JSON.stringify(args))),
      practice,
    );
  const trip = {
    done: true,
    beacon: [12, 9],
    crew: ["You", "Chen", "Miller", "Reyes", "Kim", "Brown"].map((name) => ({
      name,
    })),
  };
  const game = session(false);
  const run = (sql) => pg.transaction((tx) => game.run(tx, sql));
  await assert.rejects(
    pg.transaction((tx) => game.enter(tx, { ...trip, done: false }, 4)),
  );
  for (const [i, m] of lessons.entries()) {
    const record = missionCheckpoint(ready, {
      chapter: m.chapter,
      mission: (i % 8) + 1,
    }).surface;
    await pg.transaction((tx) => game.restore(tx, trip, record));
    assert.equal(game.state.slot, i);
    if (i === 0) {
      for (const bad of [
        "SELECT * FROM yields",
        "SELECT * FROM public.game_save",
        "DELETE FROM sites",
        "SELECT * FROM sites; DROP TABLE sites",
        "SELECT pg_sleep(1) FROM sites",
        "SELECT * FROM sites JOIN flight.crew ON TRUE",
      ])
        assert.equal((await run(bad)).accepted, false);
      assert.equal(
        (
          await run(
            "SELECT site,slope_deg,ice_m FROM scans JOIN sites USING(site_id)",
          )
        ).accepted,
        true,
      );
      await pg.transaction((tx) => game.restore(tx, trip, record));
    }
    if (i === 1)
      assert.equal(
        (await run(m.sql.replace(" AND r.ice_m <= 4", ""))).accepted,
        false,
      );
    if (i === 15)
      assert.equal(
        (await run(m.sql.replace("MIN(y.meals) >= 6 AND ", ""))).accepted,
        false,
      );
    if (i === 3)
      assert.equal(
        (await run(m.sql.replace("COUNT(c.crate_id)", "COUNT(*)"))).accepted,
        false,
      );
    if (i === 11) {
      for (const sql of [
        "UPDATE loops SET active=true WHERE sealed",
        "UPDATE loops SET active=true WHERE loop_id IN (1,2,5,6)",
        "UPDATE loops SET sealed=true",
        "UPDATE loops SET active=true WHERE TRUE; DELETE FROM loops",
      ]) {
        assert.equal((await run(sql)).accepted, false);
        assert.equal(
          (await pg.query("SELECT * FROM mars.loops WHERE active")).rows.length,
          0,
        );
      }
    }
    if (i === 15)
      assert.equal(
        (
          await run(
            m.sql.replace("WHERE l.active", "WHERE l.active AND y.water_l>=12"),
          )
        ).accepted,
        false,
      );
    if (m.product) {
      const before = structuredClone(game.pack());
      for (const sql of [
        "DELETE FROM inventory WHERE material='Glass'",
        "INSERT INTO crafting VALUES ('Solar Cell', 99)",
        "INSERT INTO crafting VALUES ('Glass',0)",
        "UPDATE recipes SET quantity=1 WHERE product='Solar Panel'",
        "INSERT INTO crafting VALUES ('Copper',1); DELETE FROM crafting",
        "INSERT INTO mars.crafting VALUES ('Copper',1)",
      ]) {
        assert.equal((await run(sql)).reason, "craftError");
        assert.deepEqual(game.pack(), before);
      }
      assert.equal((await run("SELECT * FROM recipes")).reason, "inspectStock");
      if (i === 10) {
        assert.ok(
          (await run("INSERT INTO crafting VALUES ('Nickel',1),('Seal Kit',1)"))
            .partial,
        );
        const staged = structuredClone(game.pack());
        await pg.transaction((tx) => game.restore(tx, trip, staged));
        assert.equal(game.state.rows.crafting.length, 2);
        assert.equal(
          game.state.rows.inventory.find((row) => row.material === "Nickel")
            .quantity,
          2,
        );
        assert.deepEqual(game.checkpoint(5, 3), before);
        assert.equal((await run("DELETE FROM crafting")).reason, "cleared");
        assert.deepEqual(game.pack(), before);
      }
    }
    const result = await run(m.sql);
    assert.ok(result.accepted, m.id + JSON.stringify(result));
    game.next(m.id);
  }
  game.scene("next");
  game.scene("back");
  game.scene("skip");
  assert.equal(game.state.done, true);
  assert.deepEqual(game.state.harvest, ["Tide", "8", "12"]);
  assert.deepEqual(
    game.state.rows.inventory
      .filter((r) => r.quantity)
      .map((r) => [r.material, r.quantity]),
    [
      ["Solar Charger", 1],
      ["Pipe Seal", 2],
      ["Solar Panel", 1],
    ],
  );
  assert.equal(game.state.rows.crafting.length, 0);
  const legacy = {
    version: "surface-v1",
    events: game.events
      .filter(
        ([, id]) =>
          ![
            "recover",
            "charger",
            "route",
            "workshop",
            "seals",
            "light",
            "panel",
            "convoy",
          ].includes(id),
      )
      .map((e) => (e[1] === "home" ? ["scene", "home", 1, 1, true] : e)),
  };
  const migrated = session(true);
  await pg.transaction((tx) => migrated.restore(tx, trip, legacy));
  assert.deepEqual(migrated.state, game.state);
  for (const [name, i] of [
    ["shelter", 4],
    ["prime", 10],
    ["harvest", 12],
  ]) {
    const progress = {
      ...legacy,
      events: legacy.events.slice(
        0,
        legacy.events.findIndex(([, id]) => id === name),
      ),
    };
    await pg.transaction((tx) => migrated.restore(tx, trip, progress));
    assert.equal(migrated.state.slot, i);
    assert.equal(migrated.state.passed, false);
  }
  const replay = session(true);
  await pg.transaction((tx) => replay.restore(tx, trip, game.pack()));
  assert.deepEqual(replay.state, game.state);
  await pg.transaction((tx) => replay.restore(tx, trip, game.checkpoint(5, 4)));
  assert.equal(
    (await pg.query("SELECT * FROM practice_mars.loops WHERE active")).rows
      .length,
    0,
  );
  assert.equal(
    (await pg.query("SELECT * FROM mars.loops WHERE active")).rows.length,
    4,
  );
  for (const index of [0, 2, 5, 12, 21]) {
    const bad = structuredClone(game.pack());
    bad.events.splice(index, 1);
    await assert.rejects(
      pg.transaction((tx) => session(false).restore(tx, trip, bad)),
    );
  }
  await pg.close();
});
