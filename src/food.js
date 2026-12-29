export function mealValues(meal) {
  if (meal.values) return meal.values;
  // Older diary entries stored grams and nutrients per 100 g for each ingredient.
  return [0, 1, 2, 3].map(i =>
    meal.items.reduce((sum, item) => sum + item.grams * item.values[i] / 100, 0)
  );
}

export function dailyValues(meals) {
  return meals.map(mealValues).reduce(
    (sum, values) => sum.map((value, i) => value + values[i]), [0, 0, 0, 0]
  );
}

export const mealKey = name => name.trim().toLowerCase().replace(/\s+/g, " ");

export function saveDish(library, meal) {
  return [meal, ...library.filter(entry => mealKey(entry.name) !== mealKey(meal.name))];
}

const fields = [
  /(?:kcal|kalorij[ae]|calories|energija)/i,
  /(?:proteini?|proteina|proteins|p)/i,
  /(?:ugljeni\s+hidrati|ugljenih\s+hidrata|hidrati?|hidrata|carbohydrates|carbs|uh|h|c)/i,
  /(?:masti|mast|fats?|m|f)/i,
];
const amount = String.raw`(\d+(?:[.,]\d+)?)`;
const decimal = value => Number(value.replace(",", "."));

export function parsePaste(input) {
  let text = input.replace(/[*#`~≈]/g, "").trim();
  const plain = text.match(/^(.+?)[\s|;,:–—-]+(\d+)\s*(?:kcal)?[\s|;,-]+([\d.,]+)\s*g?[\s|;,-]+([\d.,]+)\s*g?[\s|;,-]+([\d.,]+)\s*g?$/is);
  if (plain) {
    const values = plain.slice(2).map(decimal);
    if (values.every(Number.isFinite)) return { name: plain[1].trim(), values };
  }

  const values = [];
  for (const [i, field] of fields.entries()) {
    const label = "\\b" + field.source + "\\b";
    const before = new RegExp(label + "[ \\t:=]*" + amount + "\\s*(?:kcal\\b|g\\b)?", "i");
    const after = new RegExp(amount + "\\s*(?:g\\s*)?" + label, "i");
    const suffix = text.match(after);
    const hasUnit = suffix && (i === 0 || /\d\s*g\b/i.test(suffix[0]));
    const match = hasUnit ? suffix : text.match(before) ?? suffix;
    if (!match) return null;
    values[i] = decimal(match[1]);
    text = text.replace(match[0], " ");
  }
  const name = text.replace(/^(?:naziv(?: jela)?|jelo|obrok|meal|name)\s*:\s*/i, "")
    .replace(/\b(?:kalorije|calories|energija)\s*:?/gi, "")
    .replace(/[\s|:;,·•/–—-]+$/g, "").trim();
  return { name, values };
}
