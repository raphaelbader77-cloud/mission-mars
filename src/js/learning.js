import { esc } from "./ui-kit.js";

// Keep quoted values intact: matching text inside a string is not a SQL command.
export function teachingCode(source, focus = []) {
  const tokens = source.match(/'(?:''|[^'])*'|[a-z_][a-z_0-9]*|>=|<=|<>|!=|./gis) || [];
  return tokens.map(token => focus.includes(token.toUpperCase())
    ? '<mark>' + esc(token) + '</mark>'
    : token.startsWith("'") && (focus.includes("%") || focus.includes("_"))
      ? [...token].map(c=>focus.includes(c) ? '<mark>'+esc(c)+'</mark>' : esc(c)).join("") : esc(token)).join('');
}
