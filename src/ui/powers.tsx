import { useMemo, useState, type ReactNode } from "react";
import { catalogModifiers, catalogPowers, describePowerCost, powerBaseCost } from "../engine/evaluate";
import { sourceLabel } from "../engine/house";
import { useHouse } from "./houseContext";
import { blankPower, needsStatChoice, now, type Character, type EnhancementPick, type PowerInstance } from "../model/character";
import { allowedLevels } from "../rules/levels";
import { NEXARA_BLOCKED_POWERS } from "../onboarding/guardrails";
import { rules } from "../rules/load";
import type { ModifierDef, StatName } from "../rules/types";
import { NumberStepper, Overlay } from "./bits";

const STATS: StatName[] = ["Brawn", "Agility", "Mind"];

function replacePower(character: Character, id: string, next: PowerInstance | null): Character {
  const powers = character.powers.flatMap((power) => {
    if (power.id !== id) {
      if (next && power.sharesLimitationWith === id && next.sharesLimitationWith !== power.id) {
        return [{ ...power, sharesLimitationWith: null }];
      }
      return [power];
    }
    return next ? [next] : [];
  });
  if (!next) {
    return {
      ...character,
      updatedAt: now(),
      powers: powers.map((power) => (power.sharesLimitationWith === id ? { ...power, sharesLimitationWith: null } : power)),
    };
  }
  return { ...character, updatedAt: now(), powers };
}

export function PowersStep({ character, onChange }: { character: Character; onChange: (character: Character) => void }) {
  const { house } = useHouse();
  const [adding, setAdding] = useState(false);
  const [modFor, setModFor] = useState<{ id: string; kind: "extra" | "limit" } | null>(null);
  const [nestFor, setNestFor] = useState<string | null>(null);
  const powers = catalogPowers(rules, house).filter(
    (power) => character.campaignSetting !== "nexara" || !NEXARA_BLOCKED_POWERS.has(power.name),
  );

  return (
    <div className="stack" data-issue-anchor="powers">
      <p className="muted small">
        Cost is the level cost, plus enhancements, minus the single strongest limitation. Two 1-point powers can share one
        limitation and cost 1 together.
      </p>
      {character.powers.length === 0 ? <p className="empty">No powers yet.</p> : null}
      {character.powers.map((power) => (
        <PowerCard
          key={power.id}
          power={power}
          character={character}
          onChange={onChange}
          onExtras={() => setModFor({ id: power.id, kind: "extra" })}
          onLimits={() => setModFor({ id: power.id, kind: "limit" })}
          onNest={() => setNestFor(power.id)}
        />
      ))}
      <button type="button" className="primary" onClick={() => setAdding(true)}>
        Add a power
      </button>
      {adding ? (
        <PowerCatalog
          powers={powers}
          onClose={() => setAdding(false)}
          onPick={(name) => {
            const def = rules.powerByName.get(name);
            const level = def ? (allowedLevels(def.levels)?.[0] ?? 1) : 1;
            const chosen = allowedLevels(def?.levels ?? "1-5");
            const start = chosen?.includes(1) ? 1 : level;
            onChange({ ...character, updatedAt: now(), powers: [...character.powers, blankPower(name, start)] });
            setAdding(false);
          }}
        />
      ) : null}
      {modFor ? (
        <ModifierCatalog
          kind={modFor.kind}
          onClose={() => setModFor(null)}
          onPick={(def) => {
            const host = character.powers.find((power) => power.id === modFor.id);
            if (host) onChange(replacePower(character, modFor.id, addModifier(host, def, modFor.kind)));
            setModFor(null);
          }}
        />
      ) : null}
      {nestFor ? (
        <PowerCatalog
          powers={powers}
          title="Nested power"
          onClose={() => setNestFor(null)}
          onPick={(name) => {
            const host = character.powers.find((power) => power.id === nestFor);
            const def = rules.powerByName.get(name);
            const chosen = def ? allowedLevels(def.levels) : null;
            const level = chosen?.includes(1) ? 1 : (chosen?.[0] ?? 1);
            if (host) {
              onChange(
                replacePower(character, host.id, {
                  ...host,
                  nested: { mode: "linked", power: blankPower(name, level) },
                }),
              );
            }
            setNestFor(null);
          }}
        />
      ) : null}
    </div>
  );
}

function addModifier(power: PowerInstance, def: ModifierDef, kind: "extra" | "limit"): PowerInstance {
  if (kind === "limit") {
    return {
      ...power,
      limitations: [
        ...power.limitations,
        { name: def.name, reduction: def.name === "Custom" ? 1 : undefined },
      ],
    };
  }
  const pick: EnhancementPick = { name: def.name };
  if (def.cost.points_by_size) pick.size = Object.keys(def.cost.points_by_size)[0];
  if (def.cost.points_by_duration) pick.duration = Object.keys(def.cost.points_by_duration)[0];
  if (def.name === "Area (Ricochet)") pick.extraTargets = 1;
  if (def.name === "Custom") pick.points = 1;
  return { ...power, enhancements: [...power.enhancements, pick] };
}

function PowerCard({
  power,
  character,
  onChange,
  onExtras,
  onLimits,
  onNest,
}: {
  power: PowerInstance;
  character: Character;
  onChange: (character: Character) => void;
  onExtras: () => void;
  onLimits: () => void;
  onNest: () => void;
}) {
  const { house } = useHouse();
  const def = rules.powerByName.get(power.name);
  const levels = def ? allowedLevels(def.levels) : null;
  const update = (next: PowerInstance) => onChange(replacePower(character, power.id, next));
  const ownBase = def ? powerBaseCost(def, power.level, house) : null;
  const eligible = character.powers.filter((other) => {
    if (other.id === power.id) return false;
    const otherDef = rules.powerByName.get(other.name);
    const base = otherDef ? powerBaseCost(otherDef, other.level, house) : null;
    return base === 1;
  });
  return (
    <article className="card stack" data-issue-anchor={`power-${power.id}`}>
      <div className="row">
        <div className="grow">
          <h3>{power.name}</h3>
          <p className="small muted">{def?.summary}</p>
        </div>
        {def ? <span className="badge brass">{sourceLabel(def.source)}</span> : null}
      </div>
      <div className="row">
        {def ? <span className="badge">{def.category}</span> : null}
        {def ? <span className="badge">{describePowerCost(def, house)}</span> : null}
      </div>
      {levels ? (
        <div className="stepper" role="group" aria-label={`${power.name} level`}>
          <button
            type="button"
            aria-label={`Decrease ${power.name}`}
            disabled={levels.indexOf(power.level) <= 0}
            onClick={() => {
              const index = levels.indexOf(power.level);
              const value = levels[Math.max(0, index - 1)] ?? levels[0];
              const cap = def?.stylesPerLevel?.[String(value)];
              update({ ...power, level: value, styles: cap != null ? power.styles.slice(0, cap) : power.styles });
            }}
          >
            −
          </button>
          <span className="stat-value">{power.level}</span>
          <button
            type="button"
            aria-label={`Increase ${power.name}`}
            disabled={levels.includes(power.level) && levels.indexOf(power.level) >= levels.length - 1}
            onClick={() => {
              const index = levels.indexOf(power.level);
              const value = index < 0 ? levels[0] : levels[Math.min(levels.length - 1, index + 1)];
              const cap = def?.stylesPerLevel?.[String(value)];
              update({ ...power, level: value, styles: cap != null ? power.styles.slice(0, cap) : power.styles });
            }}
          >
            +
          </button>
        </div>
      ) : (
        <p className="muted">Fixed cost. Rank does not change it.</p>
      )}
      {power.name === "Special Attack" ? (
        <div className="stack">
          <p className="small muted">Split the level between to-hit and damage. The two numbers should add up to the level.</p>
          <NumberStepper
            label="To hit"
            value={power.toHit ?? 0}
            min={0}
            max={Math.max(power.level, power.toHit ?? 0)}
            onChange={(toHit) => update({ ...power, toHit })}
          />
          <NumberStepper
            label="Damage"
            value={power.damage ?? 0}
            min={0}
            max={Math.max(power.level, power.damage ?? 0)}
            onChange={(damage) => update({ ...power, damage })}
          />
        </div>
      ) : null}
      <label className="field">
        Note
        <textarea
          value={power.note}
          placeholder="Throwing blades, electricity, a condition…"
          onChange={(event) => update({ ...power, note: event.target.value })}
        />
      </label>
      {needsStatChoice(power.name) ? (
        <div className="chips" role="group" aria-label={`${power.name} stat`}>
          {STATS.map((stat) => (
            <button key={stat} type="button" aria-pressed={power.stat === stat} onClick={() => update({ ...power, stat })}>
              {stat}
            </button>
          ))}
        </div>
      ) : null}
      {def?.styles ? (
        <div className="stack">
          <p className="small muted">
            Styles{def.stylesPerLevel?.[String(power.level)] ? `: pick ${def.stylesPerLevel[String(power.level)]}` : ""}
          </p>
          <div className="chips">
            {Object.keys(def.styles).map((style) => {
              const on = power.styles.includes(style);
              return (
                <button
                  key={style}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    update({
                      ...power,
                      styles: on ? power.styles.filter((item) => item !== style) : [...power.styles, style],
                    })
                  }
                >
                  {style}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      <ModList
        title="Enhancements"
        rows={power.enhancements.map((item, index) => ({
          key: `${item.name}-${index}`,
          label: enhancementLabel(item),
          onRemove: () => update({ ...power, enhancements: power.enhancements.filter((_, i) => i !== index) }),
          editor: (
            <EnhancementEditor
              pick={item}
              onChange={(next) =>
                update({
                  ...power,
                  enhancements: power.enhancements.map((entry, i) => (i === index ? next : entry)),
                })
              }
            />
          ),
        }))}
        onAdd={onExtras}
        addLabel="Add enhancement"
      />
      <ModList
        title="Limitations"
        rows={power.limitations.map((item, index) => ({
          key: `${item.name}-${index}`,
          label: item.name === "Custom" ? `Custom −${item.reduction ?? 1}` : item.name,
          onRemove: () => update({ ...power, limitations: power.limitations.filter((_, i) => i !== index) }),
          editor: (
            <div className="stack">
              {item.name === "Custom" ? (
                <div className="chips">
                  {[1, 2].map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      aria-pressed={(item.reduction ?? 1) === amount}
                      onClick={() =>
                        update({
                          ...power,
                          limitations: power.limitations.map((entry, i) =>
                            i === index ? { ...entry, reduction: amount } : entry,
                          ),
                        })
                      }
                    >
                      −{amount}
                    </button>
                  ))}
                </div>
              ) : null}
              {item.name === "Custom" || item.note ? (
                <label className="field">
                  Note
                  <textarea
                    value={item.note ?? ""}
                    onChange={(event) =>
                      update({
                        ...power,
                        limitations: power.limitations.map((entry, i) =>
                          i === index ? { ...entry, note: event.target.value } : entry,
                        ),
                      })
                    }
                  />
                </label>
              ) : null}
            </div>
          ),
        }))}
        onAdd={onLimits}
        addLabel="Add limitation"
      />
      <p className="small muted">Only the strongest limitation reduces the cost. The others still describe the power.</p>
      {power.nested ? (
        <div className="card stack" data-issue-anchor={`power-${power.nested.power.id}`}>
          <p className="kicker">Nested</p>
          <h3>{power.nested.power.name}</h3>
          {(() => {
            const nestedDef = rules.powerByName.get(power.nested.power.name);
            const nestedLevels = nestedDef ? allowedLevels(nestedDef.levels) : null;
            if (!nestedLevels) return <p className="small muted">Fixed cost.</p>;
            const current = power.nested.power.level;
            return (
              <div className="stepper" role="group" aria-label={`${power.nested.power.name} level`}>
                <button
                  type="button"
                  aria-label={`Decrease ${power.nested.power.name}`}
                  disabled={nestedLevels.indexOf(current) <= 0}
                  onClick={() => {
                    const index = nestedLevels.indexOf(current);
                    const level = nestedLevels[Math.max(0, index - 1)] ?? nestedLevels[0];
                    update({ ...power, nested: { mode: power.nested!.mode, power: { ...power.nested!.power, level } } });
                  }}
                >
                  −
                </button>
                <span className="stat-value">{current}</span>
                <button
                  type="button"
                  aria-label={`Increase ${power.nested.power.name}`}
                  disabled={nestedLevels.includes(current) && nestedLevels.indexOf(current) >= nestedLevels.length - 1}
                  onClick={() => {
                    const index = nestedLevels.indexOf(current);
                    const level = index < 0 ? nestedLevels[0] : nestedLevels[Math.min(nestedLevels.length - 1, index + 1)];
                    update({ ...power, nested: { mode: power.nested!.mode, power: { ...power.nested!.power, level } } });
                  }}
                >
                  +
                </button>
              </div>
            );
          })()}
          <div className="chips">
            {(
              [
                ["linked", "Linked +2"],
                ["multi-same", "Multi +1"],
                ["multi-different", "Multi +2"],
                ["multi-suite", "Suite +1"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={power.nested?.mode === mode}
                onClick={() => update({ ...power, nested: { mode, power: power.nested!.power } })}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="small muted">
            {house.linkedNestedPowersFree
              ? "This nested power is free under the current house rule."
              : "This nested power is charged, book-style."}
          </p>
          <button type="button" className="danger" onClick={() => update({ ...power, nested: null })}>
            Remove nested power
          </button>
        </div>
      ) : (
        <button type="button" className="ghost" onClick={onNest}>
          Link or multi-power
        </button>
      )}
      {ownBase === 1 ? (
        <label className="field">
          Share a limitation with
          <select
            value={power.sharesLimitationWith ?? ""}
            onChange={(event) => {
              const otherId = event.target.value || null;
              onChange({
                ...character,
                updatedAt: now(),
                powers: character.powers.map((item) => {
                  if (item.id === power.id) return { ...item, sharesLimitationWith: otherId };
                  if (item.sharesLimitationWith === power.id && item.id !== otherId) {
                    return { ...item, sharesLimitationWith: null };
                  }
                  if (otherId && item.id === otherId) return { ...item, sharesLimitationWith: power.id };
                  return item;
                }),
              });
            }}
          >
            <option value="">No share</option>
            {eligible.map((other) => (
              <option key={other.id} value={other.id}>
                {other.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <button type="button" className="danger" onClick={() => onChange(replacePower(character, power.id, null))}>
        Remove power
      </button>
    </article>
  );
}

function enhancementLabel(pick: EnhancementPick): string {
  return [
    pick.name,
    pick.name === "Custom" && pick.points ? `${pick.points} pts` : "",
    pick.size,
    pick.duration,
    pick.extraTargets ? `${pick.extraTargets} extra` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function EnhancementEditor({ pick, onChange }: { pick: EnhancementPick; onChange: (pick: EnhancementPick) => void }) {
  const def = rules.enhancementByName.get(pick.name);
  if (!def) return null;
  if (def.cost.points_by_size) {
    return (
      <select value={pick.size ?? ""} onChange={(event) => onChange({ ...pick, size: event.target.value })}>
        {Object.keys(def.cost.points_by_size).map((size) => (
          <option key={size}>{size}</option>
        ))}
      </select>
    );
  }
  if (def.cost.points_by_duration) {
    return (
      <select value={pick.duration ?? ""} onChange={(event) => onChange({ ...pick, duration: event.target.value })}>
        {Object.keys(def.cost.points_by_duration).map((duration) => (
          <option key={duration}>{duration}</option>
        ))}
      </select>
    );
  }
  if (pick.name === "Area (Ricochet)") {
    return (
      <NumberStepper
        label="Extra ricochet targets"
        value={pick.extraTargets ?? 1}
        min={1}
        max={6}
        onChange={(extraTargets) => onChange({ ...pick, extraTargets })}
      />
    );
  }
  if (pick.name === "Custom") {
    return (
      <div className="stack">
        <NumberStepper
          label="Custom enhancement points"
          value={pick.points ?? 1}
          min={1}
          max={5}
          onChange={(points) => onChange({ ...pick, points })}
        />
        <label className="field">
          Note
          <textarea value={pick.note ?? ""} onChange={(event) => onChange({ ...pick, note: event.target.value })} />
        </label>
      </div>
    );
  }
  if (pick.note) {
    return (
      <label className="field">
        Note
        <textarea value={pick.note} onChange={(event) => onChange({ ...pick, note: event.target.value })} />
      </label>
    );
  }
  return null;
}

function ModList({
  title,
  rows,
  onAdd,
  addLabel,
}: {
  title: string;
  rows: { key: string; label: string; onRemove: () => void; editor: ReactNode }[];
  onAdd: () => void;
  addLabel: string;
}) {
  return (
    <div className="stack">
      <h3>{title}</h3>
      {rows.map((row) => (
        <div key={row.key} className="stack">
          <div className="row">
            <span className="grow">{row.label}</span>
            <button type="button" className="ghost" onClick={row.onRemove}>
              Remove
            </button>
          </div>
          {row.editor}
        </div>
      ))}
      <button type="button" className="ghost" onClick={onAdd}>
        {addLabel}
      </button>
    </div>
  );
}

function PowerCatalog({
  powers,
  onPick,
  onClose,
  title = "Add a power",
}: {
  powers: ReturnType<typeof catalogPowers>;
  onPick: (name: string) => void;
  onClose: () => void;
  title?: string;
}) {
  const { house } = useHouse();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const categories = useMemo(() => ["All", ...new Set(powers.map((power) => power.category))], [powers]);
  const shown = powers.filter((power) => {
    const hay = `${power.name} ${power.category} ${power.summary}`.toLowerCase();
    return (category === "All" || power.category === category) && hay.includes(query.toLowerCase());
  });
  return (
    <Overlay title={title} onClose={onClose}>
      <div className="stack">
        <input type="search" value={query} placeholder="Search powers" onChange={(event) => setQuery(event.target.value)} autoFocus />
        <div className="chips">
          {categories.map((item) => (
            <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>
              {item}
            </button>
          ))}
        </div>
        {shown.map((power) => (
          <button key={power.name} type="button" className="choice" onClick={() => onPick(power.name)}>
            <strong>{power.name}</strong>
            <span className="badge">{sourceLabel(power.source)}</span>
            <p className="small muted">
              {power.category} · {describePowerCost(power, house)}
            </p>
            <p className="small">{power.summary}</p>
          </button>
        ))}
      </div>
    </Overlay>
  );
}

function ModifierCatalog({
  kind,
  onPick,
  onClose,
}: {
  kind: "extra" | "limit";
  onPick: (def: ModifierDef) => void;
  onClose: () => void;
}) {
  const { house } = useHouse();
  const [query, setQuery] = useState("");
  const list = catalogModifiers(kind === "extra" ? rules.enhancements : rules.limitations, house).filter((item) =>
    `${item.name} ${item.summary}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Overlay title={kind === "extra" ? "Enhancement" : "Limitation"} onClose={onClose}>
      <div className="stack">
        <input type="search" value={query} placeholder="Search" onChange={(event) => setQuery(event.target.value)} autoFocus />
        {list.map((item) => (
          <button key={item.name} type="button" className="choice" onClick={() => onPick(item)}>
            <strong>{item.name}</strong>
            <span className="badge">{sourceLabel(item.source)}</span>
            <p className="small">{item.summary}</p>
          </button>
        ))}
      </div>
    </Overlay>
  );
}
