import { engineeringLesson } from "./engineering-session.js";

const verify = "UPDATE spacecraft SET verified = TRUE WHERE installed = TRUE;";
const discard = "DELETE FROM warehouse WHERE quality < 30;";
const kits = (quantity) =>
  "INSERT INTO inventory (material, quantity, category)\n" +
  "VALUES ('Seal Kit', " + quantity + ", 'Supply');";

// Plan on a copy of the actual inventory. Each INSERT triggers manufacturing,
// so a partly assembled ship needs only its missing components and systems.
function buildOrders(s, targets) {
  const { recipes, inventory, crafting } = s.rows;
  const stock = new Map(inventory.map(r => [r.material, r.quantity]));
  const orders = [];
  if (crafting.length) orders.push("DELETE FROM crafting;");
  const available = name => stock.get(name) ?? 0;
  function make(product) {
    const parts = recipes.filter(r => r.product === product);
    if (!parts.length) return false;
    for (const { material, quantity } of parts) {
      while (available(material) < quantity) {
        if (!make(material)) return false;
      }
      stock.set(material, available(material) - quantity);
    }
    const values = parts.map(r => "('" + r.material + "', " + r.quantity + ")");
    orders.push("INSERT INTO crafting (material, quantity)\nVALUES " + values.join(", ") + ";");
    stock.set(product, available(product) + 1);
    return true;
  }
  for (const name of targets) {
    if (s.mission === 9 || s.mission === 12 || !available(name)) {
      if (!make(name)) return null;
    }
    if (s.mission === 10 || s.mission === 11) {
      orders.push("UPDATE spacecraft SET installed = TRUE\nWHERE system = '" + name + "';");
    }
  }
  return orders;
}

export function engineeringSolution(s) {
  const { mission, step } = s;
  const query = engineeringLesson(s).queries[step];
  if (query) return [query + ";"];
  if (mission === 6) return ["INSERT INTO inventory (material, quantity, category)\nVALUES ('Nickel', 15, 'Metal');"];
  if (mission === 7) return ["UPDATE inventory SET quantity = quantity + 10\nWHERE material = 'Copper';"];
  if (mission === 8) return [discard];
  if (mission === 9) return buildOrders(s, ["Battery"]);
  if (mission === 10 || mission === 11) {
    const targets = s.rows.spacecraft
      .filter(r => !r.installed && (mission === 11 || r.system === "Power Module"))
      .map(r => r.system);
    const orders = buildOrders(s, targets);
    if (orders && mission === 11 && !s.modern) {
      for (const table of ["inventory", "recipes"]) {
        if (!s.inspected.includes(table)) orders.unshift("SELECT * FROM " + table + ";");
      }
    }
    return orders;
  }
  if (s.airlock && step === 1) return [kits(2)];
  if ((s.airlock && step === 2) || (s.inspection && step === 6))
    return buildOrders(s, ["Hatch Seal"]);
  if (!s.airlock && step === 3) return [kits(4)];
  if (s.inspection && step === 4) return ["UPDATE inventory SET quantity = 5 WHERE material = 'Seal Kit';"];
  if (s.inspection && step === 5) return [discard];
  return [verify];
}
