import assert from "node:assert/strict";
import test from "node:test";
import { CORE_FOODS, normalizeFoodText, searchCoreFoods } from "./core-foods.ts";

test("CORE_FOODS entries have unique codes and mathematically consistent macros", () => {
  const codes = new Set();
  for (const f of CORE_FOODS) {
    assert.ok(!codes.has(f.code), `Duplicate code ${f.code}`);
    codes.add(f.code);
    assert.ok(f.nameRo.length >= 2 && f.nameEn.length >= 2, `Missing names for ${f.code}`);
    const macroSum = f.proteinPer100g + f.carbsPer100g + f.fatPer100g;
    assert.ok(macroSum <= 105, `Impossible macro sum ${macroSum} for ${f.code} (${f.nameRo})`);
    const atwater = f.proteinPer100g * 4 + f.carbsPer100g * 4 + f.fatPer100g * 9;
    const tolerance = Math.max(45, f.kcalPer100g * 0.28);
    assert.ok(
      Math.abs(f.kcalPer100g - atwater) <= tolerance,
      `Kcal mismatch for ${f.code} (${f.nameRo}): kcal=${f.kcalPer100g} vs atwater=${atwater.toFixed(1)}`,
    );
  }
  assert.ok(CORE_FOODS.length >= 200, `Expected at least 200 Core RO foods, got ${CORE_FOODS.length}`);
});

test("normalizeFoodText strips Romanian diacritics cleanly", () => {
  assert.equal(normalizeFoodText("Brânză de vaci 2% Șuncă Țară Înapoi"), "branza de vaci 2% sunca tara inapoi");
});

test("searchCoreFoods finds Romanian staples regardless of diacritics or word order", () => {
  const chicken = searchCoreFoods("piept pui");
  assert.ok(chicken.length >= 2);
  assert.equal(chicken[0].nameRo, "Piept de pui (crud)");

  const cottage = searchCoreFoods("branza vaci 2");
  assert.ok(cottage.some((f) => f.nameRo.includes("Brânză de vaci 2% Pilos")));

  const oats = searchCoreFoods("ovaz");
  assert.ok(oats.some((f) => f.nameRo.includes("Fulgi de ovăz")));

  const yogurt = searchCoreFoods("iaurt grecesc");
  assert.ok(yogurt.length >= 3);

  const english = searchCoreFoods("chicken breast");
  assert.ok(english.some((f) => f.code === "CORE-RO-001"));

  const soup = searchCoreFoods("ciorba burta");
  assert.equal(soup[0].nameRo, "Ciorbă de burtă");
});
