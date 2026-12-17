import data from "../../content/surface-data.json" with { type: "json" };
import { inspectSQL } from "./engineering-sql.js";

async function readStock(tx) {
  return {
    inventory: (await tx.query("SELECT * FROM inventory ORDER BY id")).rows,
    recipes: (await tx.query("SELECT * FROM recipes ORDER BY product,material"))
      .rows,
    crafting: (
      await tx.query("SELECT * FROM crafting ORDER BY material,quantity")
    ).rows,
  };
}

// The rover's supplies are separate from the archived shipyard.
export async function openWorkshop(tx, report) {
  await tx.exec(`CREATE TABLE inventory(id SERIAL PRIMARY KEY,material TEXT UNIQUE NOT NULL,
     quantity INTEGER NOT NULL CHECK(quantity>=0),category TEXT NOT NULL);
   CREATE TABLE recipes(product TEXT,material TEXT,quantity INTEGER,PRIMARY KEY(product,material));
   CREATE TABLE crafting(material TEXT NOT NULL REFERENCES inventory(material),
     quantity INTEGER NOT NULL CHECK(quantity>0));`);
  for (const [material, amount] of report.rows)
    await tx.query(
      "INSERT INTO inventory(material,quantity,category) VALUES($1,$2,'Raw material')",
      [material, amount],
    );
  for (const [item, recipe] of Object.entries(data.recipes))
    for (const [name, count] of Object.entries(recipe))
      await tx.query("INSERT INTO recipes VALUES($1,$2,$3)", [
        item,
        name,
        count,
      ]);
  return readStock(tx);
}

export async function manufacture(tx, lesson, sql, match) {
  await tx.exec("SAVEPOINT tray_change");
  try {
    const commands = inspectSQL(sql, 11);
    for (const cmd of commands) {
      if (
        cmd.type === "select" &&
        ["crafting", "recipes", "inventory"].includes(cmd.name)
      ) {
        const { fields, rows } = await tx.query(cmd.sql, [], {
          rowMode: "array",
        });
        await tx.exec("RELEASE SAVEPOINT tray_change");
        return {
          accepted: false,
          reason: "inspectStock",
          preview: { columns: fields.map((f) => f.name), rows },
        };
      }
      if (cmd.name !== "crafting") throw new Error();
      await tx.query(cmd.sql);
    }
    const rows = await readStock(tx);
    const needs = data.recipes[lesson.product];
    const used = new Map();
    for (const { material, quantity } of rows.crafting) {
      const total = (used.get(material) ?? 0) + quantity;
      if (
        !Object.hasOwn(needs, material) ||
        total > needs[material] * lesson.amount
      )
        throw new Error();
      used.set(material, total);
    }
    const [product, amount] = match(rows);
    if (product !== lesson.product || amount !== lesson.amount) {
      await tx.exec("RELEASE SAVEPOINT tray_change");
      return {
        accepted: false,
        partial: true,
        reason: rows.crafting.length ? "staged" : "cleared",
        rows,
      };
    }
    for (const [material, n] of used)
      await tx.query(
        "UPDATE inventory SET quantity=quantity-$1 WHERE material=$2",
        [n, material],
      );
    await tx.query(
      "INSERT INTO inventory(material,quantity,category) VALUES($1,$2,'Manufactured component')",
      [product, amount],
    );
    await tx.exec("DELETE FROM crafting; RELEASE SAVEPOINT tray_change");
    return {
      accepted: true,
      rows: await readStock(tx),
      preview: { columns: ["product", "quantity"], rows: [[product, amount]] },
    };
  } catch {
    await tx.exec(
      "ROLLBACK TO SAVEPOINT tray_change; RELEASE SAVEPOINT tray_change",
    );
    return { accepted: false, reason: "craftError" };
  }
}

// Collapse edits to one replayable command. Every part name comes from a verified recipe.
export function trayInsert(rows) {
  return (
    "INSERT INTO crafting VALUES " +
    rows
      .map(
        ({ material, quantity }) =>
          "('" + material.replaceAll("'", "''") + "'," + quantity + ")",
      )
      .join(",")
  );
}
