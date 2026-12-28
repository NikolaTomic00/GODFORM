// Typical serving in g, then kcal, protein, carbohydrate and fat per 100 g.
// McDonald's Serbia publishes 305/11/39/11 per Chickenburger and 350/4/42/18 per medium fries.
export const localFoods = [
  [
    "Chickenburger Pikant",
    199,
    305 / 1.99,
    11 / 1.99,
    39 / 1.99,
    11 / 1.99,
    "pikant pikanta pikante chickenburger",
  ],
  [
    "Pomfrit",
    115,
    350 / 1.15,
    4 / 1.15,
    42 / 1.15,
    18 / 1.15,
    "pomfrita krompirici krompirice fries",
  ],
  ["Jaje", 50, 143, 12.6, 0.7, 9.5, "jaja jajeta jaje eggs egg"],
  ["Pečenica", 40, 160, 26, 1, 6, "pecenicom pecenice pecenicu"],
  ["Ulje", 15, 884, 0, 0, 100, "ulja maslinovo+ulje"],
  ["Giros piletina", 150, 215, 23, 2, 13, "giros+meso"],
  ["Svinjski vrat", 150, 285, 24, 0, 21, "vrat svinjetina"],
  ["Junetina", 140, 245, 26, 0, 15, "junetinom govedina"],
  ["Pita hleb", 90, 275, 9, 56, 1.2, "pita+hleb"],
  ["Tortilja", 75, 310, 8, 52, 8, "tortilje tortilji"],
  ["Caciki", 45, 95, 4, 4, 7, "tzatziki cacikija"],
  ["Luk", 30, 40, 1, 9, 0.1, "luka lukom"],
  ["Pasulj", 80, 127, 9, 23, 0.5, "pasulja"],
  ["Salsa", 40, 35, 1, 7, 0.3, "salse"],
  ["Pavlaka", 30, 205, 3, 4, 20, "pavlake pavlakom"],
  ["Kupus", 60, 25, 1, 6, 0.1, "kupusa kupusom"],
  ["Kobasica", 120, 300, 15, 2, 26, "kobasice kobasicu"],
  ["Batak", 160, 215, 26, 0, 12, "bataka batak+bez+kostiju"],
  ["Zemička", 80, 275, 9, 50, 4, "zemicke"],
  ["Zelena salata", 60, 15, 1, 3, 0.2, "salata salate"],
  ["Krutoni", 30, 405, 12, 74, 7, "krutona"],
  ["Cezar sos", 35, 480, 3, 5, 50, "cezar+dresing"],
  ["Parmezan", 20, 400, 35, 3, 28, "parmezana"],
  ["Palačinka", 100, 220, 7, 28, 9, "palacinke palacinku"],
  ["Nutela", 40, 539, 6.3, 57.5, 30.9, "nutella nutelom"],
  ["Plazma", 30, 437, 11, 70, 12, "plazme plazmom"],
  ["Kola", 330, 42, 0, 10.6, 0, "koka+kola coca+cola kolu"],
  ["Pivo", 500, 43, 0.5, 3.6, 0, "piva"],
  ["Burek sa mesom", 250, 300, 11, 27, 16, "burek+s+mesom"],
  [
    "Pileći file",
    170,
    165,
    31,
    0,
    3.6,
    "pileceg+filea piletina piletine piletinu belo+meso belo belog+mesa chicken",
  ],
  [
    "Kačkavalj",
    40,
    350,
    25,
    2,
    27,
    "sir sirom sira kackavaljem kackavalja cheese",
  ],
  ["Ćabata", 120, 270, 9, 52, 3, "cebata cebati ciabatta cabati"],
  ["Lepinja", 150, 270, 9, 53, 2, "lepinje lepinji lepinju"],
  ["Hleb", 35, 265, 9, 49, 3.2, "hleba hlebom tost bread"],
  ["Krompir", 180, 87, 1.9, 20, 0.1, "krompira krompirom"],
  ["Pirinač", 150, 130, 2.7, 28, 0.3, "pirinca pirincem riza rice"],
  ["Ovsene pahuljice", 60, 379, 13, 68, 6.5, "ovsene ovsenih oats"],
  ["Jogurt", 200, 60, 3.4, 4.7, 3.2, "jogurta jogurtom"],
  ["Grčki jogurt", 150, 97, 9, 4, 5, "grckog+jogurta"],
  ["Mleko", 200, 61, 3.2, 4.8, 3.3, "mleka mlekom milk"],
  ["Banana", 120, 89, 1.1, 23, 0.3, "banane bananu"],
  ["Jabuka", 160, 52, 0.3, 14, 0.2, "jabuke jabuku"],
  ["Whey", 30, 400, 80, 8, 5, "protein proteina"],
  ["Pljeskavica", 200, 250, 18, 2, 19, "pljeskavicu pljeska"],
  ["Ćevap", 25, 260, 17, 2, 20, "cevapi cevapa cevape"],
  ["Kajmak", 30, 650, 5, 3, 69, "kajmaka kajmakom"],
  ["Tuna", 120, 116, 26, 0, 1, "tunjevina tunjevine tunu"],
  ["Losos", 150, 206, 22, 0, 12, "lososa"],
  ["Slanina", 40, 450, 20, 1, 41, "slanine slaninom"],
  ["Šunka", 50, 145, 21, 1, 6, "sunke sunkom"],
  ["Puter", 10, 717, 1, 0, 81, "putera maslac"],
  ["Majonez", 15, 680, 1, 1, 75, "majoneza majonezom"],
  ["Kečap", 20, 110, 1, 26, 0, "kecapa kecapom"],
  ["Paradajz", 120, 18, 0.9, 3.9, 0.2, "paradajza"],
  ["Krastavac", 100, 15, 0.7, 3.6, 0.1, "krastavca"],
  ["Burek sa sirom", 250, 290, 10, 30, 14, "burek bureka"],
  ["Pizza", 130, 266, 11, 33, 10, "pica pice picu"],
  ["Testenina", 180, 158, 6, 31, 1, "pasta testenine spagete"],
  ["Badem", 30, 579, 21, 22, 50, "badema bademi"],
  ["Kikiriki puter", 20, 588, 25, 20, 50, "puter+od+kikirikija"],
  ["Med", 15, 304, 0, 82, 0, "meda"],
  ["Čokolada", 25, 535, 8, 59, 30, "cokolade cokoladu"],
];
export const normalize = (value) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "dj");
export function portion([name, grams, ...values]) {
  return { name, grams, values: values.slice(0, 4) };
}
export function totals(items) {
  return [0, 1, 2, 3].map((i) =>
    items.reduce((sum, item) => sum + (item.grams * item.values[i]) / 100, 0),
  );
}
const aliases = new Map();
for (const food of localFoods) {
  aliases.set(normalize(food[0]), food);
  for (const word of food[6].split(" "))
    aliases.set(word.replaceAll("+", " "), food);
}
export function registerCatalog(rows) {
  for (const [name, ...values] of rows) {
    const key = normalize(name)
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    if (!aliases.has(key) && key.split(" ").length <= 3)
      aliases.set(key, [name, 100, ...values]);
  }
}
const amounts = {
  jedan: 1,
  jedno: 1,
  jedna: 1,
  dva: 2,
  dve: 2,
  tri: 3,
  cetiri: 4,
  pet: 5,
  sest: 6,
  sedam: 7,
  osam: 8,
  devet: 9,
  deset: 10,
  pola: 0.5,
  dupli: 2,
};
// Estimated restaurant portions. Expand before editing so each component is independent.
const recipes = new Map();
function recipe(names, parts) {
  for (const name of names.split("|")) recipes.set(name, parts);
}
recipe("giros|gyros|pileci giros|girosa", {
  "giros meso": 150,
  "pita hleb": 90,
  pomfrit: 65,
  caciki: 45,
  luk: 20,
  paradajz: 40,
});
recipe("svinjski giros", {
  vrat: 150,
  "pita hleb": 90,
  pomfrit: 65,
  caciki: 45,
  luk: 20,
  paradajz: 40,
});
recipe("burito|burrito|burita|pileci burito", {
  tortilja: 75,
  piletina: 130,
  pirinac: 90,
  pasulj: 60,
  salsa: 40,
  sir: 25,
});
recipe("juneci burito", {
  tortilja: 75,
  junetina: 130,
  pirinac: 90,
  pasulj: 60,
  salsa: 40,
  sir: 25,
});
recipe("rostilj|mesano meso|mesani rostilj", {
  cevap: 100,
  kobasica: 100,
  batak: 100,
  vrat: 100,
});
recipe("gurmanska pljeskavica|gurmanska", {
  pljeskavica: 200,
  slanina: 30,
  sir: 35,
});
recipe("punjeno belo|punjeno belo meso|punjeni file", {
  piletina: 180,
  sir: 50,
});
recipe("burger|hamburger", { zemicka: 80, junetina: 140, kecap: 20, luk: 15 });
recipe("cizburger|cheeseburger", {
  zemicka: 80,
  junetina: 140,
  sir: 25,
  kecap: 20,
  luk: 15,
});
recipe("kebab|doner", {
  tortilja: 80,
  junetina: 150,
  kupus: 60,
  paradajz: 40,
  caciki: 40,
});
recipe("cezar salata|caesar salad", {
  piletina: 130,
  salata: 100,
  krutoni: 30,
  parmezan: 20,
  "cezar sos": 35,
});
recipe("hot dog|hotdog", { zemicka: 80, kobasica: 90, kecap: 20 });
export function parseMeal(text) {
  const tokens =
    normalize(text)
      .replace(/(\d),(\d)/g, "$1.$2")
      .match(/\d+(?:\.\d+)?|[a-z]+/g) || [];
  const items = [],
    unknown = [];
  const defaults = new Set();
  let exclude = false;
  let count = 1,
    grams,
    size;
  for (let i = 0; i < tokens.length; i++) {
    const word = tokens[i];
    if (word === "bez") {
      exclude = true;
      continue;
    }
    const number = Object.hasOwn(amounts, word) ? amounts[word] : Number(word);
    if (Number.isFinite(number)) {
      if (/^(g|gr|gram|grama|kg|ml)$/.test(tokens[i + 1])) {
        const amount = number * (tokens[++i] === "kg" ? 1000 : 1);
        grams = amount;
      } else count = number;
      continue;
    }
    if (["veliki", "mali", "srednji"].includes(word)) {
      size = word;
      continue;
    }
    const phrase = tokens.slice(i, i + 3).join(" ");
    const pair = tokens.slice(i, i + 2).join(" ");
    const key =
      [phrase, pair, word].find((k) => recipes.has(k) || aliases.has(k)) ??
      word;
    const end = i + key.split(" ").length;
    const suffix = Number(tokens[end]);
    if (
      (recipes.has(key) || aliases.has(key)) &&
      Number.isFinite(suffix) &&
      /^(g|gr|gram|grama|kg|ml)$/.test(tokens[end + 1]) &&
      count === 1 &&
      grams == null
    ) {
      grams = suffix * (tokens[end + 1] === "kg" ? 1000 : 1);
      i += 2;
    }
    const parts = recipes.get(key);
    if (parts) {
      i += key.split(" ").length - 1;
      const total = Object.values(parts).reduce((a, b) => a + b, 0);
      const factor =
        grams != null
          ? grams / total
          : count * ({ veliki: 1.3, mali: 0.75 }[size] ?? 1);
      for (const [ingredient, amount] of Object.entries(parts)) {
        const item = portion(aliases.get(ingredient));
        item.grams = Math.round(amount * factor * 100) / 100;
        defaults.add(item);
        items.push(item);
      }
      count = 1;
      grams = size = undefined;
      continue;
    }
    const food = aliases.get(key);
    if (!food) {
      if (
        !/^(i|sa|s|u|od|na|mek|meka|mcdonalds|punjeno|rostiljnici|sendvic|sendic|komada|kom|x|porcija|porcije|przena|kuvana|pecena)$/.test(
          word,
        )
      )
        unknown.push(word);
      continue;
    }
    i += key.split(" ").length - 1;
    const item = portion(food);
    const existing = items.findLastIndex(
      (entry) => entry.name === item.name && defaults.has(entry),
    );
    if (exclude) {
      if (existing >= 0) items.splice(existing, 1);
      exclude = false;
      continue;
    }
    if (existing >= 0) {
      item.grams = items.splice(existing, 1)[0].grams;
    }
    const serving =
      item.name === "Pomfrit" && existing < 0
        ? ({ veliki: 160, mali: 80 }[size] ?? 115)
        : item.grams;
    item.grams = grams ?? count * serving;
    items.push(item);
    count = 1;
    grams = size = undefined;
  }
  if (
    /send(v)?ic/.test(normalize(text)) &&
    !items.some((item) => ["Ćabata", "Lepinja", "Hleb"].includes(item.name))
  )
    items.push({ ...portion(aliases.get("hleb")), grams: 70 });
  return { items, unknown };
}

export function readLabel(text) {
  const lines = normalize(text).split("\n");
  const nutrient = (pattern) =>
    lines.find((line) => pattern.test(line))?.match(/\d+(?:[.,]\d+)?/)?.[0];
  const kcal =
    normalize(text).match(/(\d+(?:[.,]\d+)?)\s*kcal/)?.[1] ?? nutrient(/^kcal/);
  return [
    kcal,
    nutrient(/protein|belancev|bjelancev/),
    nutrient(/hidrat|carb/),
    nutrient(/^\s*(?:ukupne\s+)?(?:mast|fat|total fat)/),
  ].map((v) => (v ? Number(v.replace(",", ".")) : ""));
}
