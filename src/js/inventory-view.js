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
  const index = atlas.indexOf(material);
  return index < 0
    ? `<img class="stock-icon equipment-icon" src="${new URL("art/equipment/"+encodeURIComponent(material.toLowerCase().replaceAll(" ","-"))+".png",document.baseURI).href}" alt="">`
    : `<i aria-hidden="true" class="stock-icon" style="--item:${index}"></i>`;
}
export function itemGrid(rows) {
  return '<div class="item-grid">'+rows.map(row => {
    const item=row.material ?? row.item;
    return `<div class="item-cell">${sprite(item)}<span><strong>${esc(item)}</strong> <b>× ${row.quantity}</b>${row.quality != null ? '<small><span>Quality</span> · '+row.quality+'/100</small>' : ''}</span></div>`;
  }).join("")+'</div>';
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
        `<article><h3>${sprite(product)} ${esc(product)}</h3><p class="availability">${Array.from(parts).every(([item,n])=>(stock.get(item)??0)>=n) ? "Enough materials" : "Materials missing"}</p>${Array.from(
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
