import { btn, esc } from "./ui-kit.js";

const keywords = new Set(
  "SELECT FROM DISTINCT WHERE AND OR NOT IN BETWEEN LIKE INSERT INTO VALUES UPDATE SET DELETE TRUE FALSE".split(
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
  return copy
    .split(/(`[^`\n]+`|(?<![\w’'])'[^'\n]+'(?!\w))/g)
    .map((part, i) => {
      if (i % 2 === 0) return esc(part);
      return (
        "<code>" +
        esc(part.startsWith("`") ? part.slice(1, -1) : part) +
        "</code>"
      );
    })
    .join("");
}
export function lessonBody(lesson) {
  return `<p>${learningText(lesson.explanation)}</p><div class="cap">GENERAL SYNTAX</div><pre>${teachingCode(lesson.syntax, lesson.focus)}</pre>
  <div class="cap">EXAMPLE</div><pre>${teachingCode(lesson.example, lesson.focus)}</pre><p class="example-result">${learningText(lesson.result)}</p>`;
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
  document.getElementById("worked-example").innerHTML =
    count === 3 && solution
      ? `<details><summary>Show worked solution</summary><pre>${teachingCode(solution, focus)}</pre></details>`
      : "";
}
export function feedbackClasses(correct) {
  return correct == null ? "" : " feedback " + (correct ? "pass" : "retry");
}
