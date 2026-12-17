import bridgeSource from "../python/bridge.py?raw";
import { Database } from "./database.js";
import definitions from "../../content/missions.json";
import domainSource from "../python/domain.py?raw";
import gameSource from "../python/game.py?raw";

import engineeringSource from "../python/engineering.py?raw";
import engineeringData from "../../content/engineering.json";
import { EngineeringSession } from "./engineering-session.js";

import transitSource from "../python/transit.py?raw";
import { TransitSession } from "./transit-session.js";
import { grade, seedTransit } from "./transit-sql.js";

import surfaceSource from "../python/surface.py?raw";
import { SurfaceSession } from "./surface-session.js";

let surface;
let transit,
  practice,
  crewPractice,
  reviewed = false;
let engine, database, engineering, playtest, hasBackup;
const flightSave = (save) =>
  [4, 5, 6].includes(save?.version)
    ? {
        format: save.format,
        roster: save.roster,
        version: 3,
        state: save.state,
      }
    : save;
function combined(flight, session, trip = transit, ground = surface) {
  if (!session.state) return flight;
  const save = { ...flight, version: 4, engineering: session.events };
  if (!trip?.state) return save;
  const orbit = { ...save, version: 5, transit: trip.pack() };
  return ground?.state
    ? { ...orbit, version: 6, surface: ground.pack() }
    : orbit;
}
async function prepareReview() {
  if (!reviewed) {
    await database.pg.transaction((tx) => seedTransit(tx, 6, false, true));
    reviewed = true;
  }
}
// Grade inside short read-only transactions. Consume that evidence only
// after replaying the upstream engineering record in the atomic restore.
async function review(record) {
  if (!Array.isArray(record?.events) || record.events.length > 21)
    throw new Error("invalid");
  await prepareReview();
  const answers = [];
  for (const entry of record.events) {
    if (entry?.[0] !== "pass") continue;
    const slot = answers.length;
    if (slot >= 8) throw new Error("invalid");
    const sql = entry[3],
      mission = [1, 2, 3, 4, 5, 6, 6, 7][slot];
    const answer = await grade(database.pg, { slot, mission }, sql, true);
    if (!answer.accepted) throw new Error("invalid");
    answers.push({ ...answer, sql });
  }
  return answers;
}
async function restoreTrip(tx, flight, yard, trip, record, checked) {
  trip.start(flight.state.crew, yard);
  await trip.replay(database.pg, record, checked);
  await trip.writeLogs(tx);
}
async function saveRestored(tx, original, current) {
  // Keep the first pre-migration payload in the existing backup slot.
  const migrated =
    original &&
    (original.roster !== current.roster ||
      original.version !== current.version ||
      original.engineering?.length !== current.engineering?.length);
  if (migrated)
    await tx.query(
      "INSERT INTO public.game_save VALUES(2,$1::jsonb) ON CONFLICT DO NOTHING",
      [JSON.stringify(original)],
    );
  await database.save(current, tx);
}
function requireCrew(flight) {
  if (
    flight.state.completed !== definitions.length ||
    flight.state.pending_film
  )
    throw new Error("Finish the crew handover before entering engineering.");
}
async function boot({ base, slot, playtest: requested }) {
  playtest =
    __MARS_PLAYTEST__ &&
    requested === true &&
    slot.startsWith("mission-mars-playtest-v1-");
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
  // Keep startup of a crew or engineering save independent of transit imports.
  let decide;
  transit = new TransitSession((...args) => {
    if (!decide) {
      py.runPython(transitSource);
      decide = py.globals.get("transit_decision");
    }
    return JSON.parse(decide(JSON.stringify(args)));
  });
  let surfaceRules;
  surface = new SurfaceSession((...args) => {
    if (!surfaceRules) {
      py.runPython(surfaceSource);
      surfaceRules = py.globals.get("surface_decision");
    }
    return JSON.parse(surfaceRules(JSON.stringify(args)));
  });
  const flight = await call("status");
  if ([4, 5, 6].includes(saved?.version)) {
    const checked = saved.version >= 5 ? await review(saved.transit) : null;
    requireCrew(flight);
    await database.commit(async (tx) => {
      await engineering.restore(tx, saved.engineering);
      await engineering.upgrade(tx);
      if (checked)
        await restoreTrip(
          tx,
          flight,
          engineering,
          transit,
          saved.transit,
          checked,
        );
      if (saved.version === 6)
        await surface.restore(tx, transit.state, saved.surface);
      await saveRestored(tx, saved, combined(flight.save, engineering));
    });
  } else if (
    saved &&
    (saved.version < 3 || saved.roster !== flight.save.roster)
  )
    await database.commit((tx) => saveRestored(tx, saved, flight.save));
  hasBackup = Boolean(await database.readSave(2));
  return present(flight);
}
async function call(action, value) {
  return JSON.parse(await engine(action, JSON.stringify(value ?? null)));
}
function present(flight) {
  flight.state.engineering = engineering.view();
  flight.state.orbit = transit.view();
  flight.state.surface = surface.view();
  flight.state.transit = practice
    ? practice.view()
    : (surface.view() ?? transit.view());
  flight.state.practice = Boolean(practice || crewPractice);
  flight.state.hasBackup = hasBackup;
  return flight;
}
async function execute(action, value) {
  if (database.uncertain) throw new Error("transit.save");
  if (action === "export-backup") return { answer: await database.readSave(2) };
  if (action === "inspect") return { answer: await database.inspect() };
  if (action === "engineering-fields" && engineering.state)
    return { answer: await database.describe("engineering") };
  const prior = await call("status");
  if (__MARS_PLAYTEST__ && playtest && action === "dev-jump") {
    const { missionCheckpoint } = await import("./playtest-checkpoints.js");
    value = missionCheckpoint(prior.save, value);
    action = "import";
  }
  if (action === "export") {
    const save = combined(prior.save, engineering);
    return {
      answer:
        __MARS_PLAYTEST__ && playtest
          ? { ...save, format: "mission-mars-playtest" }
          : save,
    };
  }
  if (
    __MARS_PLAYTEST__ &&
    playtest &&
    action === "import" &&
    value?.format === "mission-mars-playtest"
  )
    value = { ...value, format: "mission-mars" };
  if (action === "practice-end") {
    practice = crewPractice = null;
    return present(prior);
  }
  if (action === "orbit-archive" && transit.state?.done)
    return { answer: await transit.inspect(database, false) };
  if (
    action === "surface-enter" ||
    action === "surface-practice" ||
    (action.startsWith("transit-") &&
      action !== "transit-practice" &&
      (practice ? practice instanceof SurfaceSession : surface.state))
  ) {
    requireCrew(prior);
    if (!transit.state?.done) throw new Error("invalid");
    const current = practice ?? surface;
    if (action === "transit-inspect")
      return { answer: await current.inspect(database) };
    const training = action === "surface-practice";
    const next = training
      ? new SurfaceSession(surface.decide, true)
      : current.fork();
    const answer = await database.commit(async (tx) => {
      let result;
      if (training) {
        const { chapter, mission } = value;
        if (
          practice ||
          ![4, 5].includes(chapter) ||
          !Number.isInteger(mission) ||
          mission < 1 ||
          mission > (chapter === 4 ? 5 : 4) ||
          chapter > surface.state.chapter ||
          (chapter === surface.state.chapter &&
            mission >= surface.state.mission &&
            !surface.state.done)
        )
          throw new Error("invalid");
        await next.restore(
          tx,
          transit.state,
          surface.checkpoint(chapter, mission),
        );
      } else if (action === "surface-enter" && !practice) {
        await next.enter(tx, transit.state, value);
      } else if (action === "transit-run") {
        result = await next.run(tx, value);
        if (!result.accepted) return result;
      } else if (action === "transit-next" && !practice) next.next(value);
      else if (action === "transit-scene" && !practice) next.scene(value);
      else if (
        action === "transit-restore" ||
        (action === "transit-restart" && !practice)
      ) {
        const { chapter, mission } = current.state;
        const record = current.checkpoint(
          chapter,
          action === "transit-restore" ? mission : null,
        );
        await next.restore(tx, transit.state, record);
      } else throw new Error("invalid");
      if (!next.practice)
        await database.save(
          combined(prior.save, engineering, transit, next),
          tx,
        );
      return result;
    });
    if (next.practice) practice = next;
    else surface = next;
    return present({ ...prior, answer });
  }
  if (action.startsWith("transit-")) {
    requireCrew(prior);
    const current = practice ?? transit;
    if (!current.state && action !== "transit-start")
      throw new Error("invalid");
    if (action === "transit-inspect" && current.state)
      return { answer: await current.inspect(database, !!practice) };
    const next = current.fork();
    let answer,
      reset = false;
    if (action === "transit-practice" || action === "transit-restore") {
      const isPractice = action === "transit-practice";
      if (
        isPractice &&
        (practice || !(value < current.state.mission || current.state.done))
      )
        throw new Error("invalid");
      if (!isPractice && (current.state.scene || current.state.done))
        throw new Error("invalid");
      await prepareReview();
      next.start(prior.state.crew, engineering);
      await next.replay(
        database.pg,
        current.checkpoint(isPractice ? value : current.state.mission),
      );
      if (isPractice) {
        practice = next;
        return present(prior);
      }
    } else if (action === "transit-restart" || action === "transit-start") {
      if (practice || (action === "transit-start" && current.state))
        throw new Error("invalid");
      next.start(prior.state.crew, engineering);
      reset = true;
    } else if (action === "transit-run") {
      answer = await next.run(database.pg, value, !!practice);
      if (!answer.accepted) return present({ ...prior, answer });
    } else if (action === "transit-next" && !practice) next.next(value);
    else if (action === "transit-scene" && !practice) next.scene(value);
    else throw new Error("invalid");
    if (practice) practice = next;
    else {
      await database.commit(async (tx) => {
        await next.writeLogs(tx, reset ? null : current.state);
        await database.save(combined(prior.save, engineering, next), tx);
      });
      transit = next;
    }
    return present({ ...prior, answer });
  }
  if (
    transit.state &&
    ["select", "attempt", "restart-reports"].includes(action)
  ) {
    // A completed crew assignment can still be practised, in isolation.
    try {
      await call("import", crewPractice ?? prior.save);
      const result = await call(action, value);
      crewPractice = result.save;
      return present(result);
    } finally {
      await call("import", prior.save);
    }
  }
  if (transit.state && action.startsWith("eng-")) throw new Error("invalid");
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
      return present({
        ...prior,
        answer: {
          error: true,
          accepted: false,
          message,
          help:
            error.code && !["23514", "23503"].includes(error.code)
              ? "Database request failed. Check your values and the table columns."
              : "",
        },
      });
    }
  }
  const next = engineering.fork();
  try {
    if (
      action === "import" &&
      ((![5, 6].includes(value?.version) && value?.transit) ||
        (value?.version !== 6 && value?.surface))
    )
      throw new Error("transit.invalid");
    const result = await call(
      action,
      action === "import" ? flightSave(value) : value,
    );
    if (["import", "new", "reset"].includes(action)) {
      const trip = new TransitSession(transit.decide);
      const ground = new SurfaceSession(surface.decide);
      const checked =
        action === "import" && [5, 6].includes(value?.version)
          ? await review(value.transit)
          : null;
      await database.commit(async (tx) => {
        if (action === "import" && [4, 5, 6].includes(value?.version)) {
          requireCrew(result);
          if (!value.engineering?.length)
            throw new Error("Missing engineering record.");
          await next.restore(tx, value.engineering);
          await next.upgrade(tx);
          if (checked)
            await restoreTrip(tx, result, next, trip, value.transit, checked);
          if (value.version === 6)
            await ground.restore(tx, trip.state, value.surface);
        } else {
          if (__MARS_PLAYTEST__ && playtest && next.state) {
            // These two schemas belong to this isolated playtest database.
            await tx.exec("DROP SCHEMA engineering, engineering_probe CASCADE");
          }
          await next.restore(tx, []);
        }
        await saveRestored(
          tx,
          action === "import" ? value : null,
          combined(result.save, next, trip, ground),
        );
      });
      transit = trip;
      surface = ground;
      practice = crewPractice = null;
      engineering = next;
      hasBackup = Boolean(await database.readSave(2));
    } else if (JSON.stringify(prior.save) !== JSON.stringify(result.save))
      await database.commit((tx) =>
        database.save(combined(result.save, engineering), tx),
      );
    return present(result);
  } catch (error) {
    await call("import", prior.save);
    if (
      action === "import" &&
      [5, 6].includes(value?.version) &&
      !database.uncertain
    )
      throw new Error("transit.invalid");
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
