import test from "node:test";
import assert from "node:assert/strict";
import { dailyValues, mealValues, parsePaste, saveDish, updateMealPart } from "../src/food.js";

const dish = { name: "Giros", values: [800, 40, 85, 32] };

test("recognize U as carbs in pasted Serbian meal totals", () => {
  for (const input of [
    "630 kcal | P: 29 g | U: 57 g | M: 32 g",
    "630 kcal │ P: 29 g │ U: 57 g │ M: 32 g",
    "M:32g U:57g P:29g 630kcal",
    "630 kcal | P 29 g | U.H. 57 g | M 32 g",
    "630 kcal | P: 29 g | 𝗨: 57 g | M: 32 g",
  ]) assert.deepEqual(parsePaste(input).values, [630, 29, 57, 32], input);
});

test("add, edit and remove a shake within Meal 1 without changing Meal 2", () => {
  const shake = { name: "Shake", values: [150, 25, 8, 2] };
  const second = { items: [{ grams: 50, values: [200, 10, 20, 8] }] };
  const target = { index: 0, part: 1 };
  const meals = updateMealPart([dish, second], target, shake);
  assert.equal(meals.length, 2);
  assert.deepEqual(mealValues(meals[0]), [950, 65, 93, 34]);
  assert.deepEqual(dailyValues(meals), [1050, 70, 103, 38]);
  const edited = updateMealPart(meals, target, { ...shake, values: [120, 22, 6, 1] });
  assert.deepEqual(mealValues(edited[0]), [920, 62, 91, 33]);
  assert.deepEqual(updateMealPart(edited, target, null), [dish, second]);
  assert.deepEqual(updateMealPart(meals, { index: 0, part: 0 }, null), [shake, second]);
});

test("recognize unnamed meals, reordered totals, tables and ChatGPT formatting", () => {
  for (const input of [
    "M 32 P 40 UH 85 kcal 800",
    "40g P 85g UH 32g M 800 kcal",
    "🔥 800 kcal 🥩 40 g proteina 🍞 85 g ugljenih hidrata 🥑 32 g masti",
    "P40g UH85g M32g 800kcal",
    "| Fat | Carbs | Protein | kcal |\n|---|---|---|---|\n|32 g|85 g|40 g|800|",
    "Prilog 300 kcal P 4 UH 45 M 12\n**Ukupno:** 800 kcal, masti: 32g, UH: 85g, prot: 40g",
  ]) assert.deepEqual(parsePaste(input), { name: "", values: dish.values }, input);
  assert.deepEqual(parsePaste("Kalorije: 1.200 kcal, M 32,5 g, UH 85 g, P 40 g").values,
    [1200, 40, 85, 32.5]);
});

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
