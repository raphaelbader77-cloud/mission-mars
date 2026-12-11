import bridgeSource from "../python/bridge.py?raw";
import { Database } from "./database.js";
import definitions from "../../content/missions.json";
import domainSource from "../python/domain.py?raw";
import gameSource from "../python/game.py?raw";

import engineeringSource from "../python/engineering.py?raw";
import engineeringData from "../../content/engineering.json";
import { EngineeringSession } from "./engineering-session.js";

let engine, database, engineering, playtest, hasBackup;
const flightSave = (save) =>
  save?.version === 4
    ? {
        format: save.format,
        roster: save.roster,
        version: 3,
        state: save.state,
      }
    : save;
const combined = (flight, session) =>
  session.state
    ? { ...flight, version: 4, engineering: session.events }
    : flight;
function requireCrew(flight) {
  if (
    flight.state.completed !== definitions.length ||
    flight.state.pending_film
  )
    throw new Error("Finish the crew handover before entering engineering.");
}
async function boot({ base, slot, playtest: requested }) {
  playtest = __MARS_PLAYTEST__ && requested === true && slot.startsWith("mission-mars-playtest-v1-");
  const pyURL = new URL("vendor/pyodide/", base).href;
  const pgURL = new URL("vendor/pglite/index.js", base).href;
  const [{ loadPyodide }, { PGlite }] = await Promise.all([
    import(/* @vite-ignore */ pyURL + "pyodide.mjs"),
    import(/* @vite-ignore */ pgURL),
  ]);
  const [py, pg] = await Promise.all([
    loadPyodide({ indexURL: pyURL }),
    PGlite.create("idb://" + slot),
  ]);
  database = new Database(pg);
  await database.initialize();
  py.FS.writeFile("/home/pyodide/domain.py", domainSource);
  py.FS.writeFile("/home/pyodide/game.py", gameSource);
  py.globals.set("missions_json", JSON.stringify(definitions));
  const saved = await database.readSave();
  py.globals.set("save_json", JSON.stringify(flightSave(saved)));
  py.registerJsModule("flight_bridge", {
    query: async (input, reference) =>
      JSON.stringify(await database.evaluate(input, reference)),
  });
  await py.runPythonAsync(bridgeSource);
  engine = py.globals.get("operate");
  py.runPython(engineeringSource);
  const rules = py.globals.get("engineering_decision");
  const description = JSON.stringify(engineeringData);
  engineering = new EngineeringSession((...args) =>
    JSON.parse(rules(description, JSON.stringify(args))),
  );
  const flight = await call("status");
  // Copy the original before any migrated event log can replace its payload.
  if (saved && saved.roster !== flight.save.roster)
    await database.commit(tx=>tx.query("INSERT INTO public.game_save VALUES(2,$1::jsonb) ON CONFLICT DO NOTHING",[JSON.stringify(saved)]));
  if (saved?.version === 4) {
    requireCrew(flight);
    await database.commit(async tx => {
      await engineering.restore(tx,saved.engineering);
      await engineering.upgrade(tx);
      await database.save(combined(flight.save,engineering),tx);
    });
  }
  if (saved?.version !== 4 && saved && saved.roster !== flight.save.roster)
    await database.commit(tx => database.save(flight.save,tx));
  hasBackup = Boolean(await database.readSave(2));
  return present(flight);
}
async function call(action, value) {
  return JSON.parse(await engine(action, JSON.stringify(value ?? null)));
}
function present(flight) {
  flight.state.engineering = engineering.view();
  flight.state.hasBackup = hasBackup;
  return flight;
}
async function execute(action, value) {
  if (action === "export-backup") return {answer:await database.readSave(2)};
  if (action === "inspect") return { answer: await database.inspect() };
  if (action === "engineering-fields" && engineering.state) return {answer: await database.describe("engineering")};
  const prior = await call("status");
  if (__MARS_PLAYTEST__ && playtest && action === "dev-jump") {
    const { missionCheckpoint } = await import("./playtest-checkpoints.js");
    value = missionCheckpoint(prior.save, value);
    action = "import";
  }
  if (action === "export") {
    const save = combined(prior.save, engineering);
    return { answer: __MARS_PLAYTEST__ && playtest ? { ...save, format: "mission-mars-playtest" } : save };
  }
  if (__MARS_PLAYTEST__ && playtest && action === "import" && value?.format === "mission-mars-playtest")
    value = { ...value, format: "mission-mars" };
  if (action.startsWith("eng-")) {
    requireCrew(prior);
    const next = engineering.fork();
    try {
      const answer = await database.commit(async (tx) => {
        const response = await next.command(tx, action.slice(4), value);
        if (
          next.events.length !== engineering.events.length ||
          ["eng-reset-mission", "eng-restart"].includes(action)
        )
          await database.save(combined(prior.save, next), tx);
        return response;
      });
      engineering = next;
      return present({ ...prior, answer });
    } catch (error) {
      if (action !== "eng-run") throw error;
      let message =
        error.message.match(/ValueError: ([^\n]+)/)?.[1] ??
        error.message.split("\n")[0];
      if (error.code === "23514")
        message =
          "Use a positive whole-number crafting quantity (1–999). No changes were saved.";
      if (error.code === "23503")
        message =
          "That material is not in inventory. Check its name and capitalisation.";
      return present({ ...prior, answer: { error: true, accepted: false, message,
        help:error.code && !["23514","23503"].includes(error.code) ? "Database request failed. Check your values and the table columns." : "" } });
    }
  }
  const next = engineering.fork();
  try {
    const result = await call(
      action,
      action === "import" ? flightSave(value) : value,
    );
    if (["import", "new", "reset"].includes(action)) {
      await database.commit(async (tx) => {
        if (action === "import" && value.roster !== result.save.roster)
          await tx.query("INSERT INTO public.game_save VALUES(2,$1::jsonb) ON CONFLICT DO NOTHING",[JSON.stringify(value)]);
        if (action === "import" && value?.version === 4) {
          requireCrew(result);
          if (!value.engineering?.length)
            throw new Error("Missing engineering record.");
          await next.restore(tx, value.engineering);
          await next.upgrade(tx);
        } else {
          if (__MARS_PLAYTEST__ && playtest && next.state) {
            // These two schemas belong to this isolated playtest database.
            await tx.exec("DROP SCHEMA engineering, engineering_probe CASCADE");
          }
          await next.restore(tx, []);
        }
        await database.save(combined(result.save, next), tx);
      });
      engineering = next;
      hasBackup = Boolean(await database.readSave(2));
    } else if (JSON.stringify(prior.save) !== JSON.stringify(result.save))
      await database.commit(tx => database.save(combined(result.save, engineering),tx));
    return present(result);
  } catch (error) {
    await call("import", prior.save);
    throw error;
  }
}
async function handle({ id, action, value }) {
  try {
    const result =
      action === "boot" ? await boot(value) : await execute(action, value);
    delete result.save;
    self.postMessage({ id, result });
  } catch (e) {
    const message =
      e.message?.match(/ValueError: ([^\n]+)/)?.[1] || e.message || String(e);
    self.postMessage({ id, error: message });
  }
}
// Pyodide and PGlite each have a single interpreter/connection.
let tail = Promise.resolve();
self.onmessage = (event) => {
  tail = tail.then(() => handle(event.data));
};
