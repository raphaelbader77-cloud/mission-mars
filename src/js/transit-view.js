import { station as workshop } from "./engineering-view.js";
import * as mars from "./surface-view.js";
import {
  surfaceLessons,
  surfaceFrames,
  chapterLessons,
  surfaceText,
} from "./surface-course.js";
import chapters from "../../content/chapters.json";
import { art, btn, esc, icon, num, table } from "./ui-kit.js";
import {
  help,
  stepProgress,
  teachingCode,
  learningText,
  lessonBody,
  assistance,
  feedbackClasses,
} from "./learning.js";
import { glossary } from "./i18n.js";
import { gates, lessons, missions, frames } from "./transit-course.js";
import strings from "../../content/locales/transit.json";
import "../transit.css";

export const label = (key, values = {}) =>
  strings[key][0].replace(/\{(\w+)\}/g, (_, name) => values[name]);
const copy = (key, values) => esc(label(key, values));
const asset = (file) => new URL("art/" + file, document.baseURI).href;
const reading = (s) => ({
  window: s.beacon?.[0],
  margin: s.beacon?.[1],
  available: s.reports[3]?.[0][0],
});
const topic = [
  "ORDER BY · ASC · DESC",
  "LIMIT",
  "COUNT",
  "SUM",
  "AVG · MIN · MAX",
  "GROUP BY",
  "HAVING",
];
const instruments = [
  "schedule",
  "contacts",
  "backup",
  "power",
  "temperature",
  "coverage",
  "shortlist",
  "lock",
];
const names = {
  brown: "Oliver Brown",
  kim: "Daniel Kim",
  morgan: "Dr. Elena Morgan",
  player: "Player",
  miller: "Sarah Miller",
  chen: "Alex Chen",
  nova: "NOVA",
  reyes: "Maya Reyes",
  pilot: "Pilot",
  control: "Earth Control",
};
export const introSteps = [
  ["#deck .route-strip", help("flightStatus"), help("routeTour")],
  ["#deck-control", "Flight Deck", help("deckTour")],
  ["[data-act=tables]", "Tables Overview", help("radioTour")],
  [".transit .lesson summary", help("missionHelp"), help("lessonTour")],
  ["#hint-btn", "NOVA", help("moreHelp")],
];

export function chapterCard(state) {
  const s = state.orbit,
    open = state.engineering?.done;
  return `<section class="chapterfirst"><span class="eyebrow">${copy("directory")} · <span>${s?.done ? "COMPLETE" : open ? "UNLOCKED" : "LOCKED"}</span></span><h3>Liftoff</h3><p>Transit · ARES spacecraft</p>
  ${!open ? "<p>" + copy("locked") + "</p>" : ""}
  ${state.surface ? "" : btn("transit-start", copy(s ? "resume" : "enter"), "primary", open ? "" : "disabled")}
  ${s ? "<p>" + copy("practice") + "</p>" + missions.map((m, i) => btn("transit-practice", `<span class="idx">${num(i + 1)}</span><span>${esc(m.title)}</span><small>${i + 1 < s.mission || s.done ? "REPLAY" : i + 1 === s.mission ? "OPEN" : "LOCKED"}</small>`, "directory-row", `data-mission="${i + 1}" ${i + 1 < s.mission || s.done ? "" : "disabled"}`)).join("") : ""}</section>`;
}
export function replayControls(s) {
  if (!s) return "";
  return `<div class="buttons">${s.seen.map((g) => btn("transit-replay", copy({ opening: "intro", departure: "departure", crossing: "crossing", approach: "sight", ending: "arrival" }[g]), "linkbutton", 'data-gate="' + g + '"')).join("")}</div>`;
}
export function film(state, replay) {
  const s = state.transit,
    { scene, frame } = replay ?? s;
  const sequence = surfaceFrames[scene] ?? gates[scene].map((i) => frames[i]),
    f = sequence[frame];
  if (sequence[frame + 1] != null) {
    const image = new Image();
    image.src = asset(sequence[frame + 1].art);
  }
  return `<section class="film framed eng-film transit-film" data-frame="${gates[scene]?.[frame] != null ? gates[scene][frame] + 1 : scene + "-" + frame}" aria-label="Flight transmission">
  <div class="film-image"><img width="512" height="288" src="${asset(f.art)}" alt="${esc(f.alt)}"></div>
  <div class="film-copy"><div id="frame-title" tabindex="-1">${f.say.map(([who, text]) => `<div class="eyebrow">${names[who]}</div><p>${esc(text.replace("{window}", s?.beacon?.[0]))}</p>`).join("")}
  ${scene === "ending" ? "<small>" + copy("beacon", reading(s)) + "</small>" : ""}</div>
  <div class="film-controls"><div class="buttons">${frame ? btn("transit-back", "Back", "secondary") : ""}${btn("transit-forward", replay && frame === sequence.length - 1 ? "Return" : "Continue", "primary")}${btn("transit-skip", "Skip", "linkbutton")}</div>
  <label>Music <input class="score-volume" aria-label="Music volume" type="range" min="0" max="100" value="${state.volume}"></label></div></div></section>`;
}
export function orbit(s) {
  if (s.chapter) return mars.finish(s);
  return `<section class="framed finale transit-end"><img class="end-art" width="512" height="288" src="${art("orbit")}" alt="${esc(frames[7].alt)}"><div class="briefbody">
  <span class="eyebrow">${copy("s8")}</span><h2>${copy("beacon", reading(s))}</h2>
  <h3>${copy("nextChapter")}</h3><p>${surfaceText("choose")}</p><div class="buttons">${btn("surface-enter", surfaceText("enter4"), "primary", 'data-chapter="4"')}${btn("home", "Main menu", "secondary")}${btn("transit-replay", copy("arrival"), "secondary", 'data-gate="ending"')}${btn("transit-restart-prompt", copy("restart"), "linkbutton")}</div>${deck(s)}</div></section>`;
}
export function guide(s) {
  if (s.chapter) return mars.guide(s);
  const order =
    s.slot === 7
      ? [6, 5, 4, 1, 0, 2, 3]
      : topic
          .map((_, i) => i)
          .slice(0, s.slot + 1)
          .reverse();
  return `<p>${copy("example")}</p>${s.slot === 7 ? "<p>" + learningText(lessons[7].explanation) + "</p>" : ""}
    ${order.map((i, j) => `<details id="guide-${i}" class="guide-entry" ${!j ? "open" : ""}><summary>${topic[i]}</summary>${lessonBody(lessons[i])}</details>`).join("")}<details class="guide-entry"><summary>${copy("flight")}</summary>${["ready", "hold", "offline", "recv", "cabin", "radio", "thermal", "rehearsal", "current"].map((k) => "<p>" + learningText(label(k)) + "</p>").join("")}</details>${glossary()}`;
}
export function logInfo(tableName, columns, rows) {
  const surface = mars.info(tableName, columns);
  if (surface) return surface;
  const [index, key, terms] = {
    relay_passes: [0, "schedule", ["ready", "hold"]],
    receiver_checks: [2, "checks", ["radio", "thermal"]],
    power_reserve: [3, "powerLabel", ["recv", "cabin", "ready", "offline"]],
    link_samples: [
      5,
      "samples",
      rows.some((r) => r[1] === "Approach")
        ? ["rehearsal", "current"]
        : ["rehearsal"],
    ],
  }[tableName];
  return {
    place: label(key),
    legend: `<p>${learningText(lessons[index].intro)}</p>${terms.map((k) => learningText(label(k))).join(" · ")}`,
    descriptions: `<dl class="terms">${columns.map((c) => `<div><dt><code>${esc(c.name)}</code></dt><dd>${copy(c.name)}</dd></div>`).join("")}</dl>`,
  };
}
function instrument(s, i) {
  const rows = s.reports[i],
    r = rows?.[0];
  let detail = "";
  if (i <= 1 && s.reports[0]) {
    detail =
      '<div class="passes">' +
      s.reports[0]
        .map(
          ([id, time, status]) =>
            `<div class="${status} ${i === 1 && rows?.some((x) => x[0] === id) ? "chosen" : ""}"><b>#${id}</b> ${time} min <code>${status}</code></div>`,
        )
        .join("") +
      "</div>";
  } else if (i >= 5 && i <= 6 && s.reports[5]) {
    detail =
      '<div class="coverage">' +
      s.reports[5]
        .map(
          ([id, n]) =>
            `<div class="${i === 6 && rows?.some((x) => x[0] === id) ? "chosen" : ""}"><b>#${id}</b><span style="--n:${n}"></span>${n}</div>`,
        )
        .join("") +
      "</div>";
  } else if (rows) {
    if (i === 2) detail = copy("checked", { count: r[0] });
    if (i === 3)
      detail =
        copy("budget", { available: r[0], required: 16 }) +
        `<meter min="0" max="${Math.max(16, r[0])}" value="${r[0]}" low="16" optimum="${r[0]}"></meter>`;
    if (i === 4) {
      const [mean, low, high] = r.map(Number);
      detail = `<div class="band" style="--min:${(low - 10) * 5}%;--width:${(high - low) * 5}%;--mean:${(mean - 10) * 5}%"></div>
        <span>${copy("range")}</span> 15–25 °C
        ${["avg", "min", "max"].map((k, j) => `<div><span>${copy(k)}</span> <b data-metric="${r[j]}"></b></div>`).join("")}`;
    }
    if (i === 7) detail = copy("window", reading(s));
  }
  return `<section class="instrument" data-slot="${i}"><h4>${copy(instruments[i])}</h4>${detail}${!rows ? "<small>" + copy("wait") + "</small>" : ""}</section>`;
}
export function deck(s, expanded = false) {
  if (s.chapter) return mars.station(s, expanded);
  const flags = [s.link, s.powered, s.receiverReady];
  const status = s.done
    ? "s8"
    : ["wait", "s1", "s2", "s3", "s4", "s5", "coverage", "s6", "lock"][
        s.reports.length
      ];
  const index = s.slot === 6 && !s.passed ? 5 : s.slot;
  return `<section id="deck" class="panel" data-stage="${s.stage}">
    <div class="route-strip" aria-label="Flight route">${["earth", "cruise", "approach", "orbit"].map((k, i) => `<div class="${i <= s.stage ? "travelled" : ""}" ${i === s.stage ? 'aria-current="step"' : ""}><i>${i === s.stage ? icon("ares", 16) : ""}</i><span>${copy(k)}</span></div>`).join("")}</div>
    <div class="schematic"><figure><img width="128" height="64" alt="ARES" src="${asset("transit/ares.webp")}">
    <svg class="wires" viewBox="0 0 360 130" preserveAspectRatio="none" aria-hidden="true"><path fill="none" stroke="#79a9c0" stroke-width="1" d="M107 14 H60 V130 M180 92 V130 M245 32 H300 V130"/></svg></figure>
    <div class="systems">${["link", "reserve", "receiver"].map((k, i) => `<div class="${flags[i] ? "online" : ""}"><b>${i === 2 && !s.beacon ? "○" : flags[i] ? "●" : "○"} <span>${copy(k)}</span></b><small>${copy(flags[i] ? (i === 2 ? (s.beacon ? "lock" : "s5") : "confirmed") : "awaiting")}</small></div>`).join("")}</div></div>
    <div class="deck-head"><strong>${copy(status)}</strong>${btn("deck", "Flight Deck", "secondary", `id="deck-control" aria-expanded="${expanded}" aria-controls="instruments"`)}</div>
    <div id="instruments" ${expanded ? "" : "hidden"}>${instrument(s, index)}
    ${
      index
        ? `<details><summary>${copy("archive")}</summary>${s.reports
            .slice(0, index)
            .map((_, i) => instrument(s, i))
            .join("")}</details>`
        : ""
    }</div>
    </section>`;
}
export function receipt(state, out) {
  const s = state.transit;
  const success = out?.accepted ?? s.passed;
  const slot = out?.slot ?? s.slot;
  const m = (s.chapter ? surfaceLessons : lessons)[slot];
  const reason = out?.reason;
  const text = s.chapter
    ? mars.response(s, out, label)
    : success
      ? label("r" + slot + ".success", reading(s))
      : out
        ? typeof reason === "number"
          ? m.wrong[reason]
          : label(reason)
        : label("wait");
  return `<div class="panel${feedbackClasses(out?.partial || reason === "inspectStock" ? null : (out?.accepted ?? (s.passed ? true : null)))}"><strong>Query results</strong><p>${esc(text)}</p>
    ${out?.preview ? table(out.preview.columns, out.preview.rows) : ""}
    ${s.passed ? (state.practice ? btn("practice-end", copy("back"), "primary") : btn("transit-next", "Continue", "primary")) : ""}</div>`;
}
export function lesson(s) {
  if (s.chapter) {
    const m = surfaceLessons[s.slot];
    const final = [7, 15].includes(s.slot);
    return `<details class="panel lesson" ${final ? "" : "open"}><summary>${icon("book", 16)} Learning · ${final ? surfaceText("review" + s.chapter) : m.topic}</summary>${lessonBody(m)}</details>`;
  }
  const m = lessons[s.slot];
  const review = s.slot === 7;
  const example =
    "SELECT team, AVG(points) FROM games\nGROUP BY team HAVING COUNT(*) >= 4\nORDER BY AVG(points) DESC, team ASC LIMIT 1;";
  return `<details class="panel lesson" ${review ? "" : "open"}>
    <summary>${icon("book", 16)} Learning · ${esc(review ? help("finalReview") : topic[s.slot])}</summary>
    ${
      review
        ? `<p>${help("finalHelp")}</p><div class="cap">EXAMPLE</div>
      <p>${help("finalExample")}</p><pre>${teachingCode(example)}</pre><p>${help("finalResult")}</p>`
        : lessonBody(m)
    }
  </details>`;
}
export function briefing(state) {
  const s = state.transit,
    m = (s.chapter ? surfaceLessons : lessons)[s.slot];
  return `<div class="panel briefing-panel">${m.say.map(([key, text]) => `<div class="speech"><img src="${art(key)}" alt=""><div><strong>${esc(state.characters[key].name)}</strong><p>${learningText(text)}</p></div></div>`).join("")}
  ${m.intro || (!s.chapter && s.slot === 7) ? `<div class="log-intro"><strong>${m.product ? "Crafting Station" : s.chapter && [0, 2, 8, 14].includes(s.slot) ? surfaceText("links") : help(m.intro ? "newTable" : "newReadings")}</strong> ${learningText(m.intro ?? help("incoming"))}</div>` : ""}
  <div class="objective">${!s.chapter && s.mission === 6 ? stepProgress(s.slot - 5, 2, s.passed) : ""}
  <span class="eyebrow">${!s.chapter && s.mission === 6 ? copy(instruments[s.slot]) : "MISSION OBJECTIVE"}</span><h3 id="instruction" tabindex="-1">${learningText(m.objective)}</h3>
  ${m.rules?.length ? `<ul class="signal-rules">${m.rules.map((rule) => `<li>${learningText(rule)}</li>`).join("")}</ul>` : ""}
  ${!s.chapter && s.slot === 6 && !s.passed ? `<p class="carry-query">${help("partTwo")}</p>` : ""}
  ${!s.chapter && s.slot === 7 ? `<ul class="signal-rules">${["minimumCount", "minimumSignal", "meanSignal"].map((key) => `<li>${help(key)}</li>`).join("")}</ul><p>${copy("rule")}</p>` : ""}</div></div>`;
}
export function inventoryButton() {
  return btn("inventory", "Inventory", "secondary", 'id="inventory-button"');
}
export { workshop };
export function workbench(state, out) {
  const s = state.transit,
    m = (s.chapter ? surfaceLessons : lessons)[s.slot];
  const list = s.chapter ? chapterLessons(s.chapter) : missions;
  return `<nav class="breadcrumb">${state.practice ? btn("practice-end", copy("dismiss"), "secondary") : btn("chapters", "Mission directory", "linkbutton")} <span>${s.chapter ? surfaceText("chapter" + s.chapter) : copy("directory")}</span> · <span>${chapters[(s.chapter ?? 3) - 1][0]}</span> ${btn("transit-tour", "Interface tour", "linkbutton")} ${s.rows ? inventoryButton() : ""}</nav>
  <section class="transit-head framed"><div><span class="eyebrow">ARES · ${num(s.mission)} / ${num(list.length)}</span><h2>${esc(m.title)}</h2></div>
  <div class="segments">${list.map((_, i) => `<i class="${i + 1 < s.mission || (i + 1 === s.mission && s.passed) ? "done" : i + 1 === s.mission ? "active" : ""}"></i>`).join("")}</div></section>
  <div class="workarea transit"><section class="left-pane">${briefing(state)}${lesson(s)}${deck(s)}</section>
  <section class="right-pane"><section class="panel editorpanel"><div class="paneltitle"><span>${icon("terminal", 17)} SQL console</span><span class="micro">POSTGRESQL</span></div>
  <div id="editor"></div><div class="editorbar">${btn("transit-run", icon("play", 13) + "Run Query", "primary", s.passed ? "disabled" : "")}${btn("clear", "Clear", "linkbutton")}${btn("tables", "Tables Overview", "linkbutton")}<span class="micro key">CTRL / ⌘ ↵</span></div></section>
  <div id="result" aria-live="polite">${receipt(state, out)}</div>${m.product ? workshop(s) : ""}${assistance()}</section></div>
  <div class="eng-recovery">${btn("transit-restore-prompt", copy("restore"), "linkbutton")}${state.practice ? "" : btn("transit-restart-prompt", s.chapter ? surfaceText("restart" + s.chapter) : copy("restart"), "linkbutton")}</div>`;
}
