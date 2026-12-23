import { useState } from "react";
import {
  allCharacterPowers,
  blankCondition,
  blankStatEffect,
  conditionSummary,
  conditionsOf,
  patchConditions,
  suggestBoostToggle,
  toggleCondition,
  unlinkedBoostPowers,
  clearAllConditions,
} from "../model/conditions";
import {
  type Character,
  type ConditionEffect,
  type ConditionToggle,
  type DerivedConditionTarget,
  type RollConditionTarget,
} from "../model/character";
import type { StatName } from "../rules/types";
import { Overlay } from "./bits";

const STATS: StatName[] = ["Brawn", "Agility", "Mind"];
const DERIVED: { id: DerivedConditionTarget; label: string }[] = [
  { id: "priority", label: "Priority" },
  { id: "defence", label: "Defence" },
  { id: "mental_defence", label: "Mental Defence" },
  { id: "soak", label: "Soak" },
  { id: "hits", label: "Hits max" },
];
const ROLLS: { id: RollConditionTarget; label: string }[] = [
  { id: "diceMod", label: "Dice mod" },
  { id: "multiplierMod", label: "Multiplier mod" },
  { id: "resultMod", label: "Result mod" },
];

export function ConditionPanel({
  character,
  onChange,
  compact = false,
}: {
  character: Character;
  onChange: (character: Character) => void;
  compact?: boolean;
}) {
  const conditions = conditionsOf(character);
  const suggestions = unlinkedBoostPowers(character);
  const [editing, setEditing] = useState<ConditionToggle | null>(null);
  const [creating, setCreating] = useState(false);
  const anyOn = conditions.some((item) => item.active);

  const save = (toggle: ConditionToggle) => {
    const exists = conditions.some((item) => item.id === toggle.id);
    const next = exists ? conditions.map((item) => (item.id === toggle.id ? toggle : item)) : [...conditions, toggle];
    onChange(patchConditions(character, next));
    setEditing(null);
    setCreating(false);
  };

  return (
    <section className={`card stack conditions-panel${anyOn ? " conditions-live" : ""}`}>
      <div className="row">
        <h2 className="grow">Conditions</h2>
        {anyOn ? (
          <button type="button" className="text-btn" onClick={() => onChange(clearAllConditions(character))}>
            Clear all
          </button>
        ) : null}
      </div>
      <p className="small muted">
        Play-state switches. They change the sheet and rolls while they are on, and they do not change the point cost.
      </p>
      {suggestions.map((power) => (
        <button
          key={power.id}
          type="button"
          className="ghost"
          onClick={() => onChange(patchConditions(character, [...conditions, suggestBoostToggle(power)]))}
        >
          Create toggle for Boost {power.stat || "stat"} {power.level}
        </button>
      ))}
      {conditions.length === 0 && suggestions.length === 0 ? <p className="muted">No condition toggles yet.</p> : null}
      {conditions.map((toggle) => (
        <div key={toggle.id} className="stack">
          <button
            type="button"
            className="toggle card condition-switch"
            aria-pressed={toggle.active}
            onClick={() => onChange(toggleCondition(character, toggle.id))}
          >
            <span>
              <strong>{toggle.name.trim() || "Condition"}</strong>
              <p className="small muted">{conditionSummary(toggle, character)}</p>
              {toggle.notes?.trim() ? <p className="small">{toggle.notes}</p> : null}
              {toggle.group?.trim() ? <p className="small muted">Group: {toggle.group}</p> : null}
            </span>
            <span className="switch" data-on={toggle.active ? "true" : "false"} />
          </button>
          {compact ? null : (
            <button type="button" className="ghost" onClick={() => setEditing(toggle)}>
              Edit {toggle.name.trim() || "condition"}
            </button>
          )}
        </div>
      ))}
      {compact ? null : (
        <button type="button" className="primary" onClick={() => setCreating(true)}>
          Add condition
        </button>
      )}
      {creating || editing ? (
        <ConditionForm
          character={character}
          toggle={editing ?? blankCondition()}
          onCancel={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSave={save}
          onDelete={
            editing
              ? () => {
                  onChange(patchConditions(character, conditions.filter((item) => item.id !== editing.id)));
                  setEditing(null);
                }
              : undefined
          }
        />
      ) : null}
    </section>
  );
}

export function LinkedConditionToggles({
  character,
  powerId,
  onChange,
}: {
  character: Character;
  powerId: string;
  onChange: (character: Character) => void;
}) {
  const linked = conditionsOf(character).filter((item) => item.powerId === powerId);
  if (linked.length === 0) return null;
  return (
    <div className="stack">
      {linked.map((toggle) => (
        <button
          key={toggle.id}
          type="button"
          className="toggle card condition-switch"
          aria-pressed={toggle.active}
          onClick={() => onChange(toggleCondition(character, toggle.id))}
        >
          <span>
            <strong>{toggle.name.trim() || "Condition"}</strong>
            <p className="small muted">{conditionSummary(toggle, character)}</p>
          </span>
          <span className="switch" data-on={toggle.active ? "true" : "false"} />
        </button>
      ))}
    </div>
  );
}

function ConditionForm({
  character,
  toggle,
  onSave,
  onCancel,
  onDelete,
}: {
  character: Character;
  toggle: ConditionToggle;
  onSave: (toggle: ConditionToggle) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState(toggle);
  const powers = allCharacterPowers(character);
  const set = (partial: Partial<ConditionToggle>) => setDraft({ ...draft, ...partial });
  const setEffect = (index: number, effect: ConditionEffect) => {
    set({ effects: draft.effects.map((item, i) => (i === index ? effect : item)) });
  };

  return (
    <Overlay title={toggle.name.trim() ? "Edit condition" : "New condition"} onClose={onCancel}>
      <div className="stack">
        <label className="field">
          Name
          <input
            type="text"
            value={draft.name}
            placeholder="e.g. Rage form"
            onChange={(event) => set({ name: event.target.value })}
          />
        </label>
        <label className="field">
          When it applies
          <input
            type="text"
            value={draft.notes ?? ""}
            placeholder="e.g. while flying"
            onChange={(event) => set({ notes: event.target.value })}
          />
        </label>
        <label className="field">
          Exclusive group
          <input
            type="text"
            value={draft.group ?? ""}
            placeholder="Optional. Same group turns the others off."
            onChange={(event) => set({ group: event.target.value })}
          />
        </label>
        <label className="field">
          Linked power
          <select
            value={draft.powerId ?? ""}
            onChange={(event) => set({ powerId: event.target.value || undefined })}
          >
            <option value="">None</option>
            {powers.map((power) => (
              <option key={power.id} value={power.id}>
                {power.name}
                {power.stat ? ` · ${power.stat}` : ""} {power.level}
              </option>
            ))}
          </select>
        </label>
        <h3>Effects</h3>
        {draft.effects.map((effect, index) => (
          <article key={`${draft.id}-effect-${index}`} className="card stack">
            <EffectEditor
              character={character}
              effect={effect}
              onChange={(next) => setEffect(index, next)}
            />
            <button
              type="button"
              className="ghost"
              onClick={() => set({ effects: draft.effects.filter((_, i) => i !== index) })}
            >
              Remove effect
            </button>
          </article>
        ))}
        <div className="chips">
          <button type="button" onClick={() => set({ effects: [...draft.effects, blankStatEffect()] })}>
            Stat
          </button>
          <button
            type="button"
            onClick={() =>
              set({
                effects: [...draft.effects, { kind: "derived", target: "defence", mode: "add", value: 1 }],
              })
            }
          >
            Combat
          </button>
          <button
            type="button"
            onClick={() =>
              set({
                effects: [
                  ...draft.effects,
                  { kind: "power", powerId: powers[0]?.id ?? "", mode: "add", value: 1 },
                ],
              })
            }
          >
            Power
          </button>
          <button
            type="button"
            onClick={() => set({ effects: [...draft.effects, { kind: "roll", target: "resultMod", value: 1 }] })}
          >
            Roll
          </button>
        </div>
        <button type="button" className="primary" onClick={() => onSave({ ...draft, name: draft.name.trim() || "Condition" })}>
          Save condition
        </button>
        {onDelete ? (
          <button type="button" className="danger" onClick={onDelete}>
            Delete condition
          </button>
        ) : null}
      </div>
    </Overlay>
  );
}

function EffectEditor({
  character,
  effect,
  onChange,
}: {
  character: Character;
  effect: ConditionEffect;
  onChange: (effect: ConditionEffect) => void;
}) {
  const powers = allCharacterPowers(character);
  if (effect.kind === "stat") {
    return (
      <>
        <label className="field">
          Stat
          <select value={effect.target} onChange={(event) => onChange({ ...effect, target: event.target.value as StatName })}>
            {STATS.map((stat) => (
              <option key={stat}>{stat}</option>
            ))}
          </select>
        </label>
        <ModeAndValue
          mode={effect.mode}
          value={effect.value}
          onMode={(mode) => onChange({ ...effect, mode })}
          onValue={(value) => onChange({ ...effect, value })}
        />
      </>
    );
  }
  if (effect.kind === "derived") {
    return (
      <>
        <label className="field">
          Combat value
          <select
            value={effect.target}
            onChange={(event) => onChange({ ...effect, target: event.target.value as DerivedConditionTarget })}
          >
            {DERIVED.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <ModeAndValue
          mode={effect.mode}
          value={effect.value}
          onMode={(mode) => onChange({ ...effect, mode })}
          onValue={(value) => onChange({ ...effect, value })}
        />
      </>
    );
  }
  if (effect.kind === "power") {
    return (
      <>
        <label className="field">
          Power
          <select value={effect.powerId} onChange={(event) => onChange({ ...effect, powerId: event.target.value })}>
            <option value="">Choose a power</option>
            {powers.map((power) => (
              <option key={power.id} value={power.id}>
                {power.name} {power.level}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Change
          <select
            value={effect.mode}
            onChange={(event) =>
              onChange({
                ...effect,
                mode: event.target.value as "add" | "set" | "unavailable",
              })
            }
          >
            <option value="add">Add levels</option>
            <option value="set">Set level</option>
            <option value="unavailable">Unavailable while on</option>
          </select>
        </label>
        {effect.mode === "unavailable" ? null : (
          <SignedField
            label={effect.mode === "set" ? "Level" : "Levels"}
            value={effect.value ?? 0}
            onChange={(value) => onChange({ ...effect, value })}
          />
        )}
      </>
    );
  }
  return (
    <>
      <label className="field">
        Roll modifier
        <select
          value={effect.target}
          onChange={(event) => onChange({ ...effect, target: event.target.value as RollConditionTarget })}
        >
          {ROLLS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <SignedField label="Amount" value={effect.value} onChange={(value) => onChange({ ...effect, value })} />
    </>
  );
}

function ModeAndValue({
  mode,
  value,
  onMode,
  onValue,
}: {
  mode: "add" | "set";
  value: number;
  onMode: (mode: "add" | "set") => void;
  onValue: (value: number) => void;
}) {
  return (
    <>
      <label className="field">
        Mode
        <select value={mode} onChange={(event) => onMode(event.target.value === "set" ? "set" : "add")}>
          <option value="add">Add</option>
          <option value="set">Set to</option>
        </select>
      </label>
      <SignedField label={mode === "set" ? "Value" : "Amount"} value={value} onChange={onValue} />
    </>
  );
}

function SignedField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <div>
      <p>{label}</p>
      <div className="stepper" role="group" aria-label={label}>
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => onChange(value - 1)}>
          −
        </button>
        <span className="stat-value">{value}</span>
        <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
