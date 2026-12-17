import { parse, toSql } from "pgsql-ast-parser";
import data from "../../content/transit-data.json" with { type: "json" };
import course from "../../content/transit.json" with { type: "json" };

export const logs = {
  relay_passes: [1, "pass_id start_minute status"],
  receiver_checks: [3, "check_id kind passed temp_c"],
  power_reserve: [4, "bank_id purpose status energy_kwh"],
  link_samples: [6, "sample_id phase window_id sample_minute margin_db"],
};
export const openLogs = (mission) =>
  Object.keys(logs).filter((k) => logs[k][0] <= mission);
const fixtures = {
  transit: data.live,
  transit_probe: data.probe,
  transit_edge: {
    ...data.probe,
    approach: data.probe.approach.filter(([id]) => id >= 41 && id <= 43),
  },
  transit_unsafe: {
    ...data.live,
    receiver_checks: [...data.live.receiver_checks, data.unsafe],
  },
};

// Replay uses isolated, immutable snapshots. An invalid import must not even
// temporarily expose future readings in the player's active log.
async function insert(tx, schema, table, rows) {
  const args = [];
  const values = rows.map(
    (row) => "(" + row.map((v) => "$" + args.push(v)).join(",") + ")",
  );
  await tx.query(
    "INSERT INTO " + schema + "." + table + " VALUES " + values.join(","),
    args,
  );
}
export async function seedTransit(
  tx,
  mission,
  reverse = false,
  replay = false,
) {
  for (const [key, d] of Object.entries(fixtures)) {
    const schema = (replay ? "review_" : "") + key;
    await tx.exec(
      "DROP SCHEMA IF EXISTS " +
        schema +
        " CASCADE; CREATE SCHEMA " +
        schema +
        "; SET LOCAL search_path TO " +
        schema +
        ",pg_catalog;" +
        data.ddl,
    );
    for (const name of openLogs(mission))
      await insert(tx, schema, name, reverse ? d[name].toReversed() : d[name]);
    if (replay) {
      const mixed = "mixed_" + key;
      await tx.exec(
        "DROP SCHEMA IF EXISTS " +
          mixed +
          " CASCADE; CREATE SCHEMA " +
          mixed +
          "; CREATE TABLE " +
          mixed +
          ".link_samples (LIKE " +
          schema +
          ".link_samples INCLUDING ALL)",
      );
      await insert(tx, mixed, "link_samples", [
        ...d.link_samples,
        ...d.approach,
      ]);
    }
  }
  if (mission === 7 && !replay) await unlockTransit(tx, 7, reverse);
}
export async function unlockTransit(tx, mission, reverse = false) {
  const name =
    mission === 7
      ? "approach"
      : Object.keys(logs).find((k) => logs[k][0] === mission);
  if (!name) return;
  for (const [schema, d] of Object.entries(fixtures)) {
    const rows = d[name];
    await insert(
      tx,
      schema,
      mission === 7 ? "link_samples" : name,
      reverse ? rows.toReversed() : rows,
    );
  }
}
const operators = new Set([
  "=",
  "!=",
  "<>",
  ">",
  "<",
  ">=",
  "<=",
  "AND",
  "OR",
  "IN",
  "NOT IN",
  "NOT",
  "IS TRUE",
  "IS FALSE",
  "IS NOT TRUE",
  "IS NOT FALSE",
  "IS NULL",
  "IS NOT NULL",
  "BETWEEN",
  "NOT BETWEEN",
  "LIKE",
  "NOT LIKE",
  "ILIKE",
  "NOT ILIKE",
]);
function check(valid, message = "policy") {
  if (!valid) throw new Error(message);
}
const only = (obj, keys) =>
  check(obj && Object.keys(obj).every((k) => keys.split(" ").includes(k)));
const safeName = (name) =>
  check(typeof name === "string" && /^[a-zA-Z_][a-zA-Z_0-9]{0,62}$/.test(name));
export function analyseTransit(input, mission) {
  const tables = Object.fromEntries(
    openLogs(mission).map((k) => [k, logs[k][1].split(" ")]),
  );
  return analyseReport(input, tables);
}

// Share the expression whitelist. Additional sources and the single permitted
// write are opt-in, so an older flight log never gains new SQL privileges.
export function analyseReport(
  input,
  tables,
  linked = false,
  allowUpdate = false,
) {
  check(typeof input === "string" && input.length <= 3500);
  let list;
  try {
    list = parse(input);
  } catch {
    throw new Error("syntax");
  }
  const s = list[0];
  check(list.length === 1);
  if (allowUpdate && s.type === "update") {
    only(s, "type table sets where");
    only(s.table, "name alias");
    check(s.table.name === "loops" && s.sets.length === 1 && s.where);
    const set = s.sets[0];
    only(set, "column value");
    only(set.column, "name");
    check(
      set.column.name === "active" &&
        set.value.type === "boolean" &&
        set.value.value,
    );
    if (s.table.alias) safeName(s.table.alias);
    // Validate the WHERE tree under the same rules as a one-table report.
    analyseReport(
      toSql.statement({
        type: "select",
        columns: [{ expr: { type: "ref", name: "active" } }],
        from: [{ type: "table", name: s.table }],
        where: s.where,
      }),
      { loops: tables.loops },
    );
    return { sql: toSql.statement(s), write: true };
  }
  check(
    s.type === "select" &&
      s.from?.length >= 1 &&
      s.from.length <= (linked ? 2 : 1),
  );
  only(s, "type from columns distinct where groupBy having orderBy limit");
  check([undefined, "all", "distinct"].includes(s.distinct));
  const aliases = new Map();
  for (const [i, source] of s.from.entries()) {
    only(source, i ? "type name join" : "type name");
    check(source.type === "table");
    only(source.name, "name alias");
    const { name, alias } = source.name;
    check(Object.hasOwn(tables, name));
    if (alias) safeName(alias);
    aliases.set(alias ?? name, tables[name]);
  }
  const name = s.from[0].name.name;
  const fields = [...aliases.values()].flat();
  function ref(e, star = false, output = false) {
    only(e, "type name table");
    check(e.type === "ref");
    if (e.table) {
      only(e.table, "name");
      check(aliases.has(e.table.name), "fields");
    }
    if (e.name === "*") check(star);
    else {
      safeName(e.name);
      check(
        (e.table ? aliases.get(e.table.name) : fields).includes(e.name) ||
          (output && !e.table),
        "fields",
      );
    }
    return e.name;
  }
  function aggregate(e) {
    only(e, "type function args distinct");
    only(e.function, "name");
    const fn = e.function.name;
    check(
      e.type === "call" &&
        ["count", "avg", "sum", "min", "max"].includes(fn) &&
        e.args.length === 1,
    );
    check([undefined, "all", "distinct"].includes(e.distinct));
    const arg = ref(e.args[0], fn === "count");
    // Non-null columns all count a row. DISTINCT changes the actual SQL
    // result and is tested against duplicate readings on the probes.
    const distinct =
      e.distinct === "distinct" && fn === "avg" ? "distinct " : "";
    return fn + "(" + distinct + (fn === "count" ? "*" : arg) + ")";
  }
  function predicate(e, group, depth = 0) {
    check(depth < 24);
    if (e.type === "ref") return ref(e);
    if (group && e.type === "call") return aggregate(e);
    if (["string", "boolean", "integer", "numeric", "null"].includes(e.type)) {
      if (typeof e.value === "number")
        check(
          Number.isFinite(e.value) &&
            Math.abs(e.value) <= Number.MAX_SAFE_INTEGER,
        );
      return;
    }
    const args = {
      binary: [e.left, e.right],
      unary: [e.operand],
      ternary: [e.value, e.lo, e.hi],
      list: e.expressions,
    }[e.type];
    check(
      Array.isArray(args) &&
        !e.opSchema &&
        (e.type === "list" || operators.has(e.op)),
    );
    args.forEach((a) => predicate(a, group, depth + 1));
  }
  if (s.from.length === 2) {
    const j = s.from[1].join;
    only(j, "type on using");
    check(["INNER JOIN", "LEFT JOIN", "RIGHT JOIN"].includes(j.type));
    if (j.on) predicate(j.on, false);
    else {
      check(j.using?.length === 1);
      only(j.using[0], "name");
      safeName(j.using[0].name);
    }
  }
  if (s.where) predicate(s.where, false);
  if (s.having) predicate(s.having, true);
  const labels = new Map();
  const columns = s.columns.flatMap(({ expr, alias }) => {
    const value = expr.type === "ref" ? ref(expr, true) : aggregate(expr);
    if (alias) safeName(alias.name);
    const output = alias?.name ?? expr.function?.name ?? expr.name;
    if (output !== "*") labels.set(output, labels.has(output) ? null : value);
    return value === "*" ? fields : [value];
  });
  check(columns.length && columns.length <= 12);
  function key(e, order) {
    if (e.type === "integer") return columns[e.value - 1];
    if (order && e.type === "call") return aggregate(e);
    const n = ref(e, false, true);
    return order && !e.table && labels.has(n) ? labels.get(n) : n;
  }
  for (const term of s.groupBy ?? []) key(term, false);
  const order = (s.orderBy ?? []).map((o) => [
    key(o.by, true),
    o.order ?? "ASC",
  ]);
  if (s.limit) {
    only(s.limit, "limit");
    check(
      s.limit.limit?.type === "integer" &&
        s.limit.limit.value >= 0 &&
        s.limit.limit.value <= 1000,
    );
  }
  return {
    sql: toSql.statement(s),
    name,
    columns,
    order,
    cap: s.limit?.limit.value,
    grouped: !!s.groupBy,
  };
}
const numeric = [20, 21, 23, 1700];
export const options = {
  rowMode: "array",
  parsers: Object.fromEntries(numeric.map((oid) => [oid, String])),
};
function decimal(x) {
  const [whole, part = ""] = String(x).split(".");
  const fraction = part.replace(/0+$/, "");
  return (
    (whole === "-0" && !fraction ? "0" : whole) +
    (fraction ? "." + fraction : "")
  );
}
export function tuples(result) {
  return result.rows.map((row) =>
    row.map((v, i) =>
      v !== null && numeric.includes(result.fields[i].dataTypeID)
        ? decimal(v)
        : v,
    ),
  );
}
export function matches(a, b, ordered) {
  const types = (r) =>
    r.fields.map((f) =>
      numeric.includes(f.dataTypeID) ? "number" : f.dataTypeID,
    );
  if (JSON.stringify(types(a)) !== JSON.stringify(types(b))) return false;
  const keys = (r) => tuples(r).map((row) => JSON.stringify(row));
  const x = keys(a),
    y = keys(b);
  if (!ordered) {
    x.sort();
    y.sort();
  }
  return JSON.stringify(x) === JSON.stringify(y);
}
function contract(a, b, i) {
  if (a.name !== b.name) return "shape";
  if (a.columns.join() !== b.columns.join())
    return { 2: 0, 3: 1, 4: 0, 5: 0, 6: 0, 7: 0 }[i] ?? "shape";
  if (
    b.order.length &&
    (b.order.some(
      ([name, dir], j) => a.order[j]?.[0] !== name || a.order[j]?.[1] !== dir,
    ) ||
      (b.cap != null && a.cap !== b.cap))
  )
    return i === 7 ? 2 : i;
  if (i >= 5 && !a.grouped) return 0;
  return null;
}
export async function grade(pg, s, input, replay = false) {
  const i = s.slot;
  try {
    const lesson = course.lessons[i];
    const a = analyseTransit(input, s.mission),
      b = analyseTransit(lesson.sql, s.mission);
    const issue = contract(a, b, i);
    return await pg.transaction(async (tx) => {
      await tx.exec(
        "SET TRANSACTION READ ONLY; SET LOCAL statement_timeout='1500ms'",
      );
      let preview;
      const schemas = ["transit", "transit_probe"];
      if (i === 4) schemas.push("transit_unsafe");
      if (i === 7) schemas.push("transit_edge");
      for (const schema of schemas) {
        const prefix = replay
          ? s.mission === 7 && a.name === "link_samples"
            ? "mixed_"
            : "review_"
          : "";
        await tx.exec(
          "SET LOCAL search_path TO " + prefix + schema + ",pg_catalog",
        );
        const actual = await tx.query(a.sql, [], options);
        preview ??= {
          columns: actual.fields.map((f) => f.name),
          rows: tuples(actual),
        };
        const fail = (reason) => ({ accepted: false, reason, preview });
        if (issue !== null) return fail(issue);
        const expected = await tx.query(b.sql, [], options);
        if (!matches(actual, expected, !!b.order.length)) {
          return fail(
            schema !== "transit" ? "probe" : [1, 0, 1, 0, 1, 0, 1, 1][i],
          );
        }
      }
      return { accepted: true, preview };
    });
  } catch (e) {
    const reason =
      { 42703: "fields", 57014: "timeout", 42803: "shape" }[e.code] ??
      (["fields", "policy", "syntax"].includes(e.message)
        ? e.message
        : "syntax");
    return { accepted: false, error: true, reason };
  }
}
