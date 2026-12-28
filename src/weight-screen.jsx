import React, { useState } from "react";
import { Pencil, Plus, Check, Trophy } from "lucide-react";
import { calorieEstimate, displayDate, weightStats } from "./weight";

function today() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
const kg = (value) =>
  Number.isFinite(value) ? Number(value.toFixed(2)) + " kg" : "—";

function Field({ label, value, onChange }) {
  return (
    <label>
      {label}
      <input
        required
        inputMode="decimal"
        pattern="[0-9]{1,3}([.,][0-9]{1,2})?"
        title="Enter a positive weight in kg with up to two decimal places"
        placeholder="0.0"
        value={value}
        onChange={(e) => {
          e.target.setCustomValidity(
            Number(e.target.value.replace(",", ".")) <= 0
              ? "Enter a weight above zero."
              : "",
          );
          onChange(e.target.value);
        }}
      />
    </label>
  );
}
const parseKg = (value) => Number(String(value).replace(",", "."));

function Calories({ current, target, remaining }) {
  const estimate = calorieEstimate(current, target, remaining);
  if (!estimate) return null;
  const { maintenance, intake, days, weekly } = estimate;
  const eta = new Date();
  eta.setDate(eta.getDate() + days);
  return (
    <section className="calorie-card">
      <span className="eyebrow">Daily calorie estimate</span>
      <div className="weight-line">
        <span>Maintenance</span>
        <strong>{maintenance.toLocaleString("en-US")} kcal</strong>
      </div>
      {days === 0 ? (
        <p>Goal reached · 0 days left</p>
      ) : target > current ? (
        <p>A calorie deficit doesn’t project weight gain.</p>
      ) : intake <= 0 ? (
        <p>Check your current weight.</p>
      ) : (
        <>
          <div className="weight-line">
            <span>500 deficit</span>
            <strong>{intake.toLocaleString("en-US")} kcal</strong>
          </div>
          <div className="weight-stats">
            <span>
              Weekly loss<b>≈ {kg(weekly)}</b>
            </span>
            <span>
              Time to goal
              <b>{days ? days + (days === 1 ? " day" : " days") : "—"}</b>
            </span>
            <span>
              Est. date<b>{days ? displayDate(eta) : "—"}</b>
            </span>
          </div>
          {target == null && (
            <p>Save your desired weight to see the timeline.</p>
          )}
        </>
      )}
    </section>
  );
}

export default function WeightScreen({ topbar, data, save }) {
  const { start, target, entries = {} } = data;
  const { days, current, change, remaining, progress } = weightStats(data);
  const [editedStart, setFrom] = useState(null);
  const from = editedStart ?? start ?? entries[days.at(-1)] ?? "";
  const [to, setTo] = useState(target ?? "");
  const [day, setDay] = useState(today);
  const [amount, setAmount] = useState(entries[day] ?? "");
  const configured = start != null;
  const dirty = parseKg(from) !== start || parseKg(to) !== target;
  function selectDay(date) {
    setDay(date);
    setAmount(entries[date] ?? "");
  }
  return (
    <div className="screen strength-screen weight-screen">
      {topbar}
      <section className="strength-hero">
        <span className="eyebrow">Body weight</span>
        <h2>{kg(current)}</h2>
        <p>
          {days.length
            ? "Latest weigh-in · " + displayDate(days[0])
            : configured
              ? "Starting weight"
              : "Set a goal or log your first weigh-in"}
        </p>
      </section>
      <div className="weight-content">
        <section>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save({ start: parseKg(from), target: parseKg(to) });
            }}
          >
            <div className="weight-fields">
              <Field
                label="Starting weight (kg)"
                value={from}
                onChange={setFrom}
              />
              <Field label="Desired weight (kg)" value={to} onChange={setTo} />
            </div>
            {dirty && (
              <button className="weight-action">
                <Check size={16} />
                Save goal
              </button>
            )}
          </form>
          <div className="weight-line">
            <span className="eyebrow">
              {remaining === 0 ? "Goal reached" : "Goal progress"}
            </span>
            <strong>
              {configured ? progress + "%" : "—"} <Trophy size={16} />
            </strong>
          </div>
          <div
            className="weight-track"
            role="progressbar"
            aria-label="Goal progress"
            aria-valuenow={configured ? progress : undefined}
          >
            <div style={{ width: (configured ? progress : 0) + "%" }} />
          </div>
          <div className="weight-stats">
            <span>
              Net change
              <b>
                {change > 0 ? "+" : ""}
                {kg(configured ? change : current - entries[days.at(-1)])}
              </b>
            </span>
            <span>
              To goal<b>{kg(remaining)}</b>
            </span>
            <span>
              Weigh-ins<b>{days.length}</b>
            </span>
          </div>
        </section>
        {topbar && <Calories current={current} target={target} remaining={remaining} />}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({ entries: { ...entries, [day]: parseKg(amount) } });
          }}
        >
          <div className="weight-fields">
            <label>
              Date
              <input
                type="date"
                required
                max={today()}
                value={day}
                onChange={(e) => selectDay(e.target.value)}
              />
            </label>
            <Field label="Weight (kg)" value={amount} onChange={setAmount} />
          </div>
          <button
            className="weight-action"
            disabled={entries[day] === parseKg(amount)}
          >
            {entries[day] ? (
              <>
                <Check size={16} />
                {entries[day] === parseKg(amount)
                  ? "Logged"
                  : "Update weigh-in"}
              </>
            ) : (
              <>
                <Plus size={16} />
                Log weight
              </>
            )}
          </button>
        </form>
        {days.length > 0 && (
          <section>
            <span className="eyebrow">Weight history</span>
            {days.map((date) => (
              <button
                key={date}
                className="weight-line"
                onClick={(e) => {
                  selectDay(date);
                  e.currentTarget
                    .closest(".weight-content")
                    .querySelector("input[type=date]")
                    .scrollIntoView({ block: "center" });
                }}
              >
                {displayDate(date)}
                <strong>
                  {kg(entries[date])} <Pencil size={13} />
                </strong>
              </button>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
