import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { loadPyodide } from "pyodide";
import { Database } from "../src/js/database.js";
import missions from "../content/missions.json" with { type: "json" };

const alternatives = [
  " SeLeCt  a.*  \n FROM applicants AS a ORDER BY id DESC ; ",
  "SELECT a.name AS badge, a.role FROM applicants a ORDER BY a.name DESC",
  " select  distinct a.role  FROM applicants a ORDER BY a.role DESC ",
  "SELECT * FROM applicants WHERE ('Engineer' = role)",
  "SELECT * FROM applicants WHERE 8 <= experience",
  "SELECT * FROM applicants WHERE available AND 8 <= experience AND 'Engineer' = role",
  "SELECT * FROM applicants WHERE role IN ('Scientist','Doctor')",
  "SELECT * FROM applicants WHERE medical_status <> 'pending'",
  "SELECT name AS candidate,role FROM applicants WHERE role IN ('Pilot','Engineer','Scientist','Doctor') AND available AND 8 <= experience AND 'cleared' = medical_status",
];
const incomplete = [
  "SELECT * FROM applicants WHERE available",
  "SELECT name, role FROM applicants WHERE available",
  "SELECT role FROM applicants",
  "SELECT * FROM applicants WHERE role='Doctor'",
  "SELECT * FROM applicants WHERE experience > 8",
  "SELECT * FROM applicants WHERE role='Engineer' AND experience>=5",
  "SELECT * FROM applicants WHERE role='Scientist'",
  "SELECT * FROM applicants WHERE medical_status='pending'",
  "SELECT name,role FROM applicants WHERE available AND experience>=6",
];

test("Chapter 1 through the production Python–PostgreSQL bridge", async (t) => {
  const [py, pg] = await Promise.all([loadPyodide(), PGlite.create()]);
  const db = new Database(pg);
  await db.initialize();
  for (const file of ["game.py", "domain.py"]) {
    py.FS.writeFile(
      "/home/pyodide/" + file,
      await readFile("src/python/" + file, "utf8"),
    );
  }
  py.globals.set("missions_json", JSON.stringify(missions));
  py.globals.set("save_json", "null");
  py.registerJsModule("flight_bridge", {
    query: async (sql, ref) => JSON.stringify(await db.evaluate(sql, ref)),
  });
  await py.runPythonAsync(await readFile("src/python/bridge.py", "utf8"));
  const command = py.globals.get("operate");
  const call = async (action, value = null) =>
    JSON.parse(await command(action, JSON.stringify(value)));
  try {
    await call("new");
    await call("intro");
    for (const m of missions) {
      await t.test("M" + m.id + " " + m.title, async () => {
        await call("select", m.id);
        for (const r of (m.reports ?? []).slice(0,2).reverse())
          assert.equal((await call("attempt",{report:r.id,sql:r.solution})).answer.status,"partial");
        const tryQuery = async (sql) => (await call("attempt", m.reports ? {report:"manifest",sql} : sql)).answer;
        for (const [query, status] of [
          ["", "empty"],
          [" SELEC * FROM applicants", "syntax"],
          ["UPDATE applicants SET experience=0", "restricted"],
          ["SELECT id FROM applicants", "review"],
          ["SELECT unknown_field FROM applicants", "database"],
          [incomplete[m.id - 1], "review"],
          [m.solution, "pass"],
          [alternatives[m.id - 1], "pass"],
          [
            " \n " +
              m.solution
                .replaceAll("SELECT", "sElEcT")
                .replaceAll("FROM", "\n  fRoM") +
              "  ",
            "pass",
          ],
        ])
          assert.equal((await tryQuery(query)).status, status, query);
        const { state } = await call("status");
        assert.equal(state.completed, m.id);
        if ([3, 6, 9].includes(m.id)) {
          assert.equal(state.pending_film, m.id);
          if (m.id < 9) await assert.rejects(call("select", m.id + 1), /pending transmission/);
          await call("film-done");
        }
      });
    }
    await t.test("medical checks and job grouping reject near misses", async () => {
      const checks=[
        [8, "SELECT * FROM applicants WHERE medical_status='cleared'"],
        [9, "SELECT name,role FROM applicants WHERE available AND medical_status='cleared' AND experience>=8"],
        [9, "SELECT name,role FROM applicants WHERE role='Pilot' OR role='Engineer' OR role='Scientist' OR role='Doctor' AND available AND medical_status='cleared' AND experience>=8"],
      ];
      for(const [id,sql] of checks) {
        await call("select",id);
        assert.equal((await call("attempt",id===9 ? {report:"manifest",sql}:sql)).answer.status,"review");
      }
    });
    await t.test(
      "a roster-specific shortcut fails the second dataset",
      async () => {
        await call("select", 5);
        const report = (
          await call(
            "attempt",
            "SELECT * FROM applicants WHERE id IN (1,2,4,6,10,11,12,13,14,16,17,19,21,22,24)",
          )
        ).answer;
        assert.equal(report.status, "review");
        assert.match(report.message, /second training roster/);
      },
    );
    await t.test(
      "read-only query policy bounds the chapter grammar",
      async () => {
        const reference = missions[1].solution;
        for (const input of [
          "DELETE FROM applicants",
          "SELECT 1 FROM applicants",
          "SELECT * FROM public.game_save",
          "SELECT * FROM applicants; SELECT * FROM applicants",
          "SELECT * FROM applicants a, applicants b",
          "SELECT * FROM applicants WHERE length(name) > 0",
          "x".repeat(1801),
        ]) {
          assert.equal(
            (await db.evaluate(input, reference)).kind,
            "restricted",
            input,
          );
        }
        assert.equal((await db.inspect())[0].rows.length, 25);
      },
    );
    await t.test(
      "save serialization preserves settings, replay position and active crew",
      async () => {
        assert.equal((await db.inspect())[1].rows.length,1);
        await call("settings", { sound: false });
        const exported = (await call("export")).answer;
        await db.save(exported);
        await call("reset");
        const restored = await call("import", await db.readSave());
        assert.equal(restored.state.completed, 9);
        assert.equal(restored.state.crew.length, 6);
        assert.deepEqual((await db.inspect())[1].rows.map(r=>r[0]),[0,1,2,4,6,11]);
        assert.equal(restored.state.sound, false);
        assert.equal(restored.state.current, 5);
      },
    );
  } finally {
    command.destroy();
    await pg.close();
  }
});
