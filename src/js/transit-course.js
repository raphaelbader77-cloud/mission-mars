import course from "../../content/transit.json" with { type: "json" };
export const gates = {
  opening: [0, 1, 2],
  departure: [3],
  crossing: [4],
  approach: [5],
  ending: [6, 7],
};
export const { lessons, frames } = course;
export const missions = lessons.filter((_, i) => i !== 6);
