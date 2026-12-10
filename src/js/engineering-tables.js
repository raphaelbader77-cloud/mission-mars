import data from "../../content/engineering.json" with { type: "json" };
import { columns } from "./engineering-schema.js";

const definitions = {
  inventory:
    "id integer PRIMARY KEY, material text UNIQUE NOT NULL, quantity integer NOT NULL CHECK(quantity BETWEEN 0 AND 999), category text NOT NULL",
  warehouse:
    "id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, item text UNIQUE NOT NULL, quantity integer NOT NULL, quality integer NOT NULL CHECK(quality BETWEEN 0 AND 100), code text NOT NULL",
  crafting:
    "material text NOT NULL REFERENCES inventory(material), quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 999)",
  recipes:
    "product text NOT NULL, material text NOT NULL, quantity integer NOT NULL, PRIMARY KEY(product,material)",
  spacecraft:
    "system text PRIMARY KEY, installed boolean NOT NULL DEFAULT false, verified boolean NOT NULL DEFAULT false",
};
const ordering = {
  inventory: "id",
  warehouse: "id",
  crafting: "material, quantity",
  recipes: "product, material",
  spacecraft: "system",
};
export async function seedTables(tx, modern = true) {
  for (const schema of ["engineering", "engineering_probe"]) {
    await tx.exec("CREATE SCHEMA IF NOT EXISTS " + schema);
    await tx.exec("SET LOCAL search_path TO " + schema + ", pg_catalog");
    for (const [name, ddl] of Object.entries(definitions))
      await tx.exec(
        "CREATE TABLE IF NOT EXISTS " + schema + "." + name + " (" + ddl + ")",
      );
    // Identity sequences advance even on rollback. Allocate inventory ids inside
    // the single-writer transaction so replay produces exactly the same records.
    await tx.exec(`CREATE OR REPLACE FUNCTION assign_inventory_id() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN SELECT COALESCE(MAX(id),0)+1 INTO NEW.id FROM inventory; RETURN NEW; END $$;
      CREATE OR REPLACE TRIGGER inventory_id BEFORE INSERT ON inventory FOR EACH ROW EXECUTE FUNCTION assign_inventory_id()`);
    await tx.exec(
      "TRUNCATE inventory, warehouse, crafting, recipes, spacecraft RESTART IDENTITY",
    );
    for (const row of data.inventory)
      await tx.query(
        "INSERT INTO inventory(material,quantity,category) VALUES($1,$2,$3)",
        row,
      );
    for (const row of (modern ? data.warehouse : data.warehouse.slice(0,10)))
      await tx.query(
        "INSERT INTO warehouse(item,quantity,quality,code) VALUES($1,$2,$3,$4)",
        row,
      );
    for (const system of data.systems)
      await tx.query("INSERT INTO spacecraft(system) VALUES($1)", [system]);
    if (schema === "engineering_probe") {
      await tx.exec(`INSERT INTO inventory(material,quantity,category) VALUES('Cobalt',9,'Metal'),('Quartz',10,'Other');
        INSERT INTO warehouse(item,quantity,quality,code) VALUES ('Solar Sensor Array',2,95,'NSY'),('Old Solar Cell',1,84,'NS'),('Sensor Array',3,70,'NS33'),('Field Optics',3,69,'NSS'),('Spare Relay',4,85,'XX1');
        UPDATE spacecraft SET installed=true WHERE system='Power Module'`);
      if (modern) await tx.exec("INSERT INTO warehouse(item,quantity,quality,code) VALUES ('Seal Ring',1,81,'SR2'),('Spare Seal Strip',2,93,'SS1')");
    }
  }
  await localTables(tx);
}
// Version-one event logs must first replay against their original ten items.
export async function expandWarehouse(tx, disposed) {
  for (const schema of ["engineering","engineering_probe"])
    for (const row of data.warehouse.slice(10)) {
      if (disposed && row[2] < 30) continue;
      await tx.query("INSERT INTO "+schema+".warehouse(item,quantity,quality,code) VALUES($1,$2,$3,$4) ON CONFLICT(item) DO NOTHING",row);
    }
}
export const localTables = (tx) =>
  tx.exec(
    "SET LOCAL search_path TO engineering, pg_catalog; SET LOCAL statement_timeout='2000ms'",
  );
export async function unlockRecipes(tx, mission) {
  for (const [product, level, ingredients] of data.recipes.filter(
    (r) => r[1] === mission,
  )) {
    for (const [material, quantity] of Object.entries(ingredients))
      await tx.query(
        "INSERT INTO engineering.recipes VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [product, material, quantity],
      );
  }
}
export async function snapshot(tx) {
  const rows = {};
  for (const name of Object.keys(columns))
    rows[name] = (
      await tx.query(
        "SELECT * FROM engineering." + name + " ORDER BY " + ordering[name],
      )
    ).rows;
  return rows;
}
export async function adjustStock(tx, material, delta, category) {
  if (delta < 0) {
    const r = await tx.query(
      "UPDATE engineering.inventory SET quantity=quantity+$2 WHERE material=$1 AND quantity>=-($2::integer) RETURNING material",
      [material, delta],
    );
    if (!r.rows.length)
      throw new Error("Insufficient " + material + " in inventory.");
  } else
    await tx.query(
      `INSERT INTO engineering.inventory(material,quantity,category) VALUES($1,$2,$3)
    ON CONFLICT(material) DO UPDATE SET quantity=inventory.quantity+excluded.quantity`,
      [material, delta, category],
    );
}
export async function readReport(tx, stmt, reference) {
  async function run(sql) {
    const r = await tx.query(sql, [], { rowMode: "array" });
    return { columns: r.fields.map((f) => f.name), rows: r.rows };
  }
  const actual = await run(stmt.sql);
  const report = { preview: actual, match: false };
  if (!reference) return report;
  const signatures = (r) =>
    JSON.stringify(r.rows.map((row) => JSON.stringify(row)).sort());
  const same = async (a) => {
    const b = await run(reference);
    return (
      JSON.stringify(stmt.projected) === JSON.stringify(b.columns) &&
      signatures(a) === signatures(b)
    );
  };
  if (!(await same(actual))) return report;
  await tx.exec("SET LOCAL search_path TO engineering_probe, pg_catalog");
  report.match = await same(await run(stmt.sql));
  await localTables(tx);
  return report;
}
