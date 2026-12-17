import course from "../../content/surface.json" with { type: "json" };
import strings from "../../content/locales/surface.json" with { type: "json" };

export const surfaceText = (key) => strings[key][0];
export const surfaceLessons = course.lessons.map((m, i) => {
  const get = (suffix) => surfaceText(m.id + "." + suffix);
  return {
    ...m,
    chapter: i < 8 ? 4 : 5,
    title: surfaceText(m.id),
    say: [[m.speaker, get("say")]],
    rules: strings[m.id + ".rules1"] ? [get("rules1"), get("rules2")] : [],
    intro: strings[m.id + ".intro"]?.[0],
    objective: get("goal"),
    explanation: get("explain"),
    result: get("result"),
    hints: [1, 2, 3].map(get),
    success: get("ok"),
    wrong: get("wrong"),
  };
});
export const surfaceFrames = Object.fromEntries(
  Object.entries(course.frames).map(([gate, rows]) => [
    gate,
    rows.map(([name, ...speakers], i) => ({
      art: name === "earth" ? "film-hq.png" : "surface/" + name + ".webp",
      alt: surfaceText(name + ".alt"),
      say: speakers.map((speaker, j) => [
        speaker,
        surfaceText(
          (gate === "home" && i === 1
            ? "reply"
            : gate === "storm"
              ? "storm"
              : name) +
            "." +
            (j + 1),
        ),
      ]),
    })),
  ]),
);
export const chapterLessons = (chapter) =>
  surfaceLessons.filter((m) => m.chapter === chapter);
