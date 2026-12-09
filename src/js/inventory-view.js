import { btn, esc } from "./ui-kit.js";

// Sprite order is fixed by the 24 px cells in items.png.
const atlas = [
  "Iron",
  "Copper",
  "Aluminium",
  "Lithium",
  "Silicon",
  "Titanium",
  "Carbon Fiber",
  "Glass",
  "Nickel",
  "Seal Kit",
  "Battery",
  "Circuit Board",
  "Metal Frame",
  "Power Module",
  "Life Support",
  "Navigation System",
];
export function sprite(material) {
  const index = atlas.indexOf(material === "Hatch Seal" ? "Seal Kit" : material);
  return index < 0
    ? ""
    : `<i aria-hidden="true" class="stock-icon" style="--item:${index}"></i>`;
}
export function recipeIndex(rows) {
  const products = new Map();
  for (const { product, material, quantity } of rows) {
    if (!products.has(product)) products.set(product, new Map());
    products.get(product).set(material, quantity);
  }
  return products;
}
function stockCards(rows) {
  return `<section id="stock"><h3>Stock on hand</h3><div class="stock-grid">${rows.map((r) => `<div class="stock-tile">${sprite(r.material)}<div><strong>${esc(r.material)}</strong><small>${esc(r.category)}</small></div><b>${r.quantity}</b></div>`).join("")}</div></section>`;
}
function recipeCards(rows) {
  const products = recipeIndex(rows.recipes);
  if (!products.size)
    return "<p>The first build sheet arrives when the Crafting Station opens.</p>";
  const stock = new Map(rows.inventory.map((r) => [r.material, r.quantity]));
  return (
    '<div class="recipes">' +
    Array.from(
      products,
      ([product, parts]) =>
        `<article><h3>${sprite(product)} ${esc(product)}</h3>${Array.from(
          parts,
          ([item, needed]) => {
            const have = stock.get(item) ?? 0;
            return `<div class="ingredient">${sprite(item)}<span>${esc(item)}<small>${products.has(item) ? "Manufactured component" : "Raw material"}</small></span><b>${needed} needed</b><small class="${have < needed ? "short" : ""}">${have} in stock${have < needed ? " · missing " + (needed - have) : ""}</small></div>`;
          },
        ).join("")}</article>`,
    ).join("") +
    "</div>"
  );
}
export function inventorySection(rows, section) {
  const nav = [
    ["inventory", "Stock on hand"],
    ["recipes", "Crafting Recipes"],
  ]
    .map(([key, title]) =>
      btn(
        "inventory-section",
        title,
        "secondary",
        `data-section="${key}" aria-pressed="${key === section}"`,
      ),
    )
    .join("");
  return `<nav class="buttons inventory-nav" aria-label="Inventory sections">${nav}</nav>${section === "recipes" ? recipeCards(rows) : stockCards(rows.inventory)}`;
}
