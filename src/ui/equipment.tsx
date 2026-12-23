import { useState } from "react";
import {
  ROLL_TARGET_CHOICES,
  blankEffect,
  blankInventoryItem,
  effectSummary,
  equipmentOf,
  withEquipment,
  type GearEffect,
  type InventoryItem,
  type InventoryKind,
} from "../model/equipment";
import { now, type Character } from "../model/character";
import { Overlay } from "./bits";

function patchEquipment(character: Character, equipment: InventoryItem[]): Character {
  return { ...withEquipment(character, equipment), updatedAt: now() };
}

export function EquipmentInventory({
  character,
  onChange,
}: {
  character: Character;
  onChange: (character: Character) => void;
}) {
  const equipment = equipmentOf(character);
  const gear = equipment.filter((item) => item.kind === "gear");
  const artifacts = equipment.filter((item) => item.kind === "artifact");

  return (
    <div className="stack">
      <p className="small muted">Campaign inventory · 0 CP. Only equipped items affect rolls by default.</p>
      <InventorySection
        title="Gear"
        empty="No custom gear yet."
        addLabel="Add gear"
        kind="gear"
        items={gear}
        character={character}
        onChange={onChange}
      />
      <InventorySection
        title="Artifacts"
        empty="No artifacts yet."
        addLabel="Add artifact"
        kind="artifact"
        items={artifacts}
        character={character}
        onChange={onChange}
      />
    </div>
  );
}

function InventorySection({
  title,
  empty,
  addLabel,
  kind,
  items,
  character,
  onChange,
}: {
  title: string;
  empty: string;
  addLabel: string;
  kind: InventoryKind;
  items: InventoryItem[];
  character: Character;
  onChange: (character: Character) => void;
}) {
  const equipment = equipmentOf(character);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [creating, setCreating] = useState(false);

  const save = (item: InventoryItem) => {
    const exists = equipment.some((row) => row.id === item.id);
    const next = exists ? equipment.map((row) => (row.id === item.id ? item : row)) : [...equipment, item];
    onChange(patchEquipment(character, next));
    setEditing(null);
    setCreating(false);
  };

  return (
    <section className="stack">
      <h3>{title}</h3>
      {items.length === 0 ? <p className="muted">{empty}</p> : null}
      {items.map((item) => (
        <article key={item.id} className="card stack">
          <div className="row">
            <strong className="grow">{item.name.trim() || (kind === "artifact" ? "Unnamed artifact" : "Unnamed gear")}</strong>
            <span className="badge">{item.equipped ? "Equipped" : "Packed"}</span>
          </div>
          {item.effects.map((effect) => (
            <p key={effect.id} className="small muted">
              {effectSummary(effect)}
            </p>
          ))}
          {item.notes.trim() ? <p className="small">{item.notes}</p> : null}
          <label className="toggle card">
            <span>
              <strong>Equipped</strong>
              <p className="small muted">Equipped items start active on matching rolls.</p>
            </span>
            <input
              type="checkbox"
              checked={item.equipped}
              aria-label={`Equip ${item.name.trim() || title}`}
              onChange={() =>
                onChange(
                  patchEquipment(
                    character,
                    equipment.map((row) => (row.id === item.id ? { ...row, equipped: !row.equipped } : row)),
                  ),
                )
              }
            />
          </label>
          <button type="button" className="ghost" onClick={() => setEditing(item)}>
            Edit
          </button>
        </article>
      ))}
      <button type="button" className="primary" onClick={() => setCreating(true)}>
        {addLabel}
      </button>
      {creating || editing ? (
        <ItemForm
          character={character}
          item={editing ?? blankInventoryItem(kind)}
          onCancel={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSave={save}
          onDelete={
            editing
              ? () => {
                  onChange(patchEquipment(character, equipment.filter((row) => row.id !== editing.id)));
                  setEditing(null);
                }
              : undefined
          }
        />
      ) : null}
    </section>
  );
}

function ItemForm({
  character,
  item,
  onSave,
  onCancel,
  onDelete,
}: {
  character: Character;
  item: InventoryItem;
  onSave: (item: InventoryItem) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState(item);
  const set = (partial: Partial<InventoryItem>) => setDraft({ ...draft, ...partial });
  const noun = draft.kind === "artifact" ? "artifact" : "gear";
  const extraTargets = [
    ...character.powers.flatMap((power) => [
      { id: `power-${power.id}`, label: power.name },
      ...(power.nested ? [{ id: `power-${power.nested.power.id}`, label: `Nested ${power.nested.power.name}` }] : []),
    ]),
    ...character.skills.mental.map((skill) => ({ id: `skill-mental-${skill.skill}`, label: skill.skill })),
    ...character.skills.physical.map((skill) => ({ id: `skill-physical-${skill.skill}`, label: skill.skill })),
  ];

  return (
    <Overlay title={item.name.trim() ? `Edit ${noun}` : `New ${noun}`} onClose={onCancel}>
      <div className="stack">
        <label className="field">
          Name
          <input
            type="text"
            value={draft.name}
            placeholder={draft.kind === "artifact" ? "e.g. Starblade" : "e.g. Practice Helm"}
            onChange={(event) => set({ name: event.target.value })}
          />
        </label>
        <label className="toggle card">
          <span>
            <strong>Equipped</strong>
            <p className="small muted">Equipped items start active in the Roll Calculator.</p>
          </span>
          <input
            type="checkbox"
            checked={draft.equipped}
            onChange={() => set({ equipped: !draft.equipped })}
          />
        </label>
        <h3>Effects</h3>
        {draft.effects.map((effect, index) => (
          <EffectEditor
            key={effect.id}
            effect={effect}
            extraTargets={extraTargets}
            onChange={(next) => set({ effects: draft.effects.map((row, i) => (i === index ? next : row)) })}
            onRemove={() => set({ effects: draft.effects.filter((_, i) => i !== index) })}
          />
        ))}
        <button type="button" className="ghost" onClick={() => set({ effects: [...draft.effects, blankEffect()] })}>
          Add effect
        </button>
        <label className="field">
          Notes
          <textarea value={draft.notes} onChange={(event) => set({ notes: event.target.value })} />
        </label>
        <button type="button" className="primary" onClick={() => onSave(draft)}>
          Save {noun}
        </button>
        {onDelete ? (
          <button type="button" className="danger" onClick={onDelete}>
            Delete {noun}
          </button>
        ) : null}
      </div>
    </Overlay>
  );
}

function EffectEditor({
  effect,
  extraTargets,
  onChange,
  onRemove,
}: {
  effect: GearEffect;
  extraTargets: { id: string; label: string }[];
  onChange: (effect: GearEffect) => void;
  onRemove: () => void;
}) {
  const choices = [...ROLL_TARGET_CHOICES, ...extraTargets];
  const all = effect.targets.includes("all") || effect.targets.length === 0;
  const toggleTarget = (id: string) => {
    if (id === "all") {
      onChange({ ...effect, targets: ["all"] });
      return;
    }
    const withoutAll = effect.targets.filter((target) => target !== "all");
    const next = withoutAll.includes(id) ? withoutAll.filter((target) => target !== id) : [...withoutAll, id];
    onChange({ ...effect, targets: next.length ? next : ["all"] });
  };

  return (
    <article className="card stack">
      <p className="small muted">Target rolls</p>
      <div className="chips">
        {choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            aria-pressed={choice.id === "all" ? all : !all && effect.targets.includes(choice.id)}
            onClick={() => toggleTarget(choice.id)}
          >
            {choice.label}
          </button>
        ))}
      </div>
      <label className="field">
        Bonus dice
        <input
          type="number"
          min={0}
          max={10}
          value={effect.bonusDiceCount}
          onChange={(event) => onChange({ ...effect, bonusDiceCount: Math.max(0, Math.round(Number(event.target.value) || 0)) })}
        />
      </label>
      <label className="toggle card">
        <span>
          <strong>Bonus dice explode</strong>
          <p className="small muted">Pairs explode on doubles. A single leftover die explodes on 6.</p>
        </span>
        <input
          type="checkbox"
          checked={effect.bonusDiceExplode}
          onChange={() => onChange({ ...effect, bonusDiceExplode: !effect.bonusDiceExplode })}
        />
      </label>
      <SignedField label="Dice modifier" value={effect.diceMod} onChange={(diceMod) => onChange({ ...effect, diceMod })} />
      <SignedField
        label="Multiplier modifier"
        value={effect.multiplierMod}
        onChange={(multiplierMod) => onChange({ ...effect, multiplierMod })}
      />
      <SignedField label="Result modifier" value={effect.resultMod} onChange={(resultMod) => onChange({ ...effect, resultMod })} />
      <button type="button" className="ghost" onClick={onRemove}>
        Remove effect
      </button>
    </article>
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
