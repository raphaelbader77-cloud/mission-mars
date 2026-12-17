import {engineeringLesson} from "./engineering-session.js";
import {glossary} from "./i18n.js";
import data from "../../content/engineering.json";
import { art, btn, esc, icon, num, table } from "./ui-kit.js";
import {
  stepProgress,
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
    ["[data-act=tables]", "Your workplace", "Material storage (inventory) holds materials for building. The equipment warehouse (warehouse) holds recovered parts that still need checking."],
    ["#inventory-button", "Building the ship", "Crafting Station (crafting) holds the ingredients you enter. Recipe Book (recipes) shows what each part needs. Spacecraft (spacecraft) shows which systems are installed and checked.", null, [["Material storage","inventory"],["Equipment warehouse","warehouse"],["Crafting Station","crafting"],["Recipe Book","recipes"],["Spacecraft","spacecraft"]]],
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
    ["#book-button", "Read the recipe", "Each recipe shows a product and the amount of every ingredient it needs."],
    ["#inventory-button", "Check material storage", "Compare the recipe with the materials you have. Only material storage supplies the Crafting Station."],
    ["#eng-console", "Enter the ingredients", "Use INSERT INTO crafting. This example shows how to make a metal frame. It does not use any of your materials.", "INSERT INTO crafting (material, quantity)\nVALUES ('Iron', 3), ('Aluminium', 2);"],
    ["#station", "Automatic manufacturing", "When the recipe matches, the station takes the materials, adds the new part to storage and clears the tray. The item pictures and receipt show what changed. You do not need to update your material storage yourself. The Crafting Station does this automatically."],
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
  return `<section class="film framed eng-film ${s.scene === "alarm" ? "pressure-alarm" : ""}" aria-label="Engineering transmission"><div class="film-image"><img width="512" height="288" src="${artwork(pic)}" alt="${esc(alt)}"></div><div class="film-copy"><p id="frame-title" tabindex="-1">${esc(text)}</p><div class="film-controls"><div class="buttons">${s.frame ? btn("eng-back", "Back", "secondary") : ""}${btn("eng-forward", "Continue", "primary")}${btn("eng-skip", "Skip", "linkbutton")}</div></div></div></section>`;
}
export function engineeringEnd() {
  return `<section class="framed finale"><img class="end-art" src="${artwork("sunrise")}" alt="The completed ship reaches the launchpad"><div class="briefbody"><span class="eyebrow">CHAPTER 2 COMPLETE</span><h2>BUILDING THE FUTURE</h2><dl class="launch-manifest">${Object.entries(
    {
      Crew: "Ready",
      Spacecraft: "Ready",
      "Power systems": "Online",
      "Life support": "Online",
      Navigation: "Online",
      Launch: "Cleared",
    },
  )
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join(
      "",
    )}</dl><h3>Next Chapter – Liftoff</h3>${btn("transit-start","Enter Chapter 3","primary")} ${btn("home", "Main menu", "secondary")}</div></section>`;
}
const heading = (name, side = "") =>
  `<div class="paneltitle"><strong>${name}</strong><small>${side}</small></div>`;
export function station(s) {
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
          ([k, n]) => parts.has(k) && n > 0,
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
  return `<section id="eng-result" class="panel eng-result${feedbackClasses(out?.accepted)}" aria-live="polite">${heading(s.passed ? "Work order complete" : "Transmission receipt")}${s.passed && engineeringLesson(s).reward ? "<p>"+learningText(engineeringLesson(s).reward)+"</p>" : ""}${out ? `<p class="${out.error ? "short" : ""}">${esc(out.message)}</p>${out.help ? "<p>"+esc(out.help)+"</p>" : ""}${out.product ? fabricationReceipt(out.product, s.rows.recipes) : ""}${changes ? "<ul>" + changes + "</ul>" : ""}${out.preview ? table(out.preview.columns, out.preview.rows) : ""}` : "<p>" + (s.passed ? "Report saved. Engineering is ready for the next operation." : "Awaiting SQL transmission.") + "</p>"}${s.passed ? btn("eng-next", s.mission === 12 ? "Transfer to launch control" : "Next mission", "primary") : ""}</section>`;
}
export function engineeringScreen(s, out) {
  const m = engineeringLesson(s);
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
  <div class="workarea engineering"><section class="left-pane"><div class="panel briefing-panel"><div class="speech"><img src="${art("chen")}" alt=""><div><strong>Alex Chen</strong> <small>Chief engineer</small><p>${learningText(m.phaseDialogue?.[s.step] ?? (s.step && m.followup ? m.followup : m.dialogue))}</p></div></div><div class="objective">${m.objectives.length > 1 ? stepProgress(s.inspection && s.step < 3 ? s.inspections?.length ?? 0 : s.step, m.objectives.length, s.passed) : '<span class="eyebrow">MISSION OBJECTIVE</span>'}<h3 tabindex="-1">${learningText(m.objectives[s.step])}</h3>${s.mission===6 || (s.airlock && s.step===1) ? '<div class="delivery-slip"><strong>Delivery</strong><code>'+ (s.mission===6 ? "'Nickel' × 15 · 'Metal'" : "'Seal Kit' × 2 · 'Supply'") + '</code></div>' : ""}${s.airlock ? '<p class="repair-state">'+(s.repaired ? "New seal fitted · Pressure stable" : "Air leak · Launch on hold")+'</p>' : ""}${m.labels ? `<details class="challenge-list"><summary>${s.airlock ? "Repair progress" : "Inspection checklist"}</summary><ol>${m.labels.map((label,i)=>`<li aria-current="${i===s.step}">${(s.inspection && i<3 ? s.inspections?.includes(i) : i<s.step) || s.passed ? "✓ " : ""}<span>${esc(label)}</span>${s.inspection && s.step<3 && i<3 ? " · "+learningText(m.objectives[i]) : ""}</li>`).join("")}</ol></details>` : ""}</div></div>
  <details class="panel lesson" ${m.focus.length ? "open" : ""}><summary>${icon("book", 16)} Learning · ${esc(m.lesson)}</summary>${lessonBody(m)}</details>
  ${assistance()}</section><section class="right-pane">
  <section class="panel editorpanel" id="eng-console">${heading("SQL console", "POSTGRESQL")}<div id="editor"></div><div class="editorbar">${btn("eng-run", icon("play", 13) + "Run Query", "primary", s.passed ? "disabled" : "")}${btn("clear", "Clear", "linkbutton")}${btn("tables", "Tables Overview", "linkbutton")}<span class="micro key">CTRL / ⌘ ↵</span></div></section>
  ${engineeringFeedback(s, out)}${s.mission >= 9 ? station(s) : ""}${assembly(s)}</section></div><div class="eng-recovery">${btn("eng-reset-prompt", "Restore mission checkpoint", "linkbutton")}${btn("eng-restart-prompt", "Restart Chapter 2", "linkbutton")}</div>`;
}
