import { art, esc, table } from "./ui-kit.js";
import roster from "../../content/roster.json";

const steps = [
  [".objective", "Current mission", "This is the transmission you need to produce. Check which columns and which people the director asks for."],
  [".lesson", "SQL learning area", "The underlined orange tokens are the new syntax. The example shows how to use them."],
  [".explorer-short", "Database Explorer", "Inspect table opens the live roster. Check field names, data types and candidate records here."],
  ["#editor", "SQL editor", "Write your own query in this console. You can edit and retry as often as you like."],
  ["#run", "Run Query", "Send your query to PostgreSQL here, or press Ctrl+Enter (⌘+Enter on Mac)."],
  ["#result", "Query results", "Read your returned rows here. NOVA explains errors and tells you when the transmission meets its objective."],
  [".hintbox", "Hints", "Ask for a concept first, then a syntax hint. The third hint reveals a complete solution."],
  [".explorer-short", "Inside the flight database", "A database stores related information. This table is called astronauts. Each row is one person; each column holds one attribute. SQL lets you ask this table a question."]
];

export function startTour(sequence = steps) {
  const dialog = document.createElement("dialog");
  dialog.className = "nova-tour";
  dialog.setAttribute("aria-label","NOVA interface tour");
  document.body.append(dialog);
  const ring = document.createElement("div");
  ring.className = "spotlight-ring";
  document.body.append(ring);
  let index = 0, target;
  function position() {
    const r = target.getBoundingClientRect();
    Object.assign(ring.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    dialog.style.top = (r.top + r.height/2 < innerHeight/2 ? innerHeight-dialog.offsetHeight-12 : 12)+'px';
  }
  function show() {
    const [selector,title,copy] = sequence[index];
    target = document.querySelector(selector);
    if(target.tagName === "DETAILS") target.open = true;
    const last = index === sequence.length-1;
    dialog.innerHTML = '<div class="tour-head"><img src="'+art('nova')+'" alt=""><span>NOVA · '+(index+1)+' / '+sequence.length+'</span></div><h3>'+esc(title)+'</h3><p>'+esc(copy)+'</p>'+
      (last ? table(["id","name","role"],roster.slice(0,2).map(r=>r.slice(0,3))) : '')+
      '<div class="buttons"><button class="linkbutton" value="skip">Skip tour</button><button class="secondary" value="back" '+(!index?'disabled':'')+'>Back</button><button class="primary" value="next">'+(last?'Start writing':'Next')+'</button></div>';
    target.scrollIntoView({block:'center',behavior:'instant'});
    position();
    dialog.querySelector('[value=next]').focus({preventScroll:true});
  }
  dialog.onclick = e => {
    const value=e.target.closest('button')?.value;
    if(value==='skip'||(value==='next' && index===sequence.length-1)) dialog.close();
    else if(value==='back'||value==='next'){ index += value==='back'?-1:1; show(); }
  };
  dialog.onclose=()=>{
    removeEventListener('resize',position);removeEventListener('scroll',position,true);
    ring.remove();dialog.remove();
    document.querySelector('.cm-content')?.focus();
  };
  dialog.showModal();show();
  addEventListener('resize',position);addEventListener('scroll',position,true);
}
