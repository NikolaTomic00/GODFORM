export function mealValues(meal) {
  if (meal.parts) return dailyValues(meal.parts);
  if (meal.values) return meal.values;
  // Older diary entries stored grams and nutrients per 100 g for each ingredient.
  return [0, 1, 2, 3].map(i =>
    meal.items.reduce((sum, item) => sum + item.grams * item.values[i] / 100, 0)
  );
}

export function updateMealPart(meals, { index, part }, dish) {
  if (index === meals.length) return [...meals, dish];
  const meal = meals[index];
  const parts = [...(meal.parts ?? [meal])];
  if (dish) parts[part] = dish;
  else parts.splice(part, 1);
  if (!parts.length) return meals.filter((_, i) => i !== index);
  const updated = parts.length === 1 ? parts[0] : { parts };
  return meals.map((item, i) => i === index ? updated : item);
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
  /kcal|kcalories|kalorij[ae]|kal|calories?|cal|energija|energy/,
  /protein[ais]?|prot|belančevin[ae]|bjelančevin[ae]|p/,
  /ugljeni(?:h)?\s*hidrat[ai]?|ugljeni|hidrat[ai]?|hidr|carbohydrates?|carbs?|u\.?\s*h\.?|u|ch|h|c/,
  /masti|masnoće|mast|fats?|m|f/,
];
const decimal = value => Number(value.replace(",", "."));
const tokens = new RegExp(
  "\\d+(?:[.,]\\d+)?(?:\\s*(?:grama|grams?|gr|g)(?![a-z]))?|(?<![a-z])(?:" +
    fields.map(field => field.source).join("|") + ")(?![a-z])", "giu"
);

function parseBlock(text) {
  const parts = Array.from(text.matchAll(tokens), match => {
    const raw = match[0];
    const number = raw.match(/^\d+(?:[.,]\d+)?/);
    return {
      start: match.index,
      end: match.index + raw.length,
      field: number ? -1 : fields.findIndex(field =>
        new RegExp("^(?:" + field.source + ")$", "i").test(raw)),
      value: number ? decimal(number[0]) : null,
      grams: !!number && raw !== number[0],
      raw,
    };
  });
  const labels = parts.filter(part => part.field >= 0);
  const numbers = parts.filter(part => part.value !== null);
  if (numbers.length < 4) return null;
  const values = [];
  // A header row followed by a row of totals, including Markdown tables.
  const header = parts.slice(0, 4);
  if (header.every(part => part.field >= 0) && new Set(header.map(p => p.field)).size === 4) {
    header.forEach((part, i) => { values[part.field] = numbers[i].value; });
    return { name: "", values };
  }

  const candidates = [];
  for (const [i, label] of parts.entries()) {
    if (label.field < 0) continue;
    for (const direction of [1, -1]) {
      const number = parts[i + direction];
      if (!number || number.value === null || (label.field === 0 && number.grams)) continue;
      const gap = direction === 1 ? text.slice(label.end, number.start) : text.slice(number.end, label.start);
      if (gap.length > 40 || /[.!?]\s+[A-Z]/.test(gap)) continue;
      const unit = label.field === 0 && /^(?:kcal|cal)$/i.test(label.raw);
      let score = direction === 1 ? 3 : 0;
      if (number.grams) score += 5;
      if (unit && direction === -1) score += 6;
      if (direction === 1 && /[:=]/.test(gap)) score += 5;
      if (/[|;,\n/·]/.test(gap)) score -= 4;
      if (/[a-z]/i.test(gap)) score -= 2;
      candidates.push({ label, number, score });
    }
  }
  // A number between two labels can belong to either. Choose a complete
  // assignment before accepting any individual match.
  candidates.sort((a, b) => b.score - a.score);
  const options = fields.map((_, i) =>
    candidates.filter(match => match.label.field === i).slice(0, 8)
  );
  let bestScore = -Infinity;
  let start;
  function assign(matches, score) {
    if (matches.length === fields.length) {
      if (score <= bestScore) return;
      bestScore = score;
      start = Math.min(...matches.map(m => Math.min(m.label.start, m.number.start)));
      matches.forEach((m, i) => { values[i] = m.number.value; });
      return;
    }
    for (const match of options[matches.length]) {
      if (matches.some(other => other.number === match.number)) continue;
      assign([...matches, match], score + match.score);
    }
  }
  assign([], 0);
  if (!values.length) return null;
  const prefix = text.slice(0, Math.min(start, labels[0].start))
    .replace(/^(?:naziv(?: jela)?|jelo|obrok|meal|name)\s*:\s*/i, "")
    .replace(/[\s|:;,·•/–—-]+$/g, "").trim();
  const name = /^[\p{L}\d][\p{L}\d '’-]{0,45}$/u.test(prefix) &&
    !/^(?:ukupno|total|totals|kalorije|energija|procena)$/i.test(prefix) ? prefix : "";
  return { name, values };
}

export function parsePaste(input) {
  const text = input.normalize("NFKC").replace(/[*#`~≈]/g, "").trim()
    .replace(/(\d)[.,\u00a0](\d{3})(?=\s*(?:kcal|kalorij|cal))/gi, "$1$2");
  const totals = text.split(/\b(?:ukupno|total|totals)\b/i);
  if (totals.length > 1) {
    const summary = parseBlock(totals.at(-1));
    if (summary) return summary;
  }
  const parsed = parseBlock(text);
  if (parsed) return parsed;
  // Keep the original fixed-order shorthand for unlabeled entries.
  const plain = text.match(/^(?:(.+?)[\s|;,:–—-]+)?(\d+)\s*(?:kcal)?[\s|;,-]+([\d.,]+)\s*g?[\s|;,-]+([\d.,]+)\s*g?[\s|;,-]+([\d.,]+)\s*g?$/is);
  if (!plain) return null;
  const values = plain.slice(2).map(decimal);
  return values.every(Number.isFinite) ? { name: plain[1]?.trim() ?? "", values } : null;
}
