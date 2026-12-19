import type { Evaluation, PowerLine } from "./evaluate";
import type { Character } from "../model/character";
import type { StatName } from "../rules/types";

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

function heightenedBonus(evaluation: Evaluation, stat: StatName): number {
  let bonus = 0;
  walkPowers(evaluation.powerLines, (line) => {
    if (line.name === "Heightened" && line.stat === stat) bonus += 3;
  });
  return bonus;
}

function growingBonus(evaluation: Evaluation): number {
  let bonus = 0;
  walkPowers(evaluation.powerLines, (line) => {
    if (line.name === "Growing") bonus += line.level * 5;
  });
  return bonus;
}

export function statResultBonus(evaluation: Evaluation, stat: StatName): number {
  return heightenedBonus(evaluation, stat) + (stat === "Brawn" ? growingBonus(evaluation) : 0);
}

export function sheetRollTargets(character: Character, evaluation: Evaluation): {
  stats: RollTarget[];
  combat: RollTarget[];
  powers: RollTarget[];
  skills: RollTarget[];
} {
  const stats: RollTarget[] = evaluation.statLines.map((stat) => ({
    id: `stat-${stat.name}`,
    label: stat.name,
    multiplier: stat.rank,
    resultBonus: statResultBonus(evaluation, stat.name),
    detail: `${stat.name} · x${stat.rank}`,
  }));

  const derived = evaluation.derived.withPowers;
  const combat: RollTarget[] = [
    {
      id: "combat-melee",
      label: "Melee Attack",
      multiplier: character.stats.Brawn,
      resultBonus: statResultBonus(evaluation, "Brawn"),
      detail: `Melee Attack · Brawn x${character.stats.Brawn}`,
    },
    {
      id: "combat-ranged",
      label: "Ranged Attack",
      multiplier: character.stats.Agility,
      resultBonus: statResultBonus(evaluation, "Agility"),
      detail: `Ranged Attack · Agility x${character.stats.Agility}`,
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
      id: "combat-priority",
      label: "Priority",
      multiplier: derived.priority,
      resultBonus: 0,
      detail: `Priority · x${derived.priority}`,
    },
  ];

  const powers: RollTarget[] = [];
  walkPowers(evaluation.powerLines, (line) => {
    const rank = line.fixed ? 1 : line.level;
    powers.push({
      id: `power-${line.id}`,
      label: line.fixed ? line.name : `${line.name} ${line.level}`,
      multiplier: rank,
      resultBonus: 0,
      detail: line.fixed ? "fixed · x1" : `x${line.level}`,
    });
    if (line.toHit != null) {
      powers.push({
        id: `power-${line.id}-tohit`,
        label: `${line.name} to-hit`,
        multiplier: line.toHit,
        resultBonus: 0,
        detail: `x${line.toHit}`,
      });
    }
    if (line.damage != null) {
      powers.push({
        id: `power-${line.id}-damage`,
        label: `${line.name} damage`,
        multiplier: line.damage,
        resultBonus: 0,
        detail: `x${line.damage}`,
      });
    }
  });

  const skills: RollTarget[] = evaluation.skillLines.map((skill) => {
    const stat: StatName = skill.category === "mental" ? "Mind" : "Agility";
    return {
      id: `skill-${skill.category}-${skill.skill}`,
      label: skill.skill,
      multiplier: skill.multiplier,
      resultBonus: statResultBonus(evaluation, stat),
      detail: `${stat} · x${skill.multiplier}`,
    };
  });

  return { stats, combat, powers, skills };
}
