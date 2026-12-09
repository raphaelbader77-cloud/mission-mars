import {glossary} from "./i18n.js";
import data from "../../content/engineering.json";
import { art, btn, esc, icon, num, table } from "./ui-kit.js";
import {
  assistance,
  feedbackClasses,
  learningText,
  lessonBody,
} from "./learning.js";
import { sprite, recipeIndex } from "./inventory-view.js";

export const artwork = (name) =>
  new URL("art/engineering/" + name + ".webp", document.baseURI).href;
export const tours = {
  inventory: [
    [
      "#inventory-button",
      "Stock on hand",
      "Open Inventory for the material, category and available units on each stock card. Close it to return to your query.",
    ],
    [
      "#eng-console",
      "Engineering console",
      "Write a SELECT to send Alex the requested rows. The table browser lists the columns and records.",
    ],
  ],
  changes: [
    [
      "#eng-console",
      "Write a work order",
      "INSERT, UPDATE and DELETE change the flight database. Run the work order here.",
    ],
    [
      "#eng-result",
      "Change receipt",
      "New rows, removed rows and previous → updated values appear here. A rejected work order leaves your records intact.",
    ],
  ],
  manufacturing: [
    [
      "#station",
      "Crafting Station",
      "Stage ingredients by inserting rows into crafting. You can correct the tray with UPDATE or DELETE. A matching recipe runs immediately.",
    ],
    [
      "#book-button",
      "Crafting Recipes",
      "Open Crafting Recipes in Inventory to compare the build sheets with real stock. The book also tells you which parts must be made first.",
    ],
    [
      "#inventory-button",
      "Manufactured stock",
      "Finished parts appear alongside raw materials and can feed the next recipe.",
    ],
  ],
  assembly: [
    [
      "#assembly",
      "Spacecraft Assembly",
      "Each socket on the hull follows a spacecraft row. A dark socket needs hardware. Its colour lights up after installation.",
    ],
    [
      "#eng-console",
      "Install hardware",
      "Use UPDATE on spacecraft to install a system. Engineering checks for a physical unit and removes it from stock.",
    ],
  ],
};
export const tourAt = (m) =>
  ({ 1: "inventory", 6: "changes", 9: "manufacturing", 10: "assembly" })[m];
const openTours = (m) =>
  Object.keys(tours).filter((_, i) => m >= [1, 6, 9, 10][i]);
export function tourMenu(s) {
  return openTours(s.mission)
    .map((k) =>
      btn("eng-tour", esc(tours[k][0][1]), "secondary", `data-tour="${k}"`),
    )
    .join(" ");
}
export function engineeringFilm(s) {
  const [pic, alt, text] = data.scenes[s.scene][s.frame];
  return `<section class="film framed eng-film" aria-label="Engineering transmission"><div class="film-image"><img width="512" height="288" src="${artwork(pic)}" alt="${esc(alt)}"></div><div class="film-copy"><p id="frame-title" tabindex="-1">${esc(text)}</p><div class="film-controls"><div class="buttons">${s.frame ? btn("eng-back", "Back", "secondary") : ""}${btn("eng-forward", "Continue", "primary")}${btn("eng-skip", "Skip", "linkbutton")}</div></div></div></section>`;
}
export function engineeringEnd() {
  return `<section class="framed finale"><img class="end-art" src="${artwork("sunrise")}" alt="The completed ship reaches the launchpad"><div class="briefbody"><span class="eyebrow">CHAPTER 2 COMPLETE</span><h2>BUILDING THE FUTURE</h2><dl class="launch-manifest">${Object.entries(
    {
      Crew: "Ready",
      Spacecraft: "Ready",
      "Power systems": "Online",
      "Life support": "Online",
      Navigation: "Online",
      Launch: "Pending",
    },
  )
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join(
      "",
    )}</dl><h3>Next Chapter – Liftoff</h3>${btn("home", "Main menu", "primary")}</div></section>`;
}
const heading = (name, side = "") =>
  `<div class="paneltitle"><strong>${name}</strong><small>${side}</small></div>`;
function station(s) {
  const tray = s.rows.crafting;
  const stock = Object.fromEntries(
    s.rows.inventory.map((r) => [r.material, r.quantity]),
  );
  const counts = Object.create(null);
  for (const row of tray)
    counts[row.material] = (counts[row.material] ?? 0) + row.quantity;
  const candidates = Array.from(recipeIndex(s.rows.recipes))
    .filter(
      ([, parts]) =>
        Object.keys(counts).length &&
        Object.entries(counts).every(
          ([k, n]) => parts.has(k) && n <= parts.get(k),
        ),
    )
    .map(([product]) => product);
  return `<section class="panel" id="station">${heading("Crafting Station", "SQL input tray")}<div class="station-body"><div class="tray">${tray.length ? tray.map((r) => `<span>${sprite(r.material)} ${esc(r.material)} × ${r.quantity} <small>${stock[r.material]} in stock</small></span>`).join("") : "Tray empty"}</div><small>${tray.length ? esc(candidates.length ? "Recipe match · " + candidates.join(" / ") : "No matching recipe") : "Stage materials with INSERT INTO crafting."}</small>${btn("eng-book", "Open crafting recipes", "secondary", 'id="book-button"')}</div></section>`;
}
function assembly(s) {
  const systems = data.systems.map((k) =>
    s.rows.spacecraft.find((r) => r.system === k),
  );
  return `<section class="panel" id="assembly">${heading("Spacecraft Assembly", systems.filter((r) => r.installed).length + " / 3 installed")}<div class="hull"><img alt="ARES spacecraft in the engineering bay" src="${artwork(systems[0].installed ? "power" : "hangar")}">${systems.map((r, i) => `<i class="socket socket-${i} ${r.installed ? "online" : ""}" title="${esc(r.system)}"></i>`).join("")}</div><div class="socket-list">${systems.map((r) => `<div>${sprite(r.system)}<strong>${esc(r.system)}</strong><small>${r.verified ? "Verified" : r.installed ? "Installed" : "Missing"}</small></div>`).join("")}</div></section>`;
}
export function engineeringGuide(s) {
  return data.missions
    .slice(0, s.mission)
    .filter((m) => m.focus.length)
    .map(
      (m) =>
        `<details class="guide-entry"><summary>${esc(m.lesson)}</summary>${lessonBody(m)}</details>`,
    )
    .join("") + glossary();
}
function fabricationReceipt(product, rows) {
  const ingredients = rows
    .filter((r) => r.product === product)
    .map((r) => r.material);
  return `<div class="manufactured"><div class="fabrication-line" aria-hidden="true"><div class="feed-parts">${ingredients.map(sprite).join("")}</div><span class="fabrication-head"></span><div class="finished-part">${sprite(product)}</div></div><strong>${esc(product)} · manufactured</strong></div>`;
}
export function engineeringFeedback(s, out) {
  const changes = (out?.changes ?? [])
    .map((c) => {
      const desc =
        c.kind === "updated"
          ? c.column + " " + c.before + " → " + c.after
          : c.kind === "added"
            ? "+" + (c.after.quantity ?? 1) + " added"
            : "removed · " + (c.before.quantity ?? 1) + " units";
      return `<li class="delta ${c.kind}"><strong>${esc(c.key)}</strong><span>${esc(desc)}</span></li>`;
    })
    .join("");
  return `<section id="eng-result" class="panel eng-result${feedbackClasses(out?.accepted)}" aria-live="polite">${heading(s.passed ? "Work order complete" : "Transmission receipt")}${out ? `<p class="${out.error ? "short" : ""}">${esc(out.message)}</p>${out.help ? "<p>"+esc(out.help)+"</p>" : ""}${out.product ? fabricationReceipt(out.product, s.rows.recipes) : ""}${changes ? "<ul>" + changes + "</ul>" : ""}${out.preview ? table(out.preview.columns, out.preview.rows) : ""}` : "<p>" + (s.passed ? "Report saved. Engineering is ready for the next operation." : "Awaiting SQL transmission.") + "</p>"}${s.passed ? btn("eng-next", s.mission === 12 ? "Transfer to launch control" : "Next mission", "primary") : ""}</section>`;
}
export function engineeringScreen(s, out) {
  const m = s.mission === 12 && !s.inspection ? data.legacyInspection : data.missions[s.mission - 1];
  const scene =
    s.mission <= 5
      ? "warehouse"
      : s.mission === 6
        ? "truck"
        : s.mission <= 9
          ? "salvage"
          : s.mission === 10
            ? "hangar"
            : "power";
  return `<nav class="breadcrumb">${btn("chapters", "Mission directory", "linkbutton")} <span>/</span> CHAPTER 02 · BUILDING THE FUTURE ${btn("eng-tours", "Interface tour", "linkbutton")} ${btn("inventory", "Inventory", "secondary", 'id="inventory-button"')}</nav>
  <section class="eng-head framed"><img src="${artwork(scene)}" alt=""><div><span class="eyebrow">ARES ENGINEERING &nbsp; / &nbsp; WORK ORDER ${num(s.mission)} OF 12</span><h2>${esc(m.title)}</h2><div class="segments">${data.missions.map((_, i) => `<i class="${i + 1 < s.mission || (i + 1 === s.mission && s.passed) ? "done" : i + 1 === s.mission ? "active" : ""}"></i>`).join("")}</div></div></section>
  <div class="workarea engineering"><section class="left-pane"><div class="panel briefing-panel"><div class="speech"><img src="${art("chen")}" alt=""><div><strong>Alex Chen</strong> <small>Chief engineer</small><p>${learningText(m.dialogue)}</p></div></div><div class="objective"><span class="eyebrow">${m.labels ? "Final Challenge" : "MISSION OBJECTIVE"}${m.objectives.length > 1 ? " · " + (s.inspection && s.step<3 ? (s.inspections?.length ?? 0)+1 : s.step+1) + " / " + m.objectives.length : ""}</span><h3>${learningText(m.objectives[s.step])}</h3>${m.labels ? `<details class="challenge-list"><summary>Inspection checklist</summary><ol>${m.labels.map((label,i)=>`<li aria-current="${i===s.step}">${(i<3 ? s.inspections?.includes(i) : i<s.step) || s.passed ? "✓ " : ""}<span>${esc(label)}</span>${s.step<3 && i<3 ? " · "+learningText(m.objectives[i]) : ""}</li>`).join("")}</ol></details>` : ""}</div></div>
  <details class="panel lesson" ${m.focus.length ? "open" : ""}><summary>${icon("book", 16)} Learning · ${esc(m.lesson)}</summary>${lessonBody(m)}</details>
  ${assistance()}</section><section class="right-pane">
  <section class="panel editorpanel" id="eng-console">${heading("SQL console", "POSTGRESQL")}<div id="editor"></div><div class="editorbar">${btn("eng-run", icon("play", 13) + "Run Query", "primary", s.passed ? "disabled" : "")}${btn("clear", "Clear", "linkbutton")}${btn("tables", "Tables Overview", "linkbutton")}<span class="micro key">CTRL / ⌘ ↵</span></div></section>
  ${engineeringFeedback(s, out)}${s.mission >= 9 ? station(s) : ""}${s.mission >= 10 ? assembly(s) : ""}</section></div><div class="eng-recovery">${btn("eng-reset-prompt", "Restore mission checkpoint", "linkbutton")}${btn("eng-restart-prompt", "Restart Chapter 2", "linkbutton")}</div>`;
}
