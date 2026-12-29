import test from "node:test";
import assert from "node:assert/strict";
import { dailyValues, parsePaste, saveDish } from "../src/food.js";

const dish = { name: "Giros", values: [800, 40, 85, 32] };

test("paste whole-meal totals in Serbian and English", () => {
  for (const input of [
    "Giros | 800 kcal | P 40 | UH 85 | M 32",
    "Giros 800 kcal 40g proteina 85g hidrata 32g masti",
    "Naziv: Giros\nKalorije: 800 kcal\nProteini: 40 g\nUgljeni hidrati: 85 g\nMasti: 32 g",
    "Giros\nCalories: 800\nProtein: 40 g\nCarbs: 85 g\nFat: 32 g",
    "Giros | 800 | 40 | 85 | 32",
  ]) assert.deepEqual(parsePaste(input), dish, input);
  assert.equal(parsePaste("Giros 800 kcal"), null);
  assert.deepEqual(parsePaste("4 jaja 300 25,5 2 21"), {
    name: "4 jaja", values: [300, 25.5, 2, 21],
  });
});

test("library updates by name without changing past days or legacy entries", () => {
  const library = saveDish([], dish);
  const updated = { name: "GIROS", values: [700, 35, 70, 30] };
  assert.deepEqual(saveDish(library, updated), [updated]);
  const legacy = { items: [{ grams: "50", values: [200, 10, 20, 8] }] };
  assert.deepEqual(dailyValues([legacy, dish]), [900, 45, 95, 36]);
  assert.deepEqual(dailyValues([]), [0, 0, 0, 0]);
});
