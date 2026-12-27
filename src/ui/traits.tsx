import { useState } from "react";
import { sourceLabel } from "../engine/house";
import { now, uid, type Character, type SkillPick } from "../model/character";
import { catalogSkills } from "../onboarding/guardrails";
import { rules } from "../rules/load";
import type { StatName } from "../rules/types";
import { NumberStepper, Overlay } from "./bits";

const STATS: StatName[] = ["Brawn", "Agility", "Mind"];

export function TraitStep({
  kind,
  character,
  onChange,
}: {
  kind: "advantages" | "disadvantages";
  character: Character;
  onChange: (character: Character) => void;
}) {
  const catalog = kind === "advantages" ? rules.advantages : rules.disadvantages;
  const selected = character[kind];
  const [query, setQuery] = useState("");
  const shown = catalog.filter((item) => `${item.name} ${item.summary}`.toLowerCase().includes(query.toLowerCase()));
  const toggle = (name: string) => {
    const exists = selected.some((item) => item.name === name);
    const next = exists
      ? selected.filter((item) => item.name !== name)
      : [...selected, { id: uid(), name, note: "" }];
    const updated: Character = { ...character, [kind]: next, updatedAt: now() };
    if (kind === "disadvantages" && name === "Normal" && exists) updated.normalStats = null;
    if (kind === "disadvantages" && name === "Normal" && !exists) {
      updated.normalStats = updated.normalStats ?? { Brawn: 1, Agility: 1, Mind: character.stats.Mind };
    }
    onChange(updated);
  };
  return (
    <div className="stack" data-issue-anchor={kind}>
      <p className="muted small">
        {selected.length} {kind}. They cost nothing, and the two lists have to be the same length.
      </p>
      <input type="search" value={query} placeholder={`Search ${kind}`} onChange={(event) => setQuery(event.target.value)} />
      {kind === "disadvantages" && character.disadvantages.some((item) => item.name === "Normal") ? (
        <div className="card stack">
          <h3>Normal form</h3>
          <p className="small muted">Brawn and Agility stay at 2 or less when the powers are off.</p>
          {STATS.map((stat) => (
            <div key={stat}>
              <p>{stat}</p>
              <NumberStepper
                label={`Normal ${stat}`}
                value={character.normalStats?.[stat] ?? 0}
                min={0}
                max={stat === "Mind" ? 5 : 2}
                onChange={(rank) =>
                  onChange({
                    ...character,
                    updatedAt: now(),
                    normalStats: {
                      Brawn: character.normalStats?.Brawn ?? 0,
                      Agility: character.normalStats?.Agility ?? 0,
                      Mind: character.normalStats?.Mind ?? 0,
                      [stat]: rank,
                    },
                  })
                }
              />
            </div>
          ))}
        </div>
      ) : null}
      {shown.map((item) => {
        const on = selected.some((entry) => entry.name === item.name);
        return (
          <button key={item.name} type="button" className="choice" aria-pressed={on} onClick={() => toggle(item.name)}>
            <strong>{item.name}</strong> <span className="badge">{sourceLabel(item.source)}</span>
            <p className="small">{item.summary}</p>
          </button>
        );
      })}
    </div>
  );
}

export function WeaknessStep({ character, onChange }: { character: Character; onChange: (character: Character) => void }) {
  return (
    <div className="stack" data-issue-anchor="weaknesses">
      <p className="muted small">A weakness refunds points. More than one is a Narrator call.</p>
      {character.weaknesses.map((weakness) => (
        <div key={weakness.id} className="card stack" data-issue-anchor={`weakness-${weakness.id}`}>
          <div className="row">
            <h3 className="grow">{weakness.name}</h3>
            <span className="badge brass">−{rules.weaknessByName.get(weakness.name)?.refund ?? 0}</span>
          </div>
          <p className="small muted">{rules.weaknessByName.get(weakness.name)?.summary}</p>
          <label className="field">
            What it reacts to
            <input
              type="text"
              value={weakness.sourceDetail}
              placeholder="electricity, darkness, sunlight…"
              onChange={(event) =>
                onChange({
                  ...character,
                  updatedAt: now(),
                  weaknesses: character.weaknesses.map((item) =>
                    item.id === weakness.id ? { ...item, sourceDetail: event.target.value } : item,
                  ),
                })
              }
            />
          </label>
          <button
            type="button"
            className="danger"
            onClick={() =>
              onChange({
                ...character,
                updatedAt: now(),
                weaknesses: character.weaknesses.filter((item) => item.id !== weakness.id),
              })
            }
          >
            Remove
          </button>
        </div>
      ))}
      {rules.weaknesses.map((weakness) => (
        <button
          key={weakness.name}
          type="button"
          className="choice"
          onClick={() =>
            onChange({
              ...character,
              updatedAt: now(),
              weaknesses: [...character.weaknesses, { id: uid(), name: weakness.name, sourceDetail: "" }],
            })
          }
        >
          <strong>{weakness.name}</strong>
          <span className="badge">refund {weakness.refund}</span>
          <p className="small">{weakness.summary}</p>
        </button>
      ))}
    </div>
  );
}

export function SkillStep({ character, onChange }: { character: Character; onChange: (character: Character) => void }) {
  const [adding, setAdding] = useState<"mental" | "physical" | null>(null);
  return (
    <div className="stack" data-issue-anchor="skills">
      <p className="muted small">
        Skills are free. Mental skill points start at Mind, physical skill points at Agility. Skillful adds 2 skill points
        per level, shared between the two. Age (Young) removes one. Unskilled halves each side.
      </p>
      {(["mental", "physical"] as const).map((category) => (
        <section key={category} className="stack" data-issue-anchor={category === "mental" ? "skills-mental" : "skills-physical"}>
          <h2 style={{ fontFamily: "var(--display)", fontWeight: 600 }}>{category === "mental" ? "Mental" : "Physical"}</h2>
          {character.skills[category].map((skill, index) => (
            <SkillCard
              key={`${skill.skill}-${index}`}
              category={category}
              skill={skill}
              anchor={`skill-${category}-${skill.skill}`}
              onChange={(next) => {
                const list = character.skills[category].map((item, i) => (i === index ? next : item));
                onChange({ ...character, updatedAt: now(), skills: { ...character.skills, [category]: list } });
              }}
              onRemove={() => {
                const list = character.skills[category].filter((_, i) => i !== index);
                onChange({ ...character, updatedAt: now(), skills: { ...character.skills, [category]: list } });
              }}
            />
          ))}
          <button type="button" className="ghost" onClick={() => setAdding(category)}>
            Add {category} skill
          </button>
        </section>
      ))}
      {adding ? (
        <Overlay title={adding === "mental" ? "Mental skill" : "Physical skill"} onClose={() => setAdding(null)}>
          <div className="stack">
            {catalogSkills(rules.skills[adding].skills, character.campaignSetting)
              .filter((name) => !character.skills[adding].some((skill) => skill.skill === name))
              .map((name) => (
                <button
                  key={name}
                  type="button"
                  className="choice"
                  onClick={() => {
                    const specialties = rules.skills[adding].skills[name];
                    const pick: SkillPick = { skill: name, slots: 1, specialties: specialties[0] ? [specialties[0]] : [] };
                    onChange({
                      ...character,
                      updatedAt: now(),
                      skills: { ...character.skills, [adding]: [...character.skills[adding], pick] },
                    });
                    setAdding(null);
                  }}
                >
                  <strong>{name}</strong>
                </button>
              ))}
          </div>
        </Overlay>
      ) : null}
    </div>
  );
}

function SkillCard({
  category,
  skill,
  anchor,
  onChange,
  onRemove,
}: {
  category: "mental" | "physical";
  skill: SkillPick;
  anchor: string;
  onChange: (skill: SkillPick) => void;
  onRemove: () => void;
}) {
  const specialties = rules.skills[category].skills[skill.skill] ?? [];
  const stat = category === "mental" ? "Mind" : "Agility";
  return (
    <article className="card stack" data-issue-anchor={anchor}>
      <div className="row">
        <h3 className="grow">{skill.skill}</h3>
        <span className="badge">{stat}</span>
      </div>
      <NumberStepper label={`${skill.skill} slots`} value={skill.slots} min={1} max={8} onChange={(slots) => onChange({ ...skill, slots })} />
      <div className="chips">
        {specialties.map((specialty) => {
          const on = skill.specialties.includes(specialty);
          return (
            <button
              key={specialty}
              type="button"
              aria-pressed={on}
              onClick={() =>
                onChange({
                  ...skill,
                  specialties: on ? skill.specialties.filter((item) => item !== specialty) : [...skill.specialties, specialty],
                })
              }
            >
              {specialty}
            </button>
          );
        })}
      </div>
      <button type="button" className="danger" onClick={onRemove}>
        Remove skill
      </button>
    </article>
  );
}
