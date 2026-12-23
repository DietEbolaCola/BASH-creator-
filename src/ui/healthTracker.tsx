import { useState } from "react";
import {
  adjustBarrier,
  adjustHealth,
  applyDamage,
  applyHealing,
  disableBarrier,
  enableBarrier,
  fullHeal,
  rechargeBarrier,
  setBarrierMax,
  setMaxHits,
  type Vitals,
} from "../engine/health";
import { now, type Character } from "../model/character";
import { barrierOf, currentHitsOf, maxHitsOf, suggestedBarrier, suggestedBarrierMax } from "../model/play";

export function vitalsOf(character: Character, derivedHits: number, maxHitsOverride?: number): Vitals {
  const maxHits = maxHitsOverride ?? maxHitsOf(character, derivedHits);
  const current = currentHitsOf(character, derivedHits);
  return {
    currentHits: Math.min(current, maxHits),
    maxHits,
    barrier: barrierOf(character),
  };
}

export function withVitals(character: Character, vitals: Vitals): Character {
  return {
    ...character,
    currentHits: vitals.currentHits,
    maxHits: vitals.maxHits,
    barrier: vitals.barrier,
    updatedAt: now(),
  };
}

export function HealthTracker({
  character,
  derivedHits,
  maxHitsOverride,
  onChange,
}: {
  character: Character;
  derivedHits: number;
  maxHitsOverride?: number;
  onChange: (character: Character) => void;
}) {
  const vitals = vitalsOf(character, derivedHits, maxHitsOverride);
  const [custom, setCustom] = useState("5");
  const [editingMax, setEditingMax] = useState(false);
  const amount = Math.max(0, Math.round(Number(custom) || 0));
  const ratio = vitals.maxHits > 0 ? Math.max(0, Math.min(1, vitals.currentHits / vitals.maxHits)) : 0;
  const barrierRatio =
    vitals.barrier.max > 0 ? Math.max(0, Math.min(1, vitals.barrier.current / vitals.barrier.max)) : 0;
  const suggestion = suggestedBarrier(character);

  const apply = (next: Vitals) => {
    const saved = withVitals(character, next);
    if (maxHitsOverride != null && next.maxHits === maxHitsOverride && character.maxHits != null) {
      saved.maxHits = character.maxHits;
    }
    onChange(saved);
  };

  return (
    <section className="card stack vitals">
      <div className="row">
        <h2 className="grow">Health (Hits)</h2>
        <button type="button" className="text-btn" onClick={() => setEditingMax((open) => !open)}>
          {editingMax ? "Done" : "Max"}
        </button>
      </div>
      <p className="vital-count">
        {vitals.currentHits} / {vitals.maxHits}
      </p>
      <div className="meter" role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={vitals.maxHits} aria-valuenow={vitals.currentHits}>
        <span className="meter-fill health" style={{ width: `${ratio * 100}%` }} />
      </div>
      {editingMax ? (
        <label className="field">
          Max Hits
          <input
            type="number"
            min={1}
            value={vitals.maxHits}
            onChange={(event) => apply(setMaxHits(vitals, Number(event.target.value) || 1))}
          />
        </label>
      ) : null}
      <div className="nudge-row">
        {[-10, -5, -1, 1, 5, 10].map((delta) => (
          <button key={delta} type="button" className="nudge" onClick={() => apply(adjustHealth(vitals, delta))}>
            {delta > 0 ? `+${delta}` : delta}
          </button>
        ))}
      </div>
      <div className="row">
        <input
          className="grow"
          type="number"
          min={0}
          value={custom}
          aria-label="Custom Hits amount"
          onChange={(event) => setCustom(event.target.value)}
        />
        <button type="button" className="ghost" onClick={() => apply(adjustHealth(vitals, -amount))}>
          − custom
        </button>
        <button type="button" className="ghost" onClick={() => apply(adjustHealth(vitals, amount))}>
          + custom
        </button>
      </div>
      <button type="button" className="primary" onClick={() => apply(fullHeal(vitals))}>
        Full Heal
      </button>

      {vitals.barrier.enabled ? (
        <div className="stack barrier-block">
          <div className="row">
            <h3 className="grow">{vitals.barrier.label?.trim() || "Barrier Health"}</h3>
            <button type="button" className="text-btn" onClick={() => apply(disableBarrier(vitals))}>
              Turn off
            </button>
          </div>
          <p className="vital-count barrier-count">
            {vitals.barrier.current} / {vitals.barrier.max}
          </p>
          <div
            className="meter"
            role="meter"
            aria-label="Barrier Health"
            aria-valuemin={0}
            aria-valuemax={vitals.barrier.max}
            aria-valuenow={vitals.barrier.current}
          >
            <span className="meter-fill barrier" style={{ width: `${barrierRatio * 100}%` }} />
          </div>
          <label className="field">
            Barrier Max
            <input
              type="number"
              min={0}
              value={vitals.barrier.max}
              onChange={(event) => apply(setBarrierMax(vitals, Number(event.target.value) || 0))}
            />
          </label>
          <div className="nudge-row">
            {[-10, -5, -1, 1, 5, 10].map((delta) => (
              <button key={`b-${delta}`} type="button" className="nudge" onClick={() => apply(adjustBarrier(vitals, delta))}>
                {delta > 0 ? `+${delta}` : delta}
              </button>
            ))}
          </div>
          <button type="button" className="ghost" onClick={() => apply(rechargeBarrier(vitals))}>
            Recharge Barrier
          </button>
          <button
            type="button"
            className="toggle card"
            aria-pressed={vitals.barrier.absorbFirst !== false}
            onClick={() =>
              apply({
                ...vitals,
                barrier: { ...vitals.barrier, absorbFirst: vitals.barrier.absorbFirst === false },
              })
            }
          >
            <span>
              <strong>Absorb damage with Barrier first</strong>
              <p className="small muted">Leftover damage carries over to Health. Healing still goes to Health unless you heal Barrier directly.</p>
            </span>
            <span className="switch" data-on={vitals.barrier.absorbFirst !== false ? "true" : "false"} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="ghost"
          onClick={() =>
            apply(
              enableBarrier(
                vitals,
                suggestion?.max ?? suggestedBarrierMax(character),
                suggestion?.label ?? "Barrier",
              ),
            )
          }
        >
          + Add Barrier
        </button>
      )}
    </section>
  );
}

export function applyRolledHealing(
  character: Character,
  derivedHits: number,
  amount: number,
  overheal: boolean,
  maxHitsOverride?: number,
): Character {
  const next = withVitals(
    character,
    applyHealing(vitalsOf(character, derivedHits, maxHitsOverride), amount, { overheal, target: "health" }),
  );
  if (maxHitsOverride != null && character.maxHits != null) next.maxHits = character.maxHits;
  return next;
}

export function applyRolledDamage(
  character: Character,
  derivedHits: number,
  amount: number,
  maxHitsOverride?: number,
): Character {
  const vitals = vitalsOf(character, derivedHits, maxHitsOverride);
  const next = withVitals(character, applyDamage(vitals, amount, vitals.barrier.absorbFirst !== false));
  if (maxHitsOverride != null && character.maxHits != null) next.maxHits = character.maxHits;
  return next;
}

export function applyBarrierDelta(
  character: Character,
  derivedHits: number,
  delta: number,
  maxHitsOverride?: number,
): Character {
  const next = withVitals(character, adjustBarrier(vitalsOf(character, derivedHits, maxHitsOverride), delta));
  if (maxHitsOverride != null && character.maxHits != null) next.maxHits = character.maxHits;
  return next;
}
