import React, { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Camera, Plus, Pencil } from "lucide-react";
import WeightScreen from "./weight-screen";
import { weightStats, displayDate, calorieEstimate } from "./weight";
import {
  registerCatalog,
  normalize,
  localFoods,
  parseMeal,
  portion,
  totals,
} from "./food";
import usda from "./usda.json";

registerCatalog(usda);
const catalog = [
  ...localFoods,
  ...usda.map(([name, ...values]) => [name, 100, ...values]),
];
const index = catalog.map((row) => normalize(row[0] + " " + (row[6] || "")));
const goals = {
  Maintenance: 0,
  Recomp: -200,
  "Slow cut": -300,
  Cut: -500,
  "Aggressive cut": -800,
  Bulk: 200,
};
const labels = ["kcal", "Protein", "Carbs", "Fat"];
const today = () => new Date().toLocaleDateString("sv-SE");
const blank = () => ({ name: "", grams: 100, values: ["", "", "", ""] });

function Macros({ items }) {
  return (
    <div className="weight-stats">
      {totals(items)
        .slice(1)
        .map((v, i) => (
          <span key={i}>
            {labels[i + 1]}
            <b>{+v.toFixed(1)} g</b>
          </span>
        ))}
    </div>
  );
}

function Editor({ meal, save, close, remove }) {
  const [name, setName] = useState(meal?.name ?? "");
  const [items, setItems] = useState(meal?.items ?? []);
  const [text, setText] = useState("");
  const [portions, setPortions] = useState({});
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = parseMeal(text);
  preview.items.forEach((item, i) => {
    item.grams = portions[i] ?? item.grams;
  });
  const results = [];
  const words = normalize(query).trim().split(/\s+/);
  if (words[0])
    for (let i = 0; i < catalog.length && results.length < 20; i++) {
      if (words.every((word) => index[i].includes(word)))
        results.push(catalog[i]);
    }
  function add(food) {
    setItems((old) => [...old, food]);
    setQuery("");
  }
  async function scan(file) {
    if (!file) return;
    setBusy(true);
    setMessage("Reading label…");
    try {
      const reader = await import("./scan");
      const values = await reader.scan(file);
      add({ ...blank(), values });
      setMessage(
        values.every((v) => v === "")
          ? "No values found. Try a closer photo or enter manually."
          : "Check each value against the 100 g column and enter the amount eaten.",
      );
    } catch {
      setMessage("Could not read photo. Try a clear JPG or enter manually.");
    } finally {
      setBusy(false);
    }
  }
  function update(i, patch) {
    setItems((old) =>
      old.map((item, j) => (i === j ? { ...item, ...patch } : item)),
    );
  }
  return (
    <form
      className="food-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (items.length && !busy && !text.trim())
          save({ name: name.trim() || items[0].name, items });
      }}
    >
      <div className="food-row">
        <strong>{meal ? "Edit meal" : "New meal"}</strong>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
      <input
        aria-label="Meal name"
        placeholder="Meal name (optional)"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <textarea
        aria-label="Describe meal"
        placeholder="4 jaja ulje pečenica 50 gr"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setPortions({});
        }}
      />
      {text.trim() && (
        <>
          {preview.items.map((item, i) => (
            <label className="food-row" key={i}>
              {item.name}
              <input
                type="number"
                min="0.01"
                step="any"
                required
                aria-label={item.name + " grams"}
                value={item.grams}
                onChange={(e) =>
                  setPortions({ ...portions, [i]: e.target.value })
                }
              />
              g · {Math.round(totals([item])[0])} kcal
            </label>
          ))}
          {preview.unknown.length > 0 && (
            <small>Unmatched · {preview.unknown.join(" ")}</small>
          )}
          {preview.items.length > 0 && (
            <>
              <Macros items={preview.items} />
              <button
                type="button"
                disabled={preview.items.some((item) => !(item.grams > 0))}
                onClick={() => {
                  if (!name) setName(text.trim());
                  setItems([...items, ...preview.items]);
                  setText("");
                }}
              >
                + Add estimate · {Math.round(totals(preview.items)[0])} kcal
              </button>
            </>
          )}
        </>
      )}
      <input
        aria-label="Search foods"
        placeholder="Search foods · SR / USDA English"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {query.trim() && (
        <div className="food-results">
          {results.length
            ? results.map((food, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => add(portion(food))}
                >
                  {food[0]} · {Math.round(food[2])} kcal / 100 g
                </button>
              ))
            : "No match · add manually"}
        </div>
      )}
      <div className="food-row">
        <label className="scan">
          <Camera size={16} /> Scan label
          <input
            hidden
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              scan(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button type="button" onClick={() => add(blank())}>
          + Custom food
        </button>
      </div>
      <small role="status">
        {message || "Photograph the nutrition table per 100 g."}
      </small>
      {items.map((item, i) => (
        <div className="ingredient" key={i}>
          <div className="food-row">
            <input
              required
              pattern={String.raw`.*\S.*`}
              aria-label="Food name"
              placeholder="Food name"
              value={item.name}
              onChange={(e) => update(i, { name: e.target.value })}
            />
            <button
              type="button"
              onClick={() => setItems(items.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </div>
          <label className="food-row">
            Grams eaten
            <input
              required
              type="number"
              step="any"
              min="0.01"
              value={item.grams}
              onChange={(e) => update(i, { grams: e.target.value })}
            />
            <strong>{Math.round(totals([item])[0])} kcal</strong>
          </label>
          <details open={item.values.includes("")}>
            <summary>Nutrition per 100 g</summary>
            <div className="weight-fields">
              {labels.map((label, j) => (
                <label key={label}>
                  {label}
                  <input
                    required
                    type="number"
                    min="0"
                    max={j ? 100 : 1000}
                    step="any"
                    value={item.values[j]}
                    onChange={(e) =>
                      update(i, {
                        values: item.values.map((v, k) =>
                          k === j ? e.target.value : v,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </details>
        </div>
      ))}
      <Macros items={items} />
      <button
        className="weight-action"
        disabled={busy || !items.length || !!text.trim()}
      >
        Save meal · {Math.round(totals(items)[0])} kcal
      </button>
      {meal && (
        <button
          type="button"
          onClick={() => {
            if (confirm("Delete this meal?")) remove();
          }}
        >
          Delete meal
        </button>
      )}
    </form>
  );
}

export default function Nutrition({ topbar, data, save, Sheet }) {
  const [day, setDay] = useState(today);
  const [edit, setEdit] = useState(null);
  const [weight, setWeight] = useState(false);
  const [now, setNow] = useState(today);
  useEffect(() => {
    const timer = setInterval(() => setNow(today()), 15000);
    return () => clearInterval(timer);
  }, []);
  const meals = data.meals?.[day] ?? [];
  const items = meals.flatMap((meal) => meal.items);
  const kcal = Math.round(totals(items)[0]);
  const { current } = weightStats(data);
  const maintenance = calorieEstimate(current)?.maintenance;
  const goal = data.nutritionGoal ?? "Maintenance";
  const target = maintenance + goals[goal];
  function move(offset) {
    const date = new Date(day + "T12:00:00");
    date.setDate(date.getDate() + offset);
    setDay(date.toLocaleDateString("sv-SE"));
  }
  function commit(next) {
    save({ meals: { ...data.meals, [day]: next } });
    setEdit(null);
  }
  return (
    <div className="screen strength-screen weight-screen steps-screen nutrition">
      {topbar}
      <section className="strength-hero">
        <div className="food-row weight-summary">
          <strong>Weight · {current ?? "—"} kg</strong>
          <button onClick={() => setWeight(true)} aria-haspopup="dialog">
            Log weight
          </button>
        </div>
        <div className="step-date">
          <button
            disabled={edit !== null}
            aria-label="Previous day"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          {day === now ? "Today · " : ""}
          {displayDate(day)}
          <button
            disabled={edit !== null || day >= now}
            aria-label="Next day"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
        <span className="eyebrow">Nutrition</span>
        <h2>
          {kcal.toLocaleString("en-US")} <small>kcal</small>
        </h2>
        <p>
          {target > 0
            ? Math.abs(target - kcal) +
              " kcal " +
              (kcal > target ? "over" : "left") +
              " · " +
              target +
              " target"
            : "Log weight to estimate your target"}
        </p>
      </section>
      <div className="weight-content">
        <section>
          <Macros items={items} />
          {target > 0 && (
            <div className="weight-track">
              <div
                style={{ width: Math.min(100, (kcal / target) * 100) + "%" }}
              />
            </div>
          )}
          <div className="food-row">
            <small>
              Maintenance
              <br />
              {maintenance ?? "—"} kcal
            </small>
            <select
              aria-label="Calorie goal"
              value={goal}
              onChange={(e) => save({ nutritionGoal: e.target.value })}
            >
              {Object.entries(goals).map(([name, value]) => (
                <option key={name} value={name}>
                  {name} {value > 0 ? "+" : ""}
                  {value || ""}
                </option>
              ))}
            </select>
          </div>
        </section>
        {edit === null ? (
          <section>
            <div className="food-row">
              <span className="eyebrow">Meals · {meals.length}</span>
              <button onClick={() => setEdit(-1)}>
                <Plus size={16} /> Add meal
              </button>
            </div>
            {meals.map((meal, i) => (
              <button key={i} className="meal" onClick={() => setEdit(i)}>
                <div className="food-row">
                  <strong>{meal.name}</strong>
                  <b>
                    {Math.round(totals(meal.items)[0])} kcal{" "}
                    <Pencil size={12} />
                  </b>
                </div>
                <small>
                  {meal.items
                    .map((item) => item.name + " " + item.grams + " g")
                    .join(" · ")}
                </small>
                <Macros items={meal.items} />
              </button>
            ))}
          </section>
        ) : (
          <Editor
            meal={meals[edit]}
            close={() => setEdit(null)}
            remove={() => commit(meals.filter((_, i) => i !== edit))}
            save={(meal) =>
              commit(
                edit < 0
                  ? [...meals, meal]
                  : meals.map((old, i) => (i === edit ? meal : old)),
              )
            }
          />
        )}
      </div>
      {weight && (
        <Sheet title="Weight" className="weight-sheet" onClose={() => setWeight(false)}>
          <WeightScreen data={data} save={save} />
        </Sheet>
      )}
    </div>
  );
}
