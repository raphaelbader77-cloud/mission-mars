import {selector as languageSelector} from "./i18n.js";
import { art, esc, table } from "./ui-kit.js";
import roster from "../../content/roster.json";

const flightSteps = [
  [".breadcrumb", "Mission overview", "Open Mission directory here to see completed operations, your next assignment and the chapters ahead."],
  [".briefing-panel", "Mission briefing", "My transmission explains why the crew needs this report. The objective tells you what the crew needs. Explore the records to work out how to help."],
  ["#editor", "SQL editor", "Write your own query in this console. SQL is the language we use to ask the flight database questions."],
  ["[data-act=tables]", "Tables Overview", "Applications (applicants) holds everyone who applied. Crew (crew) holds the people who will fly. Your seat is already confirmed."],
  ["#run", "Run Query", "Transmit your query to PostgreSQL here, or press Ctrl+Enter (⌘+Enter on Mac)."],
  ["#result", "Query results", "Look here for returned rows, error messages and confirmation that the report meets the flight requirements."],
  [".lesson summary", "SQL learning support", "Open Learning for explanations and underlined new syntax. NOVA Assistance just below it offers three optional hints, from a small clue to detailed help."]
];

export function startTour({ save, onClose, steps=flightSteps } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "nova-tour";
  dialog.setAttribute("aria-labelledby","tour-title");
  const ring = document.createElement("div");
  ring.className = "spotlight-ring";
  document.body.append(ring, dialog);
  let index = 0, target;
  const observer = new ResizeObserver(position);
  function position() {
    if (!target || !dialog.open) return;
    const r = target.getBoundingClientRect();
    Object.assign(ring.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
    const below = innerHeight - r.bottom, above = r.top;
    const top = below >= dialog.offsetHeight + 20 ? r.bottom + 10 :
      above >= dialog.offsetHeight + 20 ? r.top - dialog.offsetHeight - 10 :
      below > above ? innerHeight-dialog.offsetHeight-8 : 8;
    dialog.style.top = Math.max(8,top)+"px";
  }
  function show() {
    const [selector,title,copy,example,locations] = steps[index];
    if (target) observer.unobserve(target);
    target = document.querySelector(selector);
    observer.observe(target);
    ring.dataset.target = selector;
    dialog.innerHTML = `<div class="tour-head"><img src="${art(steps === flightSteps ? "nova" : "chen")}" alt="">${languageSelector()}<span>${steps === flightSteps ? "NOVA" : "Alex Chen"} · ${index+1} / ${steps.length}</span></div>
    <h3 id="tour-title">${esc(title)}</h3><p>${esc(copy)}</p>
    ${locations ? '<dl class="workplace-map">'+locations.map(([place,name])=>'<div><dt>'+esc(place)+'</dt><dd><code>'+esc(name)+'</code></dd></div>').join("")+'</dl>' : ""}
    ${example ? "<pre>"+esc(example)+"</pre>" : ""}
    ${steps === flightSteps && selector === "[data-act=tables]" ? table(["id","name","role"], roster.slice(0,2).map(r=>r.slice(0,3))) : ""}
    <div class="buttons"><button class="linkbutton" value="skip">Skip Tutorial</button><button class="secondary" value="back" ${index ? "" : "disabled"}>Back</button>
    <button class="primary" value="next">${index === steps.length-1 ? "Start writing" : "Next"}</button></div>`;
    target.scrollIntoView({block:"center",behavior:"instant"});
    position();
    dialog.querySelector('[value=next]').focus({preventScroll:true});
  }
  let finishing = false;
  async function finish() {
    if (finishing) return;
    finishing = true;
    for (const button of dialog.querySelectorAll("button")) button.disabled = true;
    try {
      await save?.();
      dialog.close();
    } catch (error) {
      finishing = false;
      show();
      const notice = document.createElement("p");
      notice.setAttribute("role", "alert");
      notice.textContent = error.message;
      dialog.append(notice);
    }
  }
  dialog.oncancel = e => { e.preventDefault(); finish(); };
  dialog.onclick = e => {
    const value = e.target.closest("button")?.value;
    if (value === "skip" || (value === "next" && index === steps.length-1)) finish();
    else if (value === "back" || value === "next") {
      index += value === "back" ? -1 : 1;
      show();
    }
  };
  dialog.onclose = () => {
    observer.disconnect();
    removeEventListener("resize",position);
    removeEventListener("scroll",position,true);
    ring.remove(); dialog.remove();
    document.querySelector(".cm-content")?.focus();
    onClose?.();
  };
  dialog.showModal();
  observer.observe(dialog);
  show();
  addEventListener("resize",position);
  addEventListener("scroll",position,true);
}
