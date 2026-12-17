import { engineeringSolution } from "../src/js/engineering-help.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPyodide } from "pyodide";
import { PGlite } from "@electric-sql/pglite";
import data from "../content/engineering.json" with { type: "json" };
import { EngineeringSession } from "../src/js/engineering-session.js";
import { snapshot } from "../src/js/engineering-tables.js";

const stage = (...pairs) =>
  "INSERT INTO crafting(material,quantity) VALUES " +
  pairs.map(([m, n]) => "('" + m + "'," + n + ")").join(",");
const produce = (name) =>
  stage(...Object.entries(data.recipes.find((r) => r[0] === name)[2]));
const install = (name) =>
  "UPDATE spacecraft SET installed=TRUE WHERE system='" + name + "'";
test("Engineering work orders on real Pyodide and PostgreSQL", async (t) => {
  const [py, pg] = await Promise.all([loadPyodide(), PGlite.create()]);
  py.runPython(await readFile("src/python/engineering.py", "utf8"));
  const fn = py.globals.get("engineering_decision");
  const decide = (...args) =>
    JSON.parse(fn(JSON.stringify(data), JSON.stringify(args)));
  let session = new EngineeringSession(decide);
  async function command(action, value = null) {
    const candidate = session.fork();
    const answer = await pg.transaction((tx) =>
      candidate.command(tx, action, value),
    );
    session = candidate;
    return answer;
  }
  const run = (sql) => command("run", sql);
  const next = () => command("next");
  const skip = () => command("scene", "skip");
  const qty = (name) =>
    session.rows.inventory.find((r) => r.material === name)?.quantity ?? 0;
  const rollback = async (sql) => {
    const prev = session.view();
    await assert.rejects(run(sql));
    assert.deepEqual(session.view(), prev);
    assert.deepEqual(await pg.transaction((tx) => snapshot(tx)), prev.rows);
  };
  try {
    await command("start");
    await skip();
    await t.test(
      "Reports accept equivalent filters, reject shortcuts and practise both wildcards",
      async () => {
        for (const q of [
          "SELEC ?",
          "SELECT * FROM public.game_save",
          "DELETE FROM inventory",
          "SELECT * FROM inventory; SELECT * FROM warehouse",
          "UPDATE inventory SET quantity=100 where id=1",
        ])
          await rollback(q);
        assert.equal(
          (await run("SELECT * FROM inventory WHERE id IN (1,2,3,6)")).advance,
          false,
        );
        for (let m = 1; m <= 5; m++) {
          for (const [i, sql] of data.missions[m - 1].queries.entries()) {
            if (m === 3 && i === 1)
              assert.equal(
                (await run("SELECT * FROM warehouse WHERE code='NS2'")).advance,
                false,
              );
            await run(
              m === 1
                ? "SELECT i.* FROM inventory i WHERE 'Metal' = category ORDER BY id DESC"
                : m === 4
                  ? "SELECT * FROM inventory WHERE material='Iron' OR material='Aluminium' OR material='Copper'"
                  : sql,
            );
          }
          assert.ok(session.state.passed, "mission " + m);
          await next();
        }
      },
    );
    await t.test(
      "Writes and checkpoint recovery preserve actual stock",
      async () => {
        await skip();
        await rollback(
          "INSERT INTO inventory(material,quantity,category) VALUES('Nickel',16,'Metal')",
        );
        await run(
          "INSERT INTO inventory(category,material,quantity) VALUES('Metal','Nickel',15)",
        );
        assert.equal(qty("Nickel"), 15);
        await command("reset-mission");
        assert.equal(qty("Nickel"), 0);
        await skip();
        await run("INSERT INTO inventory VALUES(DEFAULT,'Nickel',15,'Metal')");
        await next();
        await rollback("UPDATE inventory SET quantity=quantity+10");
        await rollback(
          "UPDATE inventory SET quantity=quantity+10 WHERE category='Metal'",
        );
        await run(
          "UPDATE inventory SET quantity=10+quantity WHERE 'Copper'=material",
        );
        assert.equal(qty("Copper"), 30);
        await next();
        await rollback("DELETE FROM warehouse");
        await rollback("DELETE FROM warehouse WHERE quality<90");
        await rollback("DELETE FROM warehouse WHERE quality<=30");
        await run("DELETE FROM warehouse WHERE 30>quality");
        assert.ok(session.rows.warehouse.some(r=>r.quality===30));
        assert.ok(session.rows.warehouse.find(r=>r.item==="Hatch Seal").quality>=30);
        await next();
      },
    );
    await t.test(
      "Editable staging, duplicates, statement batches and atomic rollback",
      async () => {
        await rollback(stage(["Lithium", -1]));
        await rollback(stage(["Copper", 0]));
        await rollback(stage(["Iron", 1.4]));
        await rollback(stage(["Quartz", 1]));
        await rollback(stage(["Copper", 1]) + ";" + stage(["Missing", 1]));
        assert.equal(session.rows.crafting.length, 0);
        await run("INSERT INTO crafting VALUES ('Iron',1), ('Copper',2)");
        assert.equal(qty("Copper"), 30);
        await run("UPDATE crafting SET quantity=1 WHERE material='Copper'");
        await run("DELETE FROM crafting WHERE material='Iron'");
        const partial = structuredClone(session.rows);
        const fresh = new EngineeringSession(decide);
        await pg.transaction((tx) => fresh.restore(tx, session.events));
        assert.deepEqual(fresh.rows, partial);
        session = fresh;
        await run(stage(["Lithium", 1]) + ";" + stage(["Lithium", 1]));
        assert.equal(qty("Battery"), 1);
        assert.equal(qty("Lithium"), 10);
        assert.deepEqual(session.rows.crafting, []);
        await next();
      },
    );
    await t.test(
      "Physical assembly requires hardware; either build order works",
      async () => {
        await rollback(install("Power Module"));
        await rollback(
          "INSERT INTO inventory(material,quantity,category) VALUES('Power Module',1,'System')",
        );
        for (const part of ["Metal Frame", "Circuit Board", "Power Module"])
          await run(produce(part));
        await run(install("Power Module"));
        assert.equal(qty("Power Module"), 0);
        await next();
        await skip();
        for (let i = 0; i < 5; i++) await run(produce("Battery"));
        const insufficient = await run(produce("Battery"));
        assert.match(insufficient.message, /Insufficient/);
        assert.equal(qty("Battery"), 5);
        assert.equal(qty("Lithium"), 0);
        await run("DELETE FROM crafting");
        await command("reset-mission");
        await skip();
        assert.equal(qty("Lithium"), 10);
        await command("consult", null); // Older v4 exports store a recipe visit this way.
        await run("SELECT * FROM inventory");
        await run(stage(["Silicon",6],["Copper",2]));
        assert.equal(qty("Circuit Board"),0);
        await run("DELETE FROM crafting");
        assert.equal((await run(stage(["Silicon",6],["Copper",3]))).amount,3);
        assert.equal(qty("Circuit Board"),3);
        await run(produce("Battery"));
        await run(produce("Navigation System"));
        await run(install("Navigation System"));
        assert.equal(session.state.passed, false);
        for (const part of ["Metal Frame", "Life Support"])
          await run(produce(part));
        await run(install("Life Support"));
        assert.equal(session.state.passed, true);
        await next();
      },
    );
    await t.test(
      "Flight release, reload, import and malformed record rollback",
      async () => {
        await skip();
        assert.equal(
          (await run("SELECT * FROM spacecraft WHERE system='Missing'"))
            .advance,
          false,
        );
        assert.equal(session.rows.warehouse.find(r=>r.item==="Hatch Seal").quality,15);
        await run(data.missions[11].queries[0]);
        await rollback("UPDATE spacecraft SET verified=true WHERE installed");
        await run("INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',2,'Supply')");
        await rollback("INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',2,'Supply')");
        await rollback("INSERT INTO inventory(material,quantity,category) VALUES('Hatch Seal',1,'Component')");
        await run("INSERT INTO crafting VALUES('Seal Kit',2),('Nickel',1)");
        assert.equal(qty("Hatch Seal"),0);
        assert.equal(qty("Seal Kit"),0);
        assert.equal(qty("Nickel"),14);
        assert.equal(session.state.pressurePassed,true);
        await rollback("UPDATE spacecraft SET verified=true WHERE system='Life Support'");
        await run("UPDATE spacecraft SET verified=TRUE WHERE installed");
        await next();
        await skip();
        assert.equal(session.state.done, true);
        const before = session.view();
        const restore = new EngineeringSession(decide);
        await pg.transaction((tx) =>
          restore.restore(tx, JSON.parse(JSON.stringify(session.events))),
        );
        assert.deepEqual(restore.view(), before);
        const invalid = [...session.events, ["run", "DELETE FROM warehouse"]];
        await assert.rejects(
          pg.transaction((tx) => restore.restore(tx, invalid)),
        );
        assert.deepEqual(
          await pg.transaction((tx) => snapshot(tx)),
          before.rows,
        );
      },
    );
    await t.test("older inspection imports preserve booked deliveries and completed endings",async()=>{
      const transition=session.events.findIndex(([action,value])=>action==="next" && value==="airlock");
      const legacy=[...session.events.slice(0,transition),["next",null],
        ...data.legacyInspection.queries.map(sql=>["run",sql]),
        ["run","INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',4,'Supply')"]];
      await pg.transaction(tx=>session.restore(tx,legacy));
      assert.equal(session.state.step,4);
      assert.equal(qty("Seal Kit"),4);
      await run("UPDATE spacecraft SET verified=true WHERE installed");
      await next(); await skip();
      const finished=structuredClone(session.events);
      await pg.transaction(tx=>session.restore(tx,finished));
      assert.equal(session.state.done,true);
      assert.equal(qty("Seal Kit"),4);
    });
    await t.test("worked solutions complete every order from current stock, including a partial tray", async () => {
      session = new EngineeringSession(decide);
      await command("start");
      for (let mission = 1; mission <= 12; mission++) {
        if (session.state.scene) await skip();
        assert.equal(session.state.mission, mission);
        if (mission === 10) await run(stage(["Iron", 1]));
        if (mission === 11) await run(produce("Metal Frame"));
        let turns = 0;
        while (!session.state.passed) {
          const before = structuredClone(session.view());
          const queries = engineeringSolution(session.view());
          assert.deepEqual(session.view(), before);
          assert.ok(queries?.length && ++turns < 20);
          if (mission === 10 && turns === 1) assert.equal(queries[0], "DELETE FROM crafting;");
          if (mission === 11) assert.ok(!queries.some(q => q.includes("'Iron'")));
          await run(queries[0]);
        }
        await next();
      }
      await skip();
      assert.equal(session.state.done, true);
      assert.equal(session.state.pressurePassed, true);
    });
    await t.test("worked solutions also finish both historical inspections", async () => {
      const cut = session.events.findIndex(([action, target]) => action === "next" && target === "airlock");
      const ship = session.events.slice(0, cut);
      for (const ending of [null, "inspection"]) {
        await pg.transaction(tx => session.restore(tx, [...ship, ["next", ending]]));
        let turns = 0;
        while (!session.state.passed) {
          assert.ok(++turns <= 9);
          await run(engineeringSolution(session.view())[0]);
        }
        assert.equal(turns, ending ? 9 : 5);
      }
    });
  } finally {
    fn.destroy();
    await pg.close();
  }
});
