import {surfaceLessons, surfaceFrames, surfaceText} from "./surface-course.js";
import {tour as surfaceTour} from "./surface-view.js";
import { engineeringSolution } from "./engineering-help.js";
import * as trip from "./transit-view.js";
import {lessons,gates} from "./transit-course.js";
import {t} from "./i18n.js";
import { cinematic, welcomeFrame, score } from "./cinematic.js";
import {engineeringLesson} from "./engineering-session.js";
import {engineeringScreen, engineeringFilm, engineeringEnd, engineeringFeedback, engineeringGuide, tourMenu, tours, tourAt} from "./engineering-view.js";
import { inventorySection } from "./inventory-view.js";
import engineeringContent from "../../content/engineering.json";
import "../engineering.css";
import { startTour } from "./tour.js";
import { showHints } from "./learning.js";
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
  tablesOverview,
  credits,
} from "./panels.js";
import { Runtime } from "./runtime.js";

import {startLocalization, language, hasPreference, setLanguage} from "./i18n.js";
startLocalization();
const playtest = __MARS_PLAYTEST__ && new URLSearchParams(location.search).get("mode") !== "regular";
const dev = playtest ? await import("./playtest-ui.js") : null;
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
let databaseCache, engineeringFields, bootError, pendingImport;
let hintMission;
let selectedReport, practiceOrigin;
function crewReport() {
  const reports = mission().reports;
  if (!reports) return;
  const mask = state.final_reports || 0;
  if ((mask & 3) === 3) return reports[2];
  return reports.find((r,i) => i < 2 && !(mask & (1 << i)) && r.id === selectedReport)
    ?? reports[mask & 1 ? 1 : 0];
}
const drafts = new Map();
const activeLesson = () => (state.transit.chapter ? surfaceLessons : lessons)[state.transit.slot];
const mission = () => missions[state.current - 1];
const finale = () => screen==="transit-film" && (replay ?? state.transit)?.scene==="home";
const inFilm = () => ["brief", "film", "replay"].includes(screen);
let ready;
function toolbar() {
  document.body.classList.toggle("still", !state.motion);
  const el = document.querySelector("header");
  if (el) el.outerHTML = header(state, screen !== "menu", dev?.modeButton);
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
    screen==="transit-film" ? trip.film(state,replay) :
    screen==="transit-end" ? trip.orbit(state.transit) :
    screen==="transit" ? trip.workbench(state,output) :
    dev && screen === "engineering-replay" ? engineeringFilm({ scene: "opening", frame: replay.frame }) :
    screen === "engineering"
      ? engineeringScreen(state.engineering,output)
      : screen === "engineering-film" ? engineeringFilm(state.engineering)
      : screen === "engineering-end" ? engineeringEnd()
      : screen === "menu" ? menu(state)
      : inFilm()
        ? cinematic(state, replay?.frame ?? state.intro_frame, replay?.milestone ?? (screen === "film" ? state.pending_film : 0), Boolean(replay))
        : screen === "final"
          ? completed(state)
          : missionScreen(state, mission(), crewReport());
  $("app").innerHTML =
    '<main class="shell">' +
    header(state, screen !== "menu", dev?.modeButton) +
    content +
    foot() +
    "</main>";
  toolbar();
  score(inFilm() || screen==="transit-film" || screen === "engineering-film" || (dev && screen === "engineering-replay"), state.volume, finale());
  window.scrollTo(0, 0);
  document.querySelector("#frame-title")?.focus({ preventScroll:true });
  if (screen === "mission" || screen === "engineering" || screen==="transit") {
    const flying=screen==="transit";
    const eng = screen === "engineering";
    const key = flying ? transitKey() : eng ? "eng-"+state.engineering.mission : mission().id;
    const target = $("editor");
    import("./editor.js")
      .then(({ buildEditor }) => {
        if (!target.isConnected) return;
        editor = buildEditor(
          target,
          drafts.get(key) ?? (flying?state.transit.starter:""),
          () => dispatch(flying?"transit-run":eng ? "eng-run" : "run"),
          (val) => {
            drafts.set(key,val);
            if(output) { output=null; renderResult(); }
          },
        );
      })
      .catch((e) => notify(e.message));
    renderHints();
    if (!eng) renderResult();
  }
}
function enter(next) {
  closeModal();
  replay = null;
  screen = next;
  output = null;
  if(next==="transit"){
    if(hintMission!==transitKey())hints=0;
    hintMission=transitKey();
  }
  if (next === "mission" || next === "engineering") {
    const key = next === "mission" ? "flight-" + state.current : "engineering-" + state.engineering.mission;
    if (key !== hintMission) hints = 0;
    hintMission = key;
  }
  paint();
}
function renderResult() {
  if(screen==="transit"){
    $("result").innerHTML=trip.receipt(state,output);
    return;
  }
  if(screen==="engineering") {
    $("eng-result").outerHTML=engineeringFeedback(state.engineering,output);
    return;
  }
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
  if(screen==="transit"){
    const m=activeLesson();
    showHints(m.hints,hints,m.product && state.transit.rows.crafting.length ? ["DELETE FROM crafting;",m.sql] : m.sql,m.focus);
    return;
  }
  if (screen === "engineering") {
    const {mission,step}=state.engineering;
    const m=engineeringLesson(state.engineering);
    const lines=Array.isArray(m.hints[0]) ? m.hints[step] : m.hints;
    const flight=state.engineering;
    const solution = hints === 3 && !flight.passed ? engineeringSolution(flight) : undefined;
    const remaining=flight.rows.spacecraft.filter(r=>!r.installed && (mission===11 || r.system==="Power Module"));
    if ([10,11].includes(mission) && remaining.length) {
      const target=remaining.find(r=>flight.rows.inventory.some(i=>i.material===r.system && i.quantity>0)) ?? remaining[0];
      const stock=new Map(flight.rows.inventory.map(i=>[i.material,i.quantity]));
      const missing=flight.rows.recipes.filter(r=>r.product===target.system && (stock.get(r.material)??0)<r.quantity);
      const clue=stock.get(target.system)>0 ? "Ready to install: "+target.system : missing.length
        ? "Still needed for "+target.system+": "+missing.map(r=>r.material+" × "+(r.quantity-(stock.get(r.material)??0))).join(", ")
        : "Ingredients ready for "+target.system;
      showHints([clue,...lines.slice(1)],hints,solution,m.focus);
    } else showHints(lines,hints,solution,m.focus);
  } else {
    const m=mission();
    showHints(crewReport()?.hints ?? m.hints,hints,crewReport()?.solution ?? m.solution,guideEntries[m.guide-1].focus);
  }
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
  hintMission = null;
  enter("brief");
}
function launchTour() {
  startTour({ save: () => send("tour-done") });
}
function engineeringTour(id) {
  closeModal();
  startTour({steps:tours[id],save:()=>send("eng-tour",id)});
}
function engineeringResume() {
  const s=state.engineering;
  if (s.scene === "alarm" && !s.frame) tone("bad",state.sound);
  enter(s.scene ? "engineering-film" : s.done ? "engineering-end" : "engineering");
  const id=tourAt(s.mission);
  if(screen==="engineering" && id && !s.tours.includes(id)) engineeringTour(id);
}
function focusStep() {
  const objective = document.querySelector(".briefing-panel .objective");
  objective.querySelector("h3").focus({preventScroll: true});
  objective.scrollIntoView({block: "nearest", behavior: "instant"});
}
function refreshWorkbench() {
  const template=document.createElement("template");
  template.innerHTML=engineeringScreen(state.engineering,output);
  for(const selector of [".eng-head .segments",".engineering .speech",".engineering .objective","#eng-result","#station","#assembly"]) {
    const current=document.querySelector(selector), replacement=template.content.querySelector(selector);
    if(current && replacement && (selector==="#eng-result" || current.outerHTML!==replacement.outerHTML))
      current.replaceWith(replacement);
  }
  document.querySelector('[data-act="eng-run"]').disabled=state.engineering.passed;
}
const transitKey = () => (state.practice ? "practice-" : "transit-") + (state.transit.chapter??3)+"-"+state.transit.mission;
function clearTrip() {
  for (const key of drafts.keys()) if (/^(practice|transit)-/.test(key)) drafts.delete(key);
  hints = 0;
  hintMission = null;
}
function flightTour() {
  startTour({ steps: state.transit.chapter ? surfaceTour : trip.introSteps, nova: true });
}
function resume() {
  if(state.transit){
    const s=state.transit;
    enter(s.scene?"transit-film":s.done?"transit-end":"transit");
    return;
  }
  if(state.engineering) { engineeringResume(); return; }
  if (!state.intro_seen) enter("brief");
  else if (state.pending_film === state.current) enter("film");
  else if (state.completed === missions.length && state.current === missions.length) enter("final");
  else {
    enter("mission");
    if (!state.tour_seen) launchTour();
  }
}
async function attempt(value) {
  const report = crewReport();
  const answer = await send("attempt", report ? {report:report.id, sql:value} : value);
  output = editor.state.doc.toString()===value ? answer : null;
  if (report && ["partial","pass"].includes(answer.status)) {
    hints = 0;
    paint();
    if (answer.status === "partial") focusStep();
  }
  renderResult();
  tone(["pass","partial"].includes(answer.status) ? "ok" : "bad", state.sound);
  if (answer.status === "pass") {
    document.querySelector(".segments").setAttribute("aria-label", state.completed + " missions completed");
    const bars = document.querySelectorAll(".segments i");
    bars.forEach((el, i) => {
      el.classList.toggle("done", i < state.completed);
      if (i < state.completed) el.classList.remove("active");
    });
  }
}
async function handler(action, el) {
  if (dev) {
    if (action === "chapters") {
      await ensure();
      modal("DEV MODE · Mission picker", dev.picker(state));
      return;
    }
    if (action === "dev-chapter") {
      dev.selectChapter(el);
      return;
    }
    if (action === "dev-jump" || action === "dev-restart") {
      const current = state.transit??state.engineering;
      const target = action === "dev-jump"
        ? { chapter: Number(el.dataset.chapter), mission: Number(el.dataset.mission) }
        : { chapter: state.transit?(state.transit.chapter??3):current ? 2 : 1, mission: current?.mission ?? state.current };
      await send("dev-jump", target);
      drafts.clear();
      hintMission = null;
      resume();
      return;
    }
    if (action === "dev-intro") {
      const origin = replay?.origin ?? screen;
      closeModal();
      replay = { origin, frame: 0, milestone: 0 };
      if(Number(el.dataset.chapter)>=3){
        replay.scene=({3:"opening",4:"valley",5:"storm"})[el.dataset.chapter];screen="transit-film";paint();return;
      }
      screen = el.dataset.chapter === "1" ? "replay" : "engineering-replay";
      paint();
      return;
    }
    if (screen === "engineering-replay" && ["eng-back", "eng-forward", "eng-skip"].includes(action)) {
      if (action === "eng-back") replay.frame--;
      else if (action === "eng-skip" || ++replay.frame === engineeringContent.scenes.opening.length) {
        screen = replay.origin;
        replay = null;
      }
      paint();
      return;
    }
    if (action === "dev-reset") {
      confirmPanel("Reset playtest save?", "Clear the crew, warehouse and mission progress in this playtest.", "confirm-reset", "Reset playtest save");
      return;
    }
    if (action === "dev-exit") {
      const url = new URL(location.href);
      url.searchParams.delete("playtest");
      url.searchParams.set("mode", "regular");
      location.assign(url);
      return;
    }
  }
  switch (action) {
    case "surface-enter":
      await ensure();
      if (state.practice) await send("practice-end");
      if (state.surface?.chapter !== Number(el.dataset.chapter))
        await send(action, Number(el.dataset.chapter));
      resume();
      break;
    case "transit-start":
      await ensure();
      if (state.practice) await send("practice-end");
      if (!state.transit) await send("transit-start");
      resume();
      break;
    case "transit-tour":
      flightTour();
      break;
    case "transit-replay":
      if (![state.orbit,state.surface].some(s=>s?.seen.includes(el.dataset.gate))) break;
      closeModal();
      replay = { scene: el.dataset.gate, origin: replay?.origin ?? screen, frame: 0 };
      screen = "transit-film";
      paint();
      break;
    case "transit-back":
    case "transit-forward":
    case "transit-skip": {
      const move = { "transit-back": "back", "transit-forward": "next", "transit-skip": "skip" }[
        action
      ];
      if (replay) {
        if (move === "back") replay.frame--;
        else if (move === "skip" || ++replay.frame === (surfaceFrames[replay.scene]??gates[replay.scene]).length) {
          screen = replay.origin;
          replay = null;
        }
        paint();
      } else {
        const scene = state.transit.scene;
        await send("transit-scene", move);
        resume();
        if (screen === "transit" && ["opening","valley","storm"].includes(scene)) flightTour();
        if (screen === "transit" && ["departure", "approach"].includes(scene))
          $("deck").classList.add("pulse");
      }
      break;
    }
    case "transit-next": {
      await send("transit-next", activeLesson().id);
      resume();
      break;
    }
    case "transit-run": {
      if (!editor || state.transit.passed) break;
      const slot = state.transit.slot;
      const value = editor.state.doc.toString();
      const answer = await send(action, value);
      output = { ...answer, slot };
      if (!answer.partial && answer.reason!=="inspectStock") tone(answer.accepted ? "ok" : "bad", state.sound);
      if (state.transit.rows && !$("inventory-button"))
        document.querySelector(".breadcrumb").insertAdjacentHTML("beforeend",trip.inventoryButton());
      if ($("station") && activeLesson().product) {
        $("station").outerHTML=trip.workshop(state.transit);
        renderHints();
      }
      if (answer.accepted) {
        const open = !$("instruments").hidden;
        $("deck").outerHTML = trip.deck(state.transit, open);
        $("deck").classList.add("pulse");
        document.querySelector('[data-act="transit-run"]').disabled = state.transit.passed;
        if (state.transit.passed) {
          document.querySelector(".transit-head .active").className = "done";
          if (!state.transit.chapter && state.transit.mission === 6)
            document.querySelector(".briefing-panel").outerHTML = trip.briefing(state);
        } else {
          hints = 0;
          renderHints();
          document.querySelector(".briefing-panel").outerHTML = trip.briefing(state);
          document.querySelector(".transit .lesson").outerHTML = trip.lesson(state.transit);
          focusStep();
        }
      } else if (editor.state.doc.toString() !== value) output = null;
      renderResult();
      break;
    }
    case "deck":
      $("instruments").hidden = !$("instruments").hidden;
      el.setAttribute("aria-expanded", String(!$("instruments").hidden));
      break;
    case "transit-restore-prompt":
      confirmPanel(
        trip.label("restore"),
        trip.label("confirmRestore"),
        "transit-restore",
        trip.label("restore"),
      );
      break;
    case "transit-restart-prompt":
      if (state.transit.chapter) {
        const restart = surfaceText("restart"+state.transit.chapter);
        confirmPanel(restart, surfaceText("resetMars"), "transit-restart", restart);
        break;
      }
      confirmPanel(
        trip.label("restartTitle"),
        trip.label("confirm"),
        "transit-restart",
        trip.label("restart"),
      );
      break;
    case "transit-restore":
    case "transit-restart":
      await send(action);
      if (state.practice) drafts.delete(transitKey());
      else clearTrip();
      hints = 0;
      resume();
      break;
    case "surface-practice":
    case "transit-practice":
      if (state.practice) await send("practice-end");
      practiceOrigin = {
        screen,
        locale: language(),
        hints,
        output,
        open: $("instruments")?.hidden === false,
      };
      await send(action, action==="surface-practice" ? {chapter:Number(el.dataset.chapter),mission:Number(el.dataset.mission)} : Number(el.dataset.mission));
      drafts.delete(transitKey());
      hints = 0;
      resume();
      break;
    case "practice-end":
      await send(action);
      if (practiceOrigin) {
        const old = practiceOrigin;
        practiceOrigin = null;
        if (old.locale !== language()) setLanguage(old.locale);
        enter(old.screen);
        if (screen === "transit") {
          output = old.output;
          hints = old.hints;
          renderHints();
          renderResult();
          if (old.open) $("deck").outerHTML = trip.deck(state.transit, true);
        }
      } else resume();
      break;
    case "crew-report":
      selectedReport = el.dataset.report;
      hints = 0; output = null; paint(); break;
    case "restart-reports":
      await send("restart-reports");
      selectedReport = null; hints = 0; output = null; paint(); break;
    case "eng-start":
      await ensure();
      if(state.practice)await send("practice-end");
      if (!state.engineering) await send("eng-start");
      engineeringResume();
      break;
    case "eng-back": case "eng-forward": case "eng-skip":
      await send("eng-scene", {"eng-back":"back","eng-forward":"next","eng-skip":"skip"}[action]);
      engineeringResume();
      break;
    case "eng-run":
      if(editor && !state.engineering.passed) {
        const value=editor.state.doc.toString(), step=state.engineering.step;
        output=await send("eng-run",value);
        tone(output.product?"fabricate":output.error?"bad":output.advance?"ok":"click",state.sound);
        if(editor.state.doc.toString()!==value) output=null;
        refreshWorkbench();
        if(step!==state.engineering.step) {
          hints=0;
          focusStep();
        }
        renderHints();
      }
      break;

    case "inventory": case "eng-book": case "inventory-section": {
      const section=el?.dataset.section ?? (action==="eng-book"?"recipes":"inventory");
      const s=state.engineering;
      if(s.mission===11 && !s.passed && !s.inspected.includes(section)) {
        await send("eng-consult",section);
        if(state.engineering.passed) refreshWorkbench();
      }
      modal("Inventory",inventorySection(screen==="transit" && state.transit.rows ? state.transit.rows : state.engineering.rows,section));
      if(action==="inventory-section") document.querySelector('.inventory-nav [aria-pressed="true"]').focus();
      break;
    }
    case "eng-next": await send("eng-next"); engineeringResume(); break;
    case "eng-tour": engineeringTour(el.dataset.tour); break;
    case "eng-tours": modal("Engineering tutorials",tourMenu(state.engineering)); break;
    case "eng-reset-prompt":
      confirmPanel("Restore this mission?", "Restore stock, the tray and work orders to the beginning of this mission.", "eng-reset-mission", "Restore mission"); break;
    case "eng-restart-prompt":
      confirmPanel("Restart Chapter 2?", "Return to the first warehouse inspection with fresh supplies. Your flight crew stays on the manifest.", "eng-restart", "Restart engineering"); break;
    case "eng-reset-mission": case "eng-restart":
      hintMission = null;
      await send(action); for(const key of drafts.keys()) if(String(key).startsWith("eng-")) drafts.delete(key);
      engineeringResume(); break;
    case "home":
      if(state.practice){await send("practice-end");practiceOrigin=null;}
      enter("menu");
      break;
    case "close":
      closeModal();
      break;
    case "guide":
      if(screen.startsWith("transit") && state.transit)modal("SQL Guide",trip.guide(state.transit));
      else if(screen.startsWith("engineering")) modal("Engineering SQL guide",engineeringGuide(state.engineering) || "<p>Use SELECT and WHERE to inspect material records.</p>");
      else guidePanel(state);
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
    case "tables":
      if(screen==="engineering" || screen==="transit") {
        engineeringFields ??= await send("engineering-fields");
        const {rows,mission}=state.engineering;
        const visible=["inventory","warehouse"];
        if(mission>=9) visible.push("crafting","recipes");
        visible.push("spacecraft");
        const flight = await send("inspect");
        const yard = visible.map(table=>({table,columns:engineeringFields[table],rows:rows[table]}));
        if (screen === "transit") {
          const tables=await send("transit-inspect");
          if(activeLesson().product) {
            for(const table of ["inventory","crafting","recipes"])
              tables.push({table,columns:engineeringFields[table],rows:state.transit.rows[table]});
          }
          const orbit=state.transit.chapter ? await send("orbit-archive") : [];
          tablesOverview(tables.filter(t=>!t.archived),[...flight,...yard,...orbit,...tables.filter(t=>t.archived)]);
        }
        else
          tablesOverview(yard, flight);
      } else {
        databaseCache = await send("inspect");
        tablesOverview(databaseCache);
      }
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
    case "export-backup":
    case "export": {
      const data = await send(action);
      if (action==="export") data.language = language();
      const link = document.createElement("a"),
        url = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], {
            type: "application/json",
          }),
        );
      link.href = url;
      link.download = action==="export-backup" ? "mission-mars-original.json" : dev ? "mission-mars-playtest.json" : "mission-mars-save.json";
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
      if (!hasPreference() && pendingImport.language) setLanguage(pendingImport.language);
      pendingImport = null;
      drafts.clear();
      hintMission = null;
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
      hintMission = null;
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
    if (!["run", "sound","transit-run"].includes(action))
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
    else if(e.message==="transit.save")modal("Flight Deck","<p>"+esc(trip.label("save"))+"</p>"+btn("reload","Retry connection","primary"));
    else notify(e.message==="transit.invalid"||e.message==="invalid"?t("transit.invalid"):e.message);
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
  if (e.target.matches(".score-volume") && (inFilm() || screen==="transit-film" || screen==="engineering-film")) score(true, Number(e.target.value), finale());
});
document.addEventListener("change", async (e) => {
  try {
    if (e.target.matches(".score-volume")) {
      await send("volume", Number(e.target.value));
      document.querySelectorAll(".score-volume").forEach(input => input.value = state.volume);
    }
    if (e.target.id === "file" && e.target.files.length) {
      const file = e.target.files[0];
      if (file.size > 8 * 1024 * 1024)
        throw new Error("Save files must be smaller than 8 MiB.");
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
  .start(playtest)
  .then((s) => {
    state = s;
    if (screen === "menu") {
      const resumeButton=document.querySelector('[data-act="continue"]');
      resumeButton.disabled=!state.started;
      if (state.started) resumeButton.removeAttribute("title");
    }
    toolbar();
  })
  .catch((e) => {
    bootError = e;
    notify("Flight computer unavailable. Open New Game for details.");
  });
