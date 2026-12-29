import React, { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Plus, Pencil } from "lucide-react";
import WeightScreen from "./weight-screen";
import { weightStats, displayDate, calorieEstimate } from "./weight";
import { dailyValues, mealKey, mealValues, parsePaste, saveDish, updateMealPart } from "./food";

const goals = {
  Maintenance: 0,
  Recomp: -200,
  "Slow cut": -300,
  Cut: -500,
  "Aggressive cut": -800,
  Bulk: 200,
};
const labels = ["Calories (kcal)", "Protein (g)", "Carbs (g)", "Fat (g)"];
const today = () => new Date().toLocaleDateString("sv-SE");

function Macros({ values }) {
  return (
    <div className="weight-stats">
      {["Protein", "Carbs", "Fat"].map((label, i) => (
        <span key={label}>{label}<b>{+values[i + 1].toFixed(1)} g</b></span>
      ))}
    </div>
  );
}

function Editor({ meal, library, save, close, remove, number, grouped }) {
  const [name, setName] = useState(meal?.name ?? "");
  const [values, setValues] = useState(() =>
    meal ? mealValues(meal).map(v => +v.toFixed(3)) : ["", "", "", ""]
  );
  const [paste, setPaste] = useState("");
  const [query, setQuery] = useState("");
  const [saveToLibrary, setSaveToLibrary] = useState(false);
  const existingDish = library.some(dish => mealKey(dish.name) === mealKey(name));
  const matches = library.filter(dish => mealKey(dish.name).includes(mealKey(query)));

  function fill(dish) {
    setName(dish.name);
    setValues(dish.values);
    setPaste("");
    setQuery("");
  }

  function submit(event) {
    event.preventDefault();
    save({ name: name.trim(), values: values.map(Number) }, saveToLibrary);
  }

  return (
    <form className="food-editor" onSubmit={submit}>
      <div className="food-row">
        <strong>{grouped ? (meal ? "Edit item in" : "Add to") + " Meal " + number : meal ? "Edit meal" : "New meal"}</strong>
        <button type="button" onClick={close}>Cancel</button>
      </div>
      {library.length > 0 && (
        <details>
          <summary>Saved meals · {library.length}</summary>
          <input type="search" placeholder="Search saved meals" value={query}
            onChange={event => setQuery(event.target.value)} />
          <div className="food-results">
            {matches.map(dish => (
              <button type="button" key={mealKey(dish.name)} onClick={event => {
                event.currentTarget.closest("details").open = false;
                fill(dish);
              }}>
                {dish.name} · {dish.values[0]} kcal
              </button>
            ))}
            {!matches.length && <small>No saved meals found</small>}
          </div>
        </details>
      )}
      <textarea aria-label="Paste meal totals" placeholder="Paste calories and macros from ChatGPT"
        value={paste} onChange={event => {
          const text = event.target.value;
          const dish = parsePaste(text);
          if (dish) fill({ ...dish, name: name || dish.name });
          else setPaste(text);
        }} />
      {paste.trim() && <small role="status">Couldn’t read all four totals. Check or enter the values below to log this meal.</small>}
      <input aria-label="Meal name" placeholder={saveToLibrary ? "Meal name (required)" : "Meal name (optional)"}
        required={saveToLibrary} pattern={saveToLibrary ? String.raw`.*\S.*` : undefined} value={name}
        onChange={event => setName(event.target.value)} />
      <div className="weight-fields">
        {labels.map((label, i) => (
          <label key={label}>{label}
            <input required type="number" min="0" step="any" inputMode="decimal"
              value={values[i]} onChange={event => setValues(values.map((v, j) =>
                i === j ? event.target.value : v
              ))} />
          </label>
        ))}
      </div>
      <label className="save-dish">
        <input type="checkbox" checked={saveToLibrary}
          onChange={event => setSaveToLibrary(event.target.checked)} />
        {existingDish ? "Update in Saved meals" : "Add to Saved meals"}
      </label>
      <button className="weight-action" type="submit">
        {meal ? "Save changes" : grouped ? "Add to Meal " + number : "Log meal"}
      </button>
      {meal && <button type="button" onClick={() => {
        if (confirm("Delete this diary entry?")) remove();
      }}>{grouped ? "Remove item" : "Delete meal"}</button>}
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
  const selected = meals[edit?.index];
  const values = dailyValues(meals);
  const kcal = Math.round(values[0]);
  const library = data.savedMeals ?? [];
  const { current } = weightStats(data);
  const maintenance = calorieEstimate(current)?.maintenance;
  const goal = data.nutritionGoal ?? "Maintenance";
  const target = maintenance + goals[goal];
  function move(offset) {
    const date = new Date(day + "T12:00:00");
    date.setDate(date.getDate() + offset);
    setDay(date.toLocaleDateString("sv-SE"));
  }
  function commit(next, savedMeals = library) {
    save({ savedMeals, meals: { ...data.meals, [day]: next } });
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
          <Macros values={values} />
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
          <>
            <div className="food-row meal-heading">
              <span className="eyebrow">Meals · {meals.length}</span>
              <button onClick={() => setEdit({ index: meals.length, part: 0 })}>
                <Plus size={16} /> Add meal
              </button>
            </div>
            {meals.map((meal, index) => {
              const parts = meal.parts ?? [meal];
              const totals = mealValues(meal);
              return (
                <section key={index} className="meal">
                  <div className="food-row">
                    <span className="eyebrow">Meal {index + 1}</span>
                    <b>{Math.round(totals[0])} kcal</b>
                  </div>
                  {parts.map((dish, part) => (
                    <button key={part} className="food-row meal-part" onClick={() => setEdit({ index, part })}>
                      <strong>{dish.name || "Item " + (part + 1)}</strong>
                      {parts.length > 1 && <span>{Math.round(mealValues(dish)[0])} kcal</span>}
                      <Pencil size={14} />
                    </button>
                  ))}
                  <Macros values={totals} />
                  <div className="food-row">
                    <button onClick={() => setEdit({ index, part: parts.length })}>
                      <Plus size={16} /> Add to meal
                    </button>
                  </div>
                </section>
              );
            })}
          </>
        ) : (
          <Editor
            meal={selected?.parts ? selected.parts[edit.part] : edit.part === 0 ? selected : undefined}
            number={edit.index + 1}
            grouped={Boolean(selected?.parts || edit.part > 0)}
            library={library}
            close={() => setEdit(null)}
            remove={() => commit(updateMealPart(meals, edit, null))}
            save={(meal, saveToLibrary) =>
              commit(
                updateMealPart(meals, edit, meal),
                saveToLibrary ? saveDish(library, meal) : library,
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
