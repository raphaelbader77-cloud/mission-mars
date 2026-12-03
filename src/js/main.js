import { cinematic, welcomeFrame, score } from "./cinematic.js";
import { startTour } from "./tour.js";
import { teachingCode } from "./learning.js";
import guideEntries from "../../content/guide.json";
import "../style.css";
import { $, esc, btn, tone, notify } from "./ui-kit.js";
import {
  header,
  menu,
  foot,
  missionScreen,
  missions,
} from "./screens.js";
import { completed, feedback as feedbackView } from "./screens.js";
import {
  modal,
  closeModal,
  guidePanel,
  directory,
  settings,
  explorer,
  credits,
} from "./panels.js";
import { Runtime } from "./runtime.js";

const runtime = new Runtime();
let state = {
  started: false,
  current: 1,
  completed: 0,
  sound: true,
  motion: true,
};
let screen = "menu",
  replay = null,
  editor = null,
  hints = 0,
  output = null,
  busy = false;
let databaseCache, bootError, pendingImport;
const drafts = new Map();
const mission = () => missions[state.current - 1];
const inFilm = () => ["brief", "film", "replay"].includes(screen);
let ready;
function toolbar() {
  document.body.classList.toggle("still", !state.motion);
  const el = document.querySelector("header");
  if (el) el.outerHTML = header(state, screen !== "menu");
}
async function send(action, value) {
  await ready;
  if (bootError) throw bootError;
  const response = await runtime.send(action, value);
  if (response.state) state = response.state;
  toolbar();
  return response.answer;
}
function paint() {
  editor?.destroy();
  editor = null;
  const content =
    screen === "menu"
      ? menu(state)
      : inFilm()
        ? cinematic(state, replay?.frame ?? state.intro_frame, replay?.milestone ?? (screen === "film" ? state.pending_film : 0), Boolean(replay))
        : screen === "final"
          ? completed(state)
          : missionScreen(state, mission());
  $("app").innerHTML =
    '<main class="shell">' +
    header(state, screen !== "menu") +
    content +
    foot() +
    "</main>";
  toolbar();
  score(inFilm(), state.volume);
  window.scrollTo(0, 0);
  document.querySelector("#frame-title")?.focus({ preventScroll:true });
  if (screen === "mission") {
    const m = mission();
    const target = $("editor");
    import("./editor.js")
      .then(({ buildEditor }) => {
        if (!target.isConnected) return;
        editor = buildEditor(
          target,
          drafts.get(m.id) ?? "",
          () => dispatch("run"),
          (val) => drafts.set(m.id, val),
        );
      })
      .catch((e) => notify(e.message));
    renderHints();
    renderResult();
  }
}
function enter(next) {
  closeModal();
  replay = null;
  screen = next;
  output = null;
  hints = 0;
  paint();
}
function renderResult() {
  if (output) $("result").innerHTML = feedbackView(output, mission());
  else if (state.current <= state.completed)
    $("result").innerHTML =
      '<div class="panel replay"><small>Previously completed · replay this assignment at any time.</small>' +
      btn(
        "next",
        state.current === missions.length ? "View flight crew" : "Next mission",
        "secondary",
      ) +
      "</div>";
  else $("result").innerHTML = '<div class="panel"><strong>Query results</strong><small> · Awaiting transmission</small></div>';
}
function renderHints() {
  $("hint-log").innerHTML = mission()
    .hints.slice(0, hints)
    .map(
      (h, i) =>
        "<div><small>" +
        ["1 · CONCEPT", "2 · SYNTAX", "3 · SOLUTION"][i] +
        "</small>" +
        (i === 2 ? "<pre>" + teachingCode(h,guideEntries[mission().guide-1].focus) + "</pre>" : "<p>" + esc(h) + "</p>") +
        "</div>",
    )
    .join("");
  $("hint-btn").textContent =
    hints === 3 ? "All hints revealed" : "Reveal hint " + (hints + 1) + " of 3";
  $("hint-btn").disabled = hints === 3;
}
function replaceQuery(value) {
  if (editor) {
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: value },
    });
    editor.focus();
  }
}
function confirmPanel(title, text, action, label) {
  modal(
    title,
    "<p>" +
      esc(text) +
      '</p><div class="buttons">' +
      btn(action, label, "primary") +
      btn("close", "Cancel", "secondary") +
      "</div>",
  );
}
async function startNew() {
  await send("new");
  drafts.clear();
  enter("brief");
}
function launchTour() {
  startTour({ save: () => send("tour-done") });
}
function resume() {
  if (!state.intro_seen) enter("brief");
  else if (state.pending_film === state.current) enter("film");
  else if (state.completed === missions.length && state.current === missions.length) enter("final");
  else {
    enter("mission");
    if (!state.tour_seen) launchTour();
  }
}
async function attempt(value) {
  output = await send("attempt", value);
  renderResult();
  tone(output.status === "pass" ? "ok" : "bad", state.sound);
  if (output.status === "pass") {
    document.querySelector(".segments").setAttribute("aria-label", state.completed + " missions completed");
    const bars = document.querySelectorAll(".segments i");
    bars.forEach((el, i) => {
      el.classList.toggle("done", i < state.completed);
      if (i < state.completed) el.classList.remove("active");
    });
  }
}
async function handler(action, el) {
  switch (action) {
    case "home":
      enter("menu");
      break;
    case "close":
      closeModal();
      break;
    case "guide":
      guidePanel(state);
      break;
    case "credits":
      credits();
      break;
    case "settings":
      await ensure();
      settings(state);
      break;
    case "chapters":
      await ensure();
      directory(state);
      break;
    case "new":
      await ensure();
      if (state.started)
        confirmPanel(
          "Start a new game?",
          "This replaces your local flight record. Export your current save in Settings to keep a copy.",
          "confirm-new",
          "Start New Game",
        );
      else await startNew();
      break;
    case "confirm-new":
      await startNew();
      break;
    case "continue":
      await ensure();
      if (state.started) resume();
      break;
    case "film-back":
    case "film-next":
    case "film-skip": {
      const frame = replay?.frame ?? state.intro_frame;
      if (replay && (replay.milestone || (frame === welcomeFrame && action === "film-next"))) {
        screen = replay.origin;
        replay = null;
        paint();
      } else if (screen === "film") {
        await send("film-done");
        resume();
      } else if (frame === welcomeFrame && action === "film-next") {
        await send("intro");
        resume();
      } else {
        const next = action === "film-skip" ? welcomeFrame : frame + (action === "film-back" ? -1 : 1);
        if (replay) replay.frame = next;
        else await send("frame", next);
        paint();
      }
      break;
    }
    case "replay-intro":
    case "replay-film":
      closeModal();
      replay = { origin: replay?.origin ?? screen, frame: 0, milestone: Number(el.dataset.id ?? 0) };
      screen = "replay";
      paint();
      break;
    case "tour":
    case "replay-tour": {
      closeModal();
      const origin = screen;
      if (origin !== "mission") {
        screen = "mission";
        paint();
      }
      startTour({
        onClose() {
          if (origin !== "mission") {
            screen = origin;
            paint();
          }
        },
      });
      break;
    }
    case "explore":
      databaseCache ??= await send("inspect");
      explorer(databaseCache);
      break;
    case "run":
      if (editor) await attempt(editor.state.doc.toString());
      break;
    case "hint":
      hints = Math.min(hints + 1, 3);
      renderHints();
      break;
    case "clear":
      replaceQuery("");
      break;
    case "reset-query":
      drafts.delete(state.current);
      replaceQuery("");
      hints = 0;
      renderHints();
      output = null;
      renderResult();
      break;
    case "mission-select":
      if (!state.started) {
        await startNew();
        break;
      }
      if (state.pending_film && Number(el.dataset.id) > state.pending_film) {
        enter("film");
        break;
      }
      await send("select", Number(el.dataset.id));
      if (!state.intro_seen || !state.tour_seen) resume();
      else enter("mission");
      break;
    case "next":
      if (state.pending_film === state.current) { enter("film"); break; }
      if (state.current === missions.length) {
        enter("final");
        break;
      }
      await send("select", state.current + 1);
      enter("mission");
      break;
    case "summary":
      enter(state.pending_film === missions.length ? "film" : "final");
      break;
    case "sound":
    case "motion": {
      const open = $("dialog").open;
      await send("settings", { [action]: !state[action] });
      if (action === "sound" && state.sound) tone("click", true);
      if (open) settings(state);
      break;
    }
    case "export": {
      const data = await send("export");
      const link = document.createElement("a"),
        url = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], {
            type: "application/json",
          }),
        );
      link.href = url;
      link.download = "mission-mars-save.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      notify("Flight record exported.");
      break;
    }
    case "import":
      $("file").click();
      break;
    case "confirm-import":
      await send("import", pendingImport);
      pendingImport = null;
      drafts.clear();
      enter("menu");
      notify("Flight record restored.");
      break;
    case "reset":
      confirmPanel(
        "Reset progress?",
        "This clears your crew and completed assignments on this device.",
        "confirm-reset",
        "Reset Progress",
      );
      break;
    case "confirm-reset":
      await send("reset");
      drafts.clear();
      enter("menu");
      notify("Local progress reset.");
      break;
  }
}
async function ensure() {
  if (!bootError && !runtime.release && !$("dialog").open)
    modal(
      "Connecting to ARES",
      '<p class="loading">Starting the local Python interpreter and flight database…</p>',
    );
  await ready;
  if (bootError) throw bootError;
  if ($("dialog").querySelector(".loading")) closeModal();
}
async function dispatch(action, el) {
  if (busy) return;
  busy = true;
  try {
    if (!["run", "sound"].includes(action))
      tone("click", state.sound);
    await handler(action, el);
  } catch (e) {
    if (bootError)
      modal(
        "Flight computer offline",
        "<p>" +
          esc(bootError.message) +
          "</p>" +
          btn("reload", "Retry connection", "primary"),
      );
    else notify(e.message);
  } finally {
    busy = false;
  }
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  if (el.dataset.act === "reload") {
    location.reload();
    return;
  }
  dispatch(el.dataset.act, el);
});
document.addEventListener("input", e => {
  if (e.target.matches(".score-volume") && inFilm()) score(true, Number(e.target.value));
});
document.addEventListener("change", async (e) => {
  try {
    if (e.target.matches(".score-volume")) {
      await send("volume", Number(e.target.value));
      document.querySelectorAll(".score-volume").forEach(input => input.value = state.volume);
    }
    if (e.target.id === "pilot") {
      await send("pilot", e.target.value);
      paint();
    }
    if (e.target.id === "file" && e.target.files.length) {
      const file = e.target.files[0];
      if (file.size > 65536)
        throw new Error("Save files must be smaller than 64 KiB.");
      try {
        pendingImport = JSON.parse(await file.text());
      } catch {
        throw new Error("This file is not valid JSON.");
      }
      confirmPanel(
        "Restore flight record?",
        "Importing replaces the current local save.",
        "confirm-import",
        "Import Save",
      );
    }
  } catch (e) {
    notify(e.message);
  }
});
paint();
ready = runtime
  .start()
  .then((s) => {
    state = s;
    if (screen === "menu") paint();
    else toolbar();
  })
  .catch((e) => {
    bootError = e;
    notify("Flight computer unavailable. Open New Game for details.");
  });
