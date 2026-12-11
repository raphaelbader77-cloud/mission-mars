import { parse, toSql } from "pgsql-ast-parser";

import { columns } from "./engineering-schema.js";
const operators = new Set([
  "=",
  "!=",
  "<>",
  "<",
  ">",
  "<=",
  ">=",
  "+",
  "-",
  "AND",
  "OR",
  "NOT",
  "IN",
  "NOT IN",
  "LIKE",
  "ILIKE",
  "NOT LIKE",
  "BETWEEN",
  "NOT BETWEEN",
  "IS TRUE",
  "IS FALSE",
  "IS NOT TRUE",
  "IS NOT FALSE",
  "IS NULL",
  "IS NOT NULL",
]);

function requireSQL(
  condition,
  message = "Use the tables, values and operations in the engineering guide.",
) {
  if (!condition) throw new Error(message);
}
function keys(object, allowed) {
  requireSQL(
    object && Object.keys(object).every((key) => allowed.includes(key)),
  );
}
function expression(node, fields, depth = 0) {
  requireSQL(node && depth < 24);
  switch (node.type) {
    case "ref":
      keys(node, ["type", "name", "table"]);
      if (node.table) keys(node.table, ["name"]);
      return requireSQL(
        fields.includes(node.name),
        "Unknown field. Inspect the table columns before transmitting.",
      );
    case "numeric":
      requireSQL(
        Number.isInteger(node.value),
        "Use whole numbers for engineering quantities.",
      );
      return keys(node, ["type", "value"]);
    case "string":
    case "integer":
    case "boolean":
    case "null":
      return keys(node, ["type", "value"]);
    case "list":
      keys(node, ["type", "expressions"]);
      node.expressions.forEach((e) => expression(e, fields, depth + 1));
      return;
    case "unary":
    case "binary":
    case "ternary": {
      const children = {
        unary: ["operand"],
        binary: ["left", "right"],
        ternary: ["value", "lo", "hi"],
      }[node.type];
      keys(node, ["type", "op", ...children]);
      requireSQL(operators.has(node.op));
      children.forEach((key) => expression(node[key], fields, depth + 1));
      return;
    }
    default:
      requireSQL(false);
  }
}
export function inspectSQL(text, mission) {
  requireSQL(
    typeof text === "string" && text.trim() && text.length <= 3500,
    "Write a SQL statement of up to 3,500 characters.",
  );
  let statements;
  try {
    statements = parse(text);
  } catch {
    throw new Error("Check your SQL syntax, commas and single quotes.");
  }
  requireSQL(statements.length > 0 && statements.length <= 16);
  return statements.map((s) => {
    let target;
    if (s.type === "select") {
      keys(s, ["type", "from", "columns", "where", "distinct", "orderBy"]);
      requireSQL(s.from?.length === 1 && s.from[0].type === "table");
      keys(s.from[0], ["type", "name"]);
      target = s.from[0].name;
    } else if (s.type === "insert") {
      keys(s, ["type", "into", "insert", "columns"]);
      target = s.into;
    } else if (s.type === "update") {
      keys(s, ["type", "table", "sets", "where"]);
      target = s.table;
    } else if (s.type === "delete") {
      keys(s, ["type", "from", "where"]);
      target = s.from;
    } else requireSQL(false);
    keys(target, s.type === "select" ? ["name", "alias"] : ["name"]);
    const name = target.name;
    requireSQL(
      Object.hasOwn(columns, name),
      "Choose a table in the engineering database.",
    );
    requireSQL(
      !["crafting", "recipes"].includes(name) || mission >= 9,
      "The Crafting Station opens in mission 9.",
    );
    requireSQL(
      name !== "spacecraft" || mission >= 10 || s.type === "select",
      "Assembly opens when the power system is commissioned.",
    );
    const fields = columns[name];
    let projected = [];
    if (s.type === "select") {
      requireSQL(
        statements.length === 1 &&
          s.columns?.length &&
          (!s.distinct || ["all", "distinct"].includes(s.distinct)),
      );
      for (const c of s.columns) {
        keys(c, ["expr", "alias"]);
        if (c.alias) keys(c.alias, ["name"]);
        requireSQL(c.expr.type === "ref");
        expression(c.expr, [...fields, "*"]);
        projected.push(...(c.expr.name === "*" ? fields : [c.expr.name]));
      }
      for (const o of s.orderBy ?? []) {
        keys(o, ["by", "order", "nulls"]);
        expression(o.by, fields);
      }
    } else {
      if (statements.length > 1)
        requireSQL(
          name === "crafting" && s.type === "insert",
          "Run one operation at a time, or send consecutive crafting INSERT statements.",
        );
      if (s.type === "insert") {
        requireSQL(s.insert?.type === "values" && s.insert.values.length <= 32);
        keys(s.insert, ["type", "values"]);
        const targets = s.columns ?? fields.map((name) => ({ name }));
        for (const column of targets) {
          keys(column, ["name"]);
          requireSQL(fields.includes(column.name));
        }
        const idIndex = targets.findIndex((column) => column.name === "id");
        for (const row of s.insert.values) {
          requireSQL(
            row.length === targets.length,
            "Supply one value for each destination column.",
          );
          row.forEach((entry, index) => {
            if (index === idIndex)
              requireSQL(
                entry.type === "default",
                "Use DEFAULT for an automatically assigned id.",
              );
            else expression(entry, []);
          });
        }
        // PostgreSQL assigns ids. Remove DEFAULT before serialising the checked tree.
        if (idIndex >= 0) {
          s.columns = targets.filter((_, i) => i !== idIndex);
          s.insert.values = s.insert.values.map((row) =>
            row.filter((_, i) => i !== idIndex),
          );
        }
      } else {
        requireSQL(
          s.where || name === "crafting",
          "Missing WHERE. This would change every record. No changes were saved.",
        );
        for (const set of s.sets ?? []) {
          keys(set, ["column", "value"]);
          keys(set.column, ["name"]);
          requireSQL(
            fields.includes(set.column.name) && set.column.name !== "id",
          );
          expression(set.value, fields);
        }
      }
    }
    if (s.where) expression(s.where, fields);
    return {
      name,
      type: s.type,
      sql: toSql.statement(s),
      projected,
      filter: s.where,
    };
  });
}
