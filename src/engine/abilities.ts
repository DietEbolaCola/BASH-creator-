import type { Evaluation, PowerLine, SkillLine } from "./evaluate";
import type { PlayState } from "./conditions";
import type { Character } from "../model/character";
import type { DerivedStats, StatName } from "../rules/types";

export type RollTarget = {
  id: string;
  label: string;
  multiplier: number;
  resultBonus: number;
  detail: string;
};

function walkPowers(lines: PowerLine[], visit: (line: PowerLine) => void) {
  for (const line of lines) {
    visit(line);
    if (line.child) walkPowers([line.child], visit);
  }
}

function heightenedBonus(powerLines: PowerLine[], stat: StatName, unavailable: Set<string>): number {
  let bonus = 0;
  walkPowers(powerLines, (line) => {
    if (unavailable.has(line.id)) return;
    if (line.name === "Heightened" && line.stat === stat) bonus += 3;
  });
  return bonus;
}

function growingBonus(powerLines: PowerLine[], unavailable: Set<string>): number {
  let bonus = 0;
  walkPowers(powerLines, (line) => {
    if (unavailable.has(line.id)) return;
    if (line.name === "Growing") bonus += line.level * 5;
  });
  return bonus;
}

export function statResultBonus(evaluation: Evaluation, stat: StatName, play?: PlayState): number {
  const powerLines = play?.powerLines ?? evaluation.powerLines;
  const unavailable = new Set(play?.unavailablePowerIds ?? []);
  return heightenedBonus(powerLines, stat, unavailable) + (stat === "Brawn" ? growingBonus(powerLines, unavailable) : 0);
}

export function sheetRollTargets(character: Character, evaluation: Evaluation, play?: PlayState): {
  stats: RollTarget[];
  combat: RollTarget[];
  powers: RollTarget[];
  skills: RollTarget[];
} {
  const statsNow = play?.stats ?? character.stats;
  const derived: DerivedStats = play?.derived.withPowers ?? evaluation.derived.withPowers;
  const powerLines = play?.powerLines ?? evaluation.powerLines;
  const skillLines: SkillLine[] = play?.skillLines ?? evaluation.skillLines;
  const unavailable = new Set(play?.unavailablePowerIds ?? []);

  const stats: RollTarget[] = evaluation.statLines.map((stat) => {
    const rank = statsNow[stat.name];
    const shifted = play?.statsAdjusted[stat.name] ? ` · ${stat.rank} → ${rank}` : "";
    return {
      id: `stat-${stat.name}`,
      label: stat.name,
      multiplier: rank,
      resultBonus: statResultBonus(evaluation, stat.name, play),
      detail: `${stat.name} · x${rank}${shifted}`,
    };
  });

  const combat: RollTarget[] = [
    {
      id: "combat-melee",
      label: "Melee Attack",
      multiplier: statsNow.Brawn,
      resultBonus: statResultBonus(evaluation, "Brawn", play),
      detail: `Melee Attack · Brawn x${statsNow.Brawn}`,
    },
    {
      id: "combat-ranged",
      label: "Ranged Attack",
      multiplier: statsNow.Agility,
      resultBonus: statResultBonus(evaluation, "Agility", play),
      detail: `Ranged Attack · Agility x${statsNow.Agility}`,
    },
    {
      id: "combat-defence",
      label: "Defence",
      multiplier: derived.defence,
      resultBonus: 0,
      detail: `Defence · x${derived.defence}`,
    },
    {
      id: "combat-mental",
      label: "Mental Defence",
      multiplier: derived.mental_defence,
      resultBonus: 0,
      detail: `Mental Defence · x${derived.mental_defence}`,
    },
    {
      id: "combat-soak",
      label: "Soak",
      multiplier: derived.soak,
      resultBonus: 0,
      detail: `Soak · x${derived.soak}`,
    },
    {
      id: "combat-mind-soak",
      label: "Mind Soak",
      multiplier: statsNow.Mind,
      resultBonus: statResultBonus(evaluation, "Mind", play),
      detail: `Mind Soak · Mind x${statsNow.Mind}`,
    },
    {
      id: "combat-priority",
      label: "Priority",
      multiplier: derived.priority,
      resultBonus: 0,
      detail: `Priority · x${derived.priority}`,
    },
  ];

  const powers: RollTarget[] = [];
  walkPowers(powerLines, (line) => {
    const rank = line.fixed ? 1 : line.level;
    const blocked = unavailable.has(line.id);
    powers.push({
      id: `power-${line.id}`,
      label: line.fixed ? line.name : `${line.name} ${line.level}`,
      multiplier: blocked ? 0 : rank,
      resultBonus: 0,
      detail: blocked ? "unavailable" : line.fixed ? "fixed · x1" : `x${line.level}`,
    });
    if (line.toHit != null) {
      powers.push({
        id: `power-${line.id}-tohit`,
        label: `${line.name} to-hit`,
        multiplier: blocked ? 0 : line.toHit,
        resultBonus: 0,
        detail: blocked ? "unavailable" : `x${line.toHit}`,
      });
    }
    if (line.damage != null) {
      powers.push({
        id: `power-${line.id}-damage`,
        label: `${line.name} damage`,
        multiplier: blocked ? 0 : line.damage,
        resultBonus: 0,
        detail: blocked ? "unavailable" : `x${line.damage}`,
      });
    }
  });

  const skills: RollTarget[] = skillLines.map((skill) => {
    const stat: StatName = skill.category === "mental" ? "Mind" : "Agility";
    return {
      id: `skill-${skill.category}-${skill.skill}`,
      label: skill.skill,
      multiplier: skill.multiplier,
      resultBonus: statResultBonus(evaluation, stat, play),
      detail: `${stat} · x${skill.multiplier}`,
    };
  });

  return { stats, combat, powers, skills };
}
