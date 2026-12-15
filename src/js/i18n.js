import crew from "../../content/missions.json";
import guide from "../../content/guide.json";
import film from "../../content/cinematics.json";
import chapters from "../../content/chapters.json";
import yard from "../../content/engineering.json";
import pluralForms from "../../content/locales/plurals/forms.json";
import {esc} from "./ui-kit.js";

const dictionaries = import.meta.glob("../../content/locales/*.json", {eager:true, import:"default"});
const translations = import.meta.glob("../../content/locales/de/*.json", {eager:true, import:"default"});
const messages = new Map(), bySource = new Map(), patterns = [];
const normalize = s => s.trim().replace(/\s+/g, " ");
const preference = "mission-mars.language";
const supported = ["en","de"];
let explicit;
try { explicit = localStorage.getItem(preference); } catch {}
let locale = supported.includes(explicit) ? explicit :
  (navigator.language.toLowerCase().split("-")[0] === "de" ? "de" : "en");
export const language = () => locale;
export const hasPreference = () => supported.includes(explicit);

function register(key, en, de) {
  messages.set(key, {en,de});
  const source = normalize(en);
  bySource.set(source,key);
  if (!source.includes("{")) return;
  const names = [];
  const escaped = source.split(/(\{\w+\})/).map(part => {
    if (!part.startsWith("{")) return part.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    const name = part.slice(1,-1);
    names.push(name);
    return ["n","total","number","count","short"].includes(name) ? "(\\d+)" : "(.+?)";
  });
  patterns.push({key,names,pattern:new RegExp("^"+escaped.join("")+"$","s")});
}
for (const [path, entries] of Object.entries(dictionaries)) {
  const feature = path.split("/").pop().split(".")[0];
  for (const [id,[en,de]] of Object.entries(entries)) register(feature+"."+id,en,de);
}
const sources = {crew,guide,cinematics:film,chapters,engineering:yard.missions,
  "engineering-scenes":yard.scenes,legacy:yard.legacyInspection,archived:yard.archivedInspection};
function indexContent(key, en, de) {
  if (de == null) return;
  if (typeof de === "string") { register(key,en,de); return; }
  for (const id of Object.keys(de)) indexContent(key+"."+id,en[id],de[id]);
}
for (const [path,entries] of Object.entries(translations)) {
  const feature = path.split("/").pop().split(".")[0];
  indexContent(feature,sources[feature],entries);
}

// Prefer specific sentence templates to generic composed labels.
patterns.sort((a,b) => {
  const specificity = ({key}) => messages.get(key).en.replace(/\{\w+\}/g,"").length;
  return specificity(b)-specificity(a);
});

export function t(key, values={}) {
  const entry = messages.get(key);
  if (!entry && import.meta.env.DEV) console.warn("Missing translation key",key);
  const variants = pluralForms[key];
  const category = variants && values.n != null ? new Intl.PluralRules(locale).select(Number(values.n)) : null;
  const form = variants?.[category]?.[supported.indexOf(locale)];
  return (form ?? entry?.[locale] ?? entry?.en ?? key).replace(/\{(\w+)\}/g,(token,name)=>values[name]??token);
}
export function glossary() {
  const terms = Array.from(messages).filter(([key])=>key.startsWith("terminology."));
  return '<details class="guide-entry"><summary>SQL vocabulary</summary><p>Use the English spelling inside SQL.</p><dl class="terms">'+terms.map(([key,{en}])=>
    '<div><dt><code>'+esc(en)+'</code></dt><dd data-term="'+esc(key)+'">'+esc(t(key))+'</dd></div>').join("")+'</dl></details>';
}
export const copyKey = text => bySource.get(normalize(text));
export function translated(text,depth=0) {
  if (!text.trim() || (locale === "en" && !/\b1\b/.test(text))) return text;
  const source = normalize(text);
  const key = bySource.get(source);
  let result = key && t(key);
  if (!key && depth < 4) {
    for (const {key,names,pattern} of patterns) {
      if (locale === "en" && !pluralForms[key]) continue;
      const match = pattern.exec(source);
      if (!match) continue;
      const values = Object.fromEntries(names.map((name,i)=>[name,translated(match[i+1],depth+1)]));
      result = t(key,values);
      break;
    }
  }
  return result == null ? text : text.match(/^\s*/)[0]+result+text.match(/\s*$/)[0];
}
export function selector() {
  return '<select class="language-select" aria-label="English / Deutsch">'+
    [["en","English"],["de","Deutsch"]].map(([id,name])=>'<option value="'+id+'" '+(locale===id?'selected':'')+'>'+name+'</option>').join("")+'</select>';
}
export function richText(source) {
  return source.split(/(`[^`\n]+`|(?<![\w’'])'[^'\n]+'(?!\w))/g)
    .map((s,i)=>i%2 ? "<code>"+esc(s.startsWith("`")?s.slice(1,-1):s)+"</code>" : esc(s)).join("");
}
export function richCopy(source) {
  const key = copyKey(source);
  return key ? '<span data-copy="'+esc(key)+'">'+richText(t(key))+'</span>' : richText(source);
}

// Bind legacy templates at the presentation boundary. Preserve the original text
// for language changes, including open native dialogs and the current tour frame.
const originals = new WeakMap();
const attributes = ["aria-label","title","alt","placeholder"];
function bind(node, attr) {
  const value = attr ? node.getAttribute(attr) : node.data;
  if (!value?.trim()) return;
  let bindings = originals.get(node);
  if (!bindings) originals.set(node, bindings=new Map());
  const prev = bindings.get(attr);
  const source = prev?.rendered === value ? prev.source : value;
  const rendered = translated(source);
  bindings.set(attr,{source,rendered});
  if (rendered !== value) {
    if (attr) node.setAttribute(attr,rendered);
    else node.data = rendered;
  }
}
const excluded = "script,style,svg,pre,code,select.language-select,[data-term],[data-metric],table:not(.schema-labels),.cm-line,[data-copy]";
function visit(node) {
  if(node.dataset?.metric){
    const text=new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(node.dataset.metric)+" °C";
    if(node.textContent!==text)node.textContent=text;
    return;
  }
  if (node.nodeType===3) {
    if (!node.parentElement?.closest(excluded)) bind(node,null);
    return;
  }
  if (node.nodeType!==1) return;
  if (node.hasAttribute("data-term")) {
    const value=t(node.dataset.term);
    if (node.textContent!==value) node.textContent=value;
    return;
  }
  if (node.hasAttribute("data-copy")) {
    if (node.dataset.locale!==locale) {
      node.innerHTML=richText(t(node.dataset.copy)); node.dataset.locale=locale;
    }
    return;
  }
  if (node.matches("select.language-select")) {node.value=locale; return;}
  if (node.closest(excluded)) return;
  for (const attr of attributes) if (node.hasAttribute(attr)) bind(node,attr);
  for (const child of node.childNodes) visit(child);
}
export function setLanguage(id) {
  if (!supported.includes(id)) return;
  explicit=locale=id;
  try {localStorage.setItem(preference,id);} catch {}
  document.documentElement.lang=id;
  visit(document.body);
  document.dispatchEvent(new Event("mars-language"));
}
export function startLocalization() {
  document.documentElement.lang=locale;
  visit(document.body);
  new MutationObserver(records=>{
    for (const r of records) {
      if (r.type==="attributes") bind(r.target,r.attributeName);
      else if (r.type==="characterData") visit(r.target);
      else for (const n of r.addedNodes) visit(n);
    }
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
  document.addEventListener("change",event=>{
    if (event.target.matches(".language-select")) setLanguage(event.target.value);
  });
}
