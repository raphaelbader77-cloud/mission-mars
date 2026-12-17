import {chapterCard,replayControls,logInfo} from "./transit-view.js";
import {itemGrid} from "./inventory-view.js";
import {selector,translated,glossary} from "./i18n.js";
import { milestones } from "./cinematic.js";
import { help, lessonBody, learningText } from "./learning.js";
import { $, esc, icon, btn, num, table } from "./ui-kit.js";
import { guide, missions, chapters } from "./screens.js";
const dialog = () => $("dialog");
export function modal(title, body) {
  const d = dialog();
  d.setAttribute("aria-labelledby","dialog-title");
  d.innerHTML = `<div class="modalhead"><h2 id="dialog-title">${esc(title)}</h2>${selector()}${btn("close", icon("close", 16), "tiny", 'aria-label="Close dialog"')}</div><div class="modalbody">${body}<p class="modal-notice" id="modal-notice" role="status"></p></div>`;
  if (!d.open) d.showModal();
}
export const closeModal = () => {
  if (dialog().open) dialog().close();
};
export function guidePanel(s) {
  modal(
    "SQL Guide",
    '<label class="search-label">Search the field reference<input id="search" type="search" placeholder="Search commands or topics…"></label><div id="entries"></div>'+glossary(),
  );
  const search = $("search");
  function matches() {
    const q = search.value.trim().toLowerCase();
    const found = guide.filter((g) =>
      [g.name, g.explanation, translated(g.name), translated(g.explanation), g.syntax].join(" ").toLowerCase().includes(q),
    );
    $("entries").innerHTML =
      found
        .map(
          (g) =>
            `<details class="guide-entry" ${found.length === 1 ? "open" : ""}><summary><span>${esc(g.name)}</span><small>${s.started && s.completed >= g.id-1 ? "LEARNED" : "FIELD NOTE"}</small></summary>${lessonBody(g)}<p><b>Common mistake.</b> ${learningText(g.mistake)}</p><a href="${g.url}" target="_blank" rel="noopener">W3Schools reference ↗</a></details>`,
        )
        .join("") || "<p>No entries match this search.</p>";
  }
  matches();
  search.oninput = matches;
  search.onchange = matches;
}
export function directory(s) {
  modal(
    "Chapter Selection",
    `<div class="chapterfirst"><span class="eyebrow">CHAPTER 01 &nbsp; · &nbsp; ${s.completed}/${missions.length} COMPLETE</span><h3>The Chosen Few</h3><p>Earth · ARES Space Center</p>
 ${missions.map((m) => btn("mission-select", `<span class="idx">${num(m.id)}</span><span>${esc(m.title)}</span><small>${m.id <= s.completed ? "REPLAY" : m.id === s.completed + 1 ? "OPEN" : "LOCKED"}</small>`, "directory-row", `data-id="${m.id}" ${m.id > s.completed + 1 ? "disabled" : ""}`)).join("")}
 ${s.completed === missions.length ? btn("summary", "View flight crew", "primary") : ""}</div><div class="chapterfirst"><span class="eyebrow">CHAPTER 02 · ${s.engineering?.done?"COMPLETE":s.completed===missions.length?"UNLOCKED":"LOCKED"}</span><h3>Building the Future</h3><p>${s.engineering?"Engineering work order "+s.engineering.mission+" of 12.":"Build and install the systems that will take the crew to Mars."}</p>${btn("eng-start",s.engineering?"Continue Chapter 2":"Enter Chapter 2","primary",s.completed===missions.length && !s.pending_film?"":"disabled")}</div>${chapterCard(s)}<div class="cap">PLANNED CHAPTERS</div>${chapters
   .slice(3)
   .map(
     ([title, place, story], i) =>
       `<details class="guide-entry"><summary><span>${num(i + 4)} &nbsp; <span>${esc(title)}</span></span><small>${icon("lock", 11)} LOCKED</small></summary><p>${esc(place)}. ${esc(story)}</p><small>Coming in a future expansion.</small></details>`,
   )
   .join("")}`,
  );
}
export function settings(s) {
  modal(
    "Settings",
    `<div class="setting"><div><strong>Sound effects</strong><small>Terminal tones and mission signals</small></div>${btn("sound", s.sound ? "On" : "Off", "switch", 'aria-pressed="' + s.sound + '"')}</div>
 <div class="setting"><div><strong>Motion effects</strong><small>System reduced-motion preference takes priority.</small></div>${btn("motion", s.motion ? "On" : "Off", "switch", 'aria-pressed="' + s.motion + '"')}</div>
 <div class="setting"><label>Cinematic music volume <input class="score-volume" aria-label="Music volume" type="range" min="0" max="100" value="${s.volume}"></label></div>
 <div class="buttons">${btn("replay-intro","Replay introduction","secondary")}${btn("replay-tour","Replay tutorial","secondary")}</div>
 ${Object.entries(milestones).filter(([id]) => Number(id) <= s.completed && Number(id) !== s.pending_film).map(([id, scene]) => btn("replay-film", "Replay · " + esc(scene.title), "linkbutton", 'data-id="' + id + '"')).join("")}
 ${replayControls(s.transit)}<div class="cap">LOCAL SAVE</div><p>Clearing browser data can erase your flight record. Keep an export to move your crew to another device.</p>
 ${s.hasBackup ? '<p>Earlier save updated. Completed missions are kept. The new crew rules apply to the final selection.</p>'+btn("export-backup","Download original save","secondary") : ""}
 <div class="buttons">${btn("export", "Export Save", "secondary", s.started ? "" : "disabled")}${btn("import", "Import Save", "secondary")}<input hidden type="file" id="file" accept=".json,application/json"></div><hr>${btn("reset", "Reset Progress", "danger", s.started ? "" : "disabled")}`,
  );
}
export function tablesOverview(tables, archive = []) {
  function entry(t, archived = false) {
    const labels=t.columns.map(c=>c.name);
    const rows=t.rows.map(row=>Array.isArray(row) ? row : labels.map(name=>row[name]));
    const places={applicants:"Applications",crew:"Crew",inventory:"Material storage",warehouse:"Equipment warehouse",crafting:"Crafting Station",recipes:"Recipe Book",spacecraft:"Spacecraft"};
    const log=places[t.table]?null:logInfo(t.table,t.columns,rows);
    const legend = t.table === "warehouse" ? '<p class="quality-legend">0–29 · Unusable / 30–84 · Needs repair / 85–95 · Check again / 96–100 · Ready to use</p>' :
      t.table === "applicants" ? '<p>Experience is in years. Medical results: cleared = fit to fly, pending = waiting, rejected = unfit to fly.</p>' : "";
    return `<details class="guide-entry ${archived ? "archive-entry" : "table-entry"}"><summary><span><span>${esc(log?.place??places[t.table])}</span> · <code>${esc(t.table)}</code></span><small>${rows.length} rows</small></summary>
      ${log?.legend??legend}${table(labels,rows)}${["inventory","warehouse"].includes(t.table) ? itemGrid(t.rows) : ""}<details class="field-reference"><summary>Column information</summary>${log?.descriptions??""}
      ${table(["Column","Type","Key"],t.columns.map(c=>[c.name,c.type,c.foreign?"References "+c.foreign:c.primary?"Primary key":"—"])).replace("<table>",'<table class="schema-labels">')}</details></details>`;
  }
  const history = archive.length ? `<details class="guide-entry table-archive">
    <summary>${help("archive")}</summary><p>${help("archiveNote")}</p>
    ${archive.map(t => entry(t, true)).join("")}</details>` : "";
  modal("Tables Overview", tables.map(t => entry(t)).join("") + history);
}
export function credits() {
  modal(
    "Credits",
    `<span class="eyebrow">PROJECT ARES / FLIGHT SYSTEMS</span><h3>Mission Mars</h3><p>A Swiss Gymnasium computer science project for two students. Original story, training missions and pixel artwork created for Project ARES with AI assistance.</p><div class="cap">FLIGHT COMPUTER</div><p>Python in Pyodide · PostgreSQL in PGlite · CodeMirror 6 · Vite.</p><div class="cap">ART & AUDIO</div><p>Original pixel landscapes, crew sprites and portraits. The eight story illustrations were created for this chapter. The cinematic score and terminal sounds are synthesized on your device. Press Start 2P, Barlow and IBM Plex Mono are bundled under the SIL Open Font License.</p><div class="cap">FIELD REFERENCE</div><p>Lessons include optional further reading from W3Schools. SQL Island inspired the learn-by-playing format.</p>`,
  );
}
