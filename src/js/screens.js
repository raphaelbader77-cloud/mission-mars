import {selector} from "./i18n.js";
import { assistance, feedbackClasses, learningText, lessonBody } from "./learning.js";
import { art, esc, icon, btn, num, table } from "./ui-kit.js";
import guide from "../../content/guide.json";
import missions from "../../content/missions.json";
import chapters from "../../content/chapters.json";
export { guide, missions, chapters };

export function header(s, inGame = false, modeButton = "") {
  return `<header class="top"><button class="brand" data-act="home" aria-label="ARES main menu"><i>${icon("ares", 26)}</i><b>ARES</b><span class="brandtext">FLIGHT SYSTEMS</span></button>
 <div class="system"><span class="status-led"></span> SYSTEM ONLINE</div><div class="head-tools">${selector()}${modeButton}
 ${inGame ? btn("guide", icon("book", 15) + "<span>SQL guide</span>", "tiny") : ""}
 ${btn("sound", icon(s.sound ? "sound" : "mute", 15) + "<span>SFX " + (s.sound ? "ON" : "OFF") + "</span>", "tiny", 'aria-label="Toggle sound"')}
 ${btn("settings", icon("gear", 16), "tiny gear", 'aria-label="Settings" title="Settings"')}</div></header>`;
}
const entry = (action, symbol, title, sub) =>
  btn(
    action,
    `<span class="tileicon">${icon(symbol, 24)}</span><span><strong>${title}</strong><small>${sub}</small></span><b class="chev">›</b>`,
    "tile",
  );
export function menu(s) {
  return `<section class="hero framed" aria-label="Mission Mars main menu">
 <img class="orbital" src="${art("orbit")}" alt="An ARES spacecraft flies above the cratered orange surface of Mars.">
 <div class="hero-top"><span class="tag"><i></i> PROJECT ARES</span><span class="micro orbit-label">ORBITAL VIEW &nbsp; / &nbsp; 01</span></div>
 <div class="hero-main"><h1><span>MISSION</span><em>MARS</em></h1>
 <p class="subtitle"><span></span> THE LAST HOPE</p>
 <p class="premise">Earth, 2187. Our future is on Mars.<br>Take the systems console. Assemble the expedition.</p>
 <div class="hero-actions">${btn("new", icon("play", 15) + "New Game", "primary")}${btn("continue", icon("disk", 16) + "Continue", "secondary", s.started ? "" : 'disabled title="Start a new game to create a save"')}</div></div>
 <div class="orbit-foot"><span class="micro">ARES–01 &nbsp; / &nbsp; FLIGHT PATH</span><span class="route"><i></i>EARTH<span class="line"></span><i></i>MARS</span></div>
 </section><nav class="tiles" aria-label="Flight terminal tools">${entry("chapters", "globe", "Chapter Selection", "Mission directory")}${entry("guide", "book", "SQL Guide", "Field reference")}${entry("credits", "crew", "Credits", "Project personnel")}</nav>`;
}
export const foot = () =>
  '<footer><span><b class="status-led"></b> ARES TERMINAL <i>/</i> V1.0</span><span>EARTH CONTROL <i>//</i> 2187</span></footer>';
function speech(key, name, role, text) {
  return `<div class="speech"><img src="${art(key)}" alt=""><div><strong>${esc(name)}</strong> <small>${esc(role)}</small><p>${learningText(text)}</p></div></div>`;
}
export function missionScreen(s, m, report) {
  const g = guide[m.guide - 1],
    p = s.characters[m.speaker];
  return `<div class="breadcrumb">${btn("chapters", "Mission directory", "linkbutton")} <span>/</span> CHAPTER 01 · THE CHOSEN FEW ${btn("tour","Interface tour","linkbutton")}</div>
 <section class="mission-head framed"><div class="scene" style="background-image:url('${art(m.scene)}')"></div><div class="mission-heading"><span class="eyebrow">ACT ${["I · THE CANDIDATES","II · FINDING THE RIGHT PEOPLE","III · THE FINAL SELECTION"][Math.floor((m.id-1)/3)]} &nbsp; / &nbsp; OPERATION ${num(m.id)} OF ${num(s.total)}</span><h2>${esc(m.title)}</h2><div class="segments" aria-label="${s.completed} missions completed">${missions.map((x) => '<i class="' + (x.id <= s.completed ? "done" : x.id === m.id ? "active" : "") + '"></i>').join("")}</div></div></section>
 <div class="workarea"><section class="left-pane"><div class="panel briefing-panel">${speech(m.speaker,p.name,p.role,m.dialogue)}<div class="objective">${report ? `<span class="eyebrow">Final Challenge · ${m.reports.filter((_,i)=>s.final_reports & (1<<i)).length} / 3</span><nav class="challenge-list">${m.reports.map((r,i)=>btn("crew-report", (s.final_reports & (1<<i) ? "✓ " : "")+esc(r.label),"linkbutton",`data-report="${r.id}" aria-current="${r.id===report.id}" ${i===2 || (s.final_reports & (1<<i)) ? "disabled" : ""}`)).join("")}</nav>` : '<span class="eyebrow">MISSION OBJECTIVE</span>'}<h3>${learningText(report?.task ?? m.task)}</h3>${report ? btn("restart-reports","Restart reports","linkbutton") : ""}</div></div>
 <details class="panel lesson" ${g.focus.length ? "open" : ""}><summary>${icon("book", 16)} Learning · ${esc(g.name)}</summary><div class="focus-label">${g.focus.length ? "NEW SYNTAX · "+esc(g.focus.join("  ")) : "REVIEW · Combine your filters"}</div>${lessonBody(g)}
 <a target="_blank" rel="noopener" href="${g.url}">Read on W3Schools ↗</a></details>
 ${assistance()}</section>
 <section class="right-pane"><section class="panel editorpanel"><div class="paneltitle"><span>${icon("terminal", 17)} SQL console</span><span class="micro">POSTGRESQL</span></div><div id="editor"></div><div class="editorbar">${btn("run", icon("play", 13) + "Run Query", "primary", 'id="run"')}${btn("reset-query", "Reset Query", "linkbutton")}${btn("clear", "Clear", "linkbutton")}${btn("tables","Tables Overview","linkbutton")}<span class="micro key">CTRL / ⌘ ↵</span></div></section>
 <div id="result" aria-live="polite"></div>
 </section></div>`;
}
export function feedback(result, m) {
  const good = ["partial","pass"].includes(result.status);
  const title = result.status === "partial" ? "Report filed" : good
    ? "Assignment complete"
    : result.status === "review"
      ? "Query ran · review the result"
      : result.status === "restricted"
        ? "Read-only roster"
        : result.status === "database"
          ? "PostgreSQL feedback"
          : result.status === "empty"
            ? "Console ready"
            : "Check your SQL";
  return `<section class="panel${feedbackClasses(good)}"><span class="eyebrow">${esc(title.toUpperCase())}</span><p>${esc(result.message)}</p>${result.help ? "<p>" + esc(result.help) + "</p>" : ""}
 ${
   result.preview
     ? '<div class="cap">QUERY RESULT · ' +
       result.preview.rows.length +
       " ROWS</div>" +
       table(
         result.preview.columns.map((x) => x[0]),
         result.preview.rows,
       )
     : ""
 }
 ${result.status === "pass" ? btn("next", m.id === missions.length ? "View flight crew" : "Next mission", "primary") : ""}</section>`;
}
export function completed(s) {
  return `<section class="framed finale"><div class="crewscene" style="background-image:url('${art("film-hangar")}')"><span class="tag">FLIGHT MANIFEST / APPROVED</span><div class="sprites">${s.crew.map((p) => '<img src="' + art(p.key + "-sprite") + '" alt="' + esc(p.name) + '">').join("")}</div></div><div class="briefbody"><span class="eyebrow">CHAPTER 01 COMPLETE</span><h2>The Chosen Few</h2><p>Crew selection: Complete · Database operations: ${s.completed}/${s.total} · Spacecraft construction: Pending</p>
 <div class="crewgrid">${s.crew.map((p) => '<div><img src="' + art(p.key) + '" alt=""><strong>' + esc(p.name) + "</strong><small>" + esc(p.role) + "</small></div>").join("")}</div>
 <label>Flight pilot <select id="pilot"><option value="brown" ${s.pilot === "brown" ? "selected" : ""}>Oliver Brown · 15 years</option><option value="wilson" ${s.pilot === "wilson" ? "selected" : ""}>James Wilson · 6 years</option></select></label>
 <h3>SQL flight record</h3><p>SELECT · FROM · DISTINCT · WHERE · comparison operators · AND · OR · NOT</p><div class="nextchapter"><span class="eyebrow">CHAPTER 02 · ENGINEERING OPEN</span><h3>Building the Future</h3><p>Source materials and assemble the spacecraft at the engineering facility.</p>${btn("eng-start",s.engineering?"Continue Chapter 2":"Enter Chapter 2","primary")}</div>
 <div class="buttons">${btn("chapters", "Replay missions", "primary")}${btn("home", "Main menu", "secondary")}</div></div></section>`;
}
