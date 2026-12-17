import {chapterLessons} from "./surface-course.js";
import {missions as transit} from "./transit-course.js";
import "../playtest.css";
import { btn, esc, num } from "./ui-kit.js";
import { chapters, missions } from "./screens.js";
import yard from "../../content/engineering.json";

export const modeButton = btn("chapters", "DEV MODE", "tiny dev-mode", 'aria-label="DEV MODE · Mission picker"');

export function picker(state) {
  const current = state.transit ? state.transit.chapter ?? 3 : state.engineering ? 2 : 1;
  const playable = [missions, yard.missions, transit, chapterLessons(4), chapterLessons(5)];
  const tabs = playable.map((_, index) => btn("dev-chapter",
    num(index + 1) + " · " + esc(chapters[index][0]), "secondary",
    `data-chapter="${index + 1}" aria-pressed="${current === index + 1}" aria-controls="dev-list-${index + 1}"`));
  const lists = playable.map((list, index) => {
    const chapter = index + 1;
    return `<section id="dev-list-${chapter}" class="chapterfirst" data-list="${chapter}" aria-label="${esc(chapters[index][0])}" ${current === chapter ? "" : "hidden"}>
      ${btn("dev-intro", "Replay chapter " + chapter + " introduction", "linkbutton", `data-chapter="${chapter}"`)}
      ${list.map((m, i) => btn("dev-jump",
        `<span class="idx">${num(i + 1)}</span><span>${esc(m.title)}</span>`,
        "directory-row", `data-chapter="${chapter}" data-mission="${i + 1}"`)).join("")}</section>`;
  });
  return `<p>Choose a mission to open its starting checkpoint in your playtest save.</p>
    <nav class="buttons dev-chapters" aria-label="Chapters">${tabs.join("")}</nav>${lists.join("")}
    <div class="buttons">${state.started ? btn("dev-restart", "Restart current mission", "secondary") : ""}
    ${btn("dev-reset", "Reset playtest save", "secondary")}
    ${btn("dev-exit", "Exit Developer Mode", "linkbutton")}</div>`;
}

export function selectChapter(button) {
  const dialog = button.closest("dialog");
  for (const tab of dialog.querySelectorAll('[data-act="dev-chapter"]'))
    tab.setAttribute("aria-pressed", tab === button);
  for (const list of dialog.querySelectorAll("[data-list]"))
    list.hidden = list.dataset.list !== button.dataset.chapter;
}
