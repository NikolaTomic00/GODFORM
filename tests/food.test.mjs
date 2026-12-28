import test from "node:test";
import assert from "node:assert/strict";
import { parseMeal, totals, readLabel, registerCatalog } from "../src/food.js";
import foods from "../src/usda.json" with { type: "json" };

registerCatalog(foods);
test("counts, explicit grams and restaurant portions", () => {
  const grams = (text) => parseMeal(text).items.map((item) => item.grams);
  assert.deepEqual(grams("4 jaja ulje pečenica 50 gr"), [200, 15, 50]);
  assert.deepEqual(grams("pileci file 200g krompirici 150g"), [200, 150]);
  assert.deepEqual(grams("200g pileci file 150g krompirici"), [200, 150]);
  assert.deepEqual(
    totals(parseMeal("mek dva pikanta pomfrit").items),
    [960, 26, 120, 40],
  );
  assert.deepEqual(grams("punjeno belo meso sa sirom"), [180, 50]);
  assert.equal(
    parseMeal("giros bez pomfrita").items.some(
      (item) => item.name === "Pomfrit",
    ),
    false,
  );
  for (const text of ["burito", "roštilj", "kebab", "cezar salata", "giros"]) {
    const { items } = parseMeal(text);
    assert.ok(items.length >= 4 && totals(items).every(Number.isFinite));
  }
});
test("nutrition label ignores saturated fats and sugars", () => {
  assert.deepEqual(
    readLabel(
      "1200 kJ / 286 kcal\nMasti 12,5 g\nZasićene 2 g\nUgljeni hidrati 30 g\nŠećeri 4 g\nProteini 14 g",
    ),
    [286, 14, 30, 12.5],
  );
});
