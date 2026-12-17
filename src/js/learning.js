import messages from "../../content/locales/mission-help.json" with { type: "json" };
import {richCopy} from "./i18n.js";
import { btn, esc } from "./ui-kit.js";

const keywords = new Set(
  "SELECT FROM DISTINCT WHERE AND OR NOT IN BETWEEN LIKE INSERT INTO VALUES UPDATE SET DELETE TRUE FALSE ORDER BY ASC DESC LIMIT COUNT SUM AVG MIN MAX GROUP HAVING JOIN INNER LEFT ON AS IS NULL".split(
    " ",
  ),
);
export function teachingCode(source, focus = []) {
  const tokens =
    source.match(/'(?:''|[^'])*'|[a-z_][a-z_0-9]*|>=|<=|<>|!=|./gis) || [];
  return tokens
    .map((token) => {
      const word = token.toUpperCase();
      if (focus.includes(word)) return "<mark>" + esc(token) + "</mark>";
      if (keywords.has(word))
        return '<span class="sql-keyword">' + esc(token) + "</span>";
      if (!token.startsWith("'")) return esc(token);
      const value = [...token]
        .map((c) =>
          focus.includes(c) ? "<mark>" + esc(c) + "</mark>" : esc(c),
        )
        .join("");
      return '<span class="sql-string">' + value + "</span>";
    })
    .join("");
}

// Authors can mark an identifier or fragment with backticks. A quoted value in
// prose keeps its single quotes. Apostrophes inside contractions are ordinary text.
export function learningText(copy) {
  return richCopy(copy);
}
export function lessonBody(lesson) {
  return `<p>${learningText(lesson.explanation)}</p><div class="cap">GENERAL SYNTAX</div><pre>${teachingCode(lesson.syntax, lesson.focus)}</pre>
  <div class="cap">EXAMPLE</div>${lesson.caption ? "<p>"+learningText(lesson.caption)+"</p>" : ""}<pre>${teachingCode(lesson.example, lesson.focus)}</pre><p class="example-result">${learningText(lesson.result)}</p>`;
}
// The presentation layer keeps the original English strings for live locale changes.
export const help = key => messages[key][0];

export function stepProgress(done, total, passed) {
  if (total < 2) return "";
  const current = help("step").replace("{n}", done + 1).replace("{total}", total);
  const previous = help("completed").replace("{n}", done);
  return `<div class="step-progress" role="status" aria-atomic="true">
    ${passed ? `<strong>✓ <span>${help("stepsDone")}</span></strong>` :
      `${done ? `<strong>✓ <span>${previous}</span></strong><span>${help("current")}</span>` : ""}
       <b class="eyebrow">${current}</b>`}
  </div>`;
}

export function assistance() {
  return (
    '<section class="panel hintbox"><strong class="eyebrow">NOVA ASSISTANCE</strong><div id="hint-log" aria-live="polite"></div>' +
    btn("hint", "Reveal hint 1 of 3", "secondary", 'id="hint-btn"') +
    '<div id="worked-example"></div></section>'
  );
}
export function showHints(lines, count, solution, focus) {
  const labels = ["Small clue", "Technical direction", "Detailed assistance"];
  document.getElementById("hint-log").innerHTML = lines
    .slice(0, count)
    .map(
      (line, i) =>
        `<div><small>${i + 1} · ${labels[i]}</small><p>${learningText(line)}</p></div>`,
    )
    .join("");
  const button = document.getElementById("hint-btn");
  button.textContent =
    count === 3 ? "All hints revealed" : "Reveal hint " + (count + 1) + " of 3";
  button.disabled = count === 3;
  const target = document.getElementById("worked-example");
  const open = target.querySelector("details")?.open;
  target.replaceChildren();
  if (count !== 3 || solution === undefined) return;
  const queries = Array.isArray(solution) ? solution : solution ? [solution] : [];
  if (!queries.length) {
    target.innerHTML = `<p>${help("stockReset")}</p>`;
    return;
  }
  target.innerHTML = `<details ${open ? "open" : ""}><summary>Show worked solution</summary>
    ${queries.length > 1 ? `<p>${help("oneAtATime")}</p>` : ""}
    ${queries[0] === "DELETE FROM crafting;" ? `<p>${help("clearTray")}</p>` : ""}
    ${queries.map(sql => `<pre>${teachingCode(sql, focus)}</pre>`).join("")}</details>`;
}
export function feedbackClasses(correct) {
  return correct == null ? "" : " feedback " + (correct ? "pass" : "retry");
}
