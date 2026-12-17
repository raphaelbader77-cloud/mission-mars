import { art, btn, esc, num, table } from "./ui-kit.js";
import { learningText, lessonBody, help } from "./learning.js";
import { glossary } from "./i18n.js";
import {
  chapterLessons,
  surfaceLessons as lessons,
  surfaceText as text,
  surfaceFrames,
} from "./surface-course.js";
import data from "../../content/surface-data.json";
import chapters from "../../content/chapters.json";
import strings from "../../content/locales/surface.json";

export const tour = [
  ["#deck-control", text("station"), text("chartTour")],
  ["[data-act=tables]", "Tables Overview", text("mapTour")],
  [".transit .lesson summary", help("missionHelp"), help("lessonTour")],
  ["#hint-btn", "NOVA", help("moreHelp")],
];
export function cards(state) {
  return [4, 5]
    .map((chapter) => {
      const s = state.surface;
      const [title, place, story] = chapters[chapter - 1];
      const complete =
        s && (s.chapter > chapter || (s.chapter === chapter && s.done));
      const current = s?.chapter === chapter;
      const open =
        chapter === 4
          ? state.orbit?.done
          : (s?.chapter === 4 && s.done) || current;
      return `<section class="chapterfirst"><span class="eyebrow"><span>${text("chapter" + chapter)}</span> · <span>${complete ? "COMPLETE" : open ? "UNLOCKED" : "LOCKED"}</span></span>
      <h3>${esc(title)}</h3><p>${esc(place)}</p><p>${esc(story)}</p>
      ${complete && !current ? "" : btn("surface-enter", text((current ? "resume" : "enter") + chapter), "primary", 'data-chapter="' + chapter + '" ' + (open ? "" : "disabled"))}
      ${
        !current && !complete
          ? ""
          : chapterLessons(chapter)
              .map((m, i) => {
                const unlocked = complete || i + 1 < s.mission;
                return btn(
                  "surface-practice",
                  `<span class="idx">${num(i + 1)}</span><span>${esc(m.title)}</span><small>${unlocked ? "REPLAY" : i + 1 === s.mission ? "OPEN" : "LOCKED"}</small>`,
                  "directory-row",
                  `data-chapter="${chapter}" data-mission="${i + 1}" ${unlocked ? "" : "disabled"}`,
                );
              })
              .join("")
      }</section>`;
    })
    .join("");
}
export function replayButtons(s) {
  return s
    ? `<div class="buttons">${s.seen.map((g) => btn("transit-replay", text(g), "linkbutton", 'data-gate="' + g + '"')).join("")}</div>`
    : "";
}
export function guide(s) {
  return (
    lessons
      .slice(0, s.slot + 1)
      .reverse()
      .map(
        (m, i) =>
          `<details class="guide-entry" ${i ? "" : "open"}><summary><span>${esc(m.title)}</span> · <code>${m.topic}</code></summary>${lessonBody(m)}</details>`,
      )
      .join("") + glossary()
  );
}
export function info(name, columns) {
  if (!Object.hasOwn(data.tables, name)) return null;
  const m = lessons[data.tables[name][0]];
  return {
    place: text(name),
    legend: learningText(m.intro),
    descriptions: `<dl class="terms">${columns.map(({ name: n }) => `<div><dt><code>${esc(n)}</code></dt><dd>${esc(text({ station: "stationField", energy_kwh: "energy" }[n] ?? n))}</dd></div>`).join("")}</dl>`,
  };
}
export function response(s, out, common) {
  if (out?.accepted || s.passed) return lessons[s.slot].success;
  if (!out) return common("wait");
  if (out.reason === "wrong") return lessons[s.slot].wrong;
  return strings[out.reason] ? text(out.reason) : common(out.reason);
}
const asset = (name) =>
  new URL("art/surface/" + name + ".webp", document.baseURI).href;
export function station(s, expanded) {
  const n = s.reports.length;
  const four = s.chapter === 4;
  const artName = four
    ? n < 2
      ? "valley"
      : n < 6
        ? "steps"
        : n < 8
          ? "workshop"
          : "night"
    : n < 12
      ? "night"
      : s.done
        ? "city"
        : "seed";
  const flags = four
    ? [
        ["scout", s.reports[0]?.rows.length],
        ["site", s.site?.[0]],
        ["base", s.base?.[0]],
      ]
    : [
        ["crew", s.reports[8]?.rows.length],
        ["power", s.budget && s.budget + " kWh"],
        ["trial", s.trials?.length],
      ];
  const cargo =
    four && s.reports[3]
      ? `<div class="cargo-scan">${s.reports[3].rows
          .map(
            ([name, count]) =>
              `<span class="${name === s.base?.[0] ? "selected" : ""}">${esc(name)}<meter min="0" max="2" value="${Number(count)}"></meter>${esc(count)} / 2</span>`,
          )
          .join("")}</div>`
      : "";
  const reports = s.reports
    .map(
      (r, i) =>
        `<details class="instrument" ${i === n - 1 ? "open" : ""}><summary>${esc(lessons[i].title)}</summary>${table(r.columns, r.rows)}</details>`,
    )
    .reverse()
    .join("");
  return `<section id="deck" class="panel surface-station">
  <img class="mars-strip" width="512" height="288" src="${asset(artName)}" alt="">
  <div class="systems">${flags.map(([label, v]) => `<div class="${v ? "online" : ""}"><b>${text(label)}</b><small><code>${esc(v ?? "—")}</code></small></div>`).join("")}</div>
  ${cargo}<div class="deck-head"><strong><span>${text("phase")}</span> · ${n - (four ? 0 : 8)} / 8</strong>${btn("deck", text("station"), "secondary", `id="deck-control" aria-expanded="${expanded}" aria-controls="instruments"`)}</div>
  <div id="instruments" ${expanded ? "" : "hidden"}>${reports || `<p>${text("choose")}</p>`}</div></section>`;
}
export function finish(s) {
  const end = s.chapter === 5;
  const facts = [
    ["site", s.site[0]],
    ["base", s.base[0]],
    ...(end
      ? [
          ["power", s.budget + " kWh"],
          ["water", s.harvest[0]],
          ["foodMetric", s.harvest[1]],
          ["waterMetric", s.harvest[2] + " L"],
        ]
      : []),
  ];
  return `<section class="framed finale transit-end surface-end"><img class="end-art" width="512" height="288" src="${asset(end ? "city" : "night")}" alt="${esc(surfaceFrames[end ? "home" : "sheltered"].at(-1).alt)}">
   <div class="briefbody"><span class="eyebrow">${text("chapter" + s.chapter)}</span><h2>${text(end ? "complete" : "safe")}</h2>
   <div class="mars-facts">${facts.map(([k, v]) => `<span><small>${text(k)}</small><b><code>${esc(v)}</code></b></span>`).join("")}</div>
   ${end ? `<div class="mars-crew">${s.crew.map((p) => `<img src="${art(p.key + "-sprite")}" alt="${esc(p.name)}" title="${esc(p.name)}">`).join("")}</div><p>${text("outro")}</p>` : `<h3>${chapters[4][0]}</h3><p>${chapters[4][2]}</p>`}
   <div class="buttons">${end ? btn("chapters", "Replay missions", "primary") : btn("surface-enter", text("enter5"), "primary", 'data-chapter="5"')}
   ${btn("home", "Main menu", "secondary")}${btn("transit-replay", text(end ? "home" : "sheltered"), "linkbutton", 'data-gate="' + (end ? "home" : "sheltered") + '"')}
   ${btn("transit-restart-prompt", text("restart" + s.chapter), "linkbutton")}</div></div></section>`;
}
