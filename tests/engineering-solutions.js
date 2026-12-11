import yard from "../content/engineering.json" with {type:"json"};
const recipe = (product) => {
  const parts = Object.entries(yard.recipes.find(([name]) => name === product)[2]);
  return "INSERT INTO crafting VALUES " + parts.reverse().map(([m, n]) => "('" + m + "'," + n + ")").join(",");
};
const install = (name) => "UPDATE spacecraft SET installed=true WHERE system='" + name + "'";
export function solution(m) {
  if (m <= 5) return yard.missions[m - 1].queries;
  switch (m) {
    case 6: return ["INSERT INTO inventory(category,quantity,material) VALUES('Metal',15,'Nickel')"];
    case 7: return ["UPDATE inventory SET quantity=10+quantity WHERE material='Copper'"];
    case 8: return ["DELETE FROM warehouse WHERE 30>quality"];
    case 9: return [recipe("Battery")];
    case 10: return [recipe("Metal Frame"), recipe("Circuit Board"), recipe("Power Module"), install("Power Module")];
    case 11: return [
      "SELECT * FROM recipes", "SELECT * FROM inventory",
      "INSERT INTO crafting VALUES ('Silicon',6),('Copper',3)",
      ...["Battery", "Navigation System"].map(recipe), install("Navigation System"),
      ...["Metal Frame", "Life Support"].map(recipe), install("Life Support"),
    ];
    case 12: return [
      yard.missions[11].queries[0],
      "INSERT INTO inventory(material,quantity,category) VALUES('Seal Kit',2,'Supply')",
      "INSERT INTO crafting VALUES('Seal Kit',2),('Nickel',1)",
      "UPDATE spacecraft SET verified=TRUE WHERE installed",
    ];
  }
}
