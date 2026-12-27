import type { Issue } from "../engine/evaluate";
import type { StepId } from "../model/character";

export type IssueJump = {
  step: StepId;
  anchor: string;
};

const STEP_ANCHORS: Record<string, IssueJump> = {
  concept: { step: "concept", anchor: "concept-campaign" },
  "concept.name": { step: "concept", anchor: "concept-name" },
  stats: { step: "stats", anchor: "stats" },
  powers: { step: "powers", anchor: "powers" },
  advantages: { step: "advantages", anchor: "advantages" },
  disadvantages: { step: "disadvantages", anchor: "disadvantages" },
  weaknesses: { step: "weaknesses", anchor: "weaknesses" },
  skills: { step: "skills", anchor: "skills" },
  "skills.mental": { step: "skills", anchor: "skills-mental" },
  "skills.physical": { step: "skills", anchor: "skills-physical" },
};

export function issueJump(issue: Pick<Issue, "path">): IssueJump | null {
  const path = issue.path.trim();
  if (!path) return null;
  const exact = STEP_ANCHORS[path];
  if (exact) return exact;
  if (path.startsWith("stats.")) {
    const stat = path.slice("stats.".length);
    if (stat === "Brawn" || stat === "Agility" || stat === "Mind") return { step: "stats", anchor: `stat-${stat}` };
    return { step: "stats", anchor: "stats" };
  }
  if (path.startsWith("powers.")) {
    const id = path.slice("powers.".length);
    return id ? { step: "powers", anchor: `power-${id}` } : { step: "powers", anchor: "powers" };
  }
  if (path.startsWith("advantages.")) return { step: "advantages", anchor: "advantages" };
  if (path.startsWith("disadvantages.")) return { step: "disadvantages", anchor: "disadvantages" };
  if (path.startsWith("weaknesses.")) {
    const id = path.slice("weaknesses.".length);
    return id ? { step: "weaknesses", anchor: `weakness-${id}` } : { step: "weaknesses", anchor: "weaknesses" };
  }
  if (path.startsWith("skills.mental.")) {
    const skill = path.slice("skills.mental.".length);
    return skill ? { step: "skills", anchor: skillAnchor("mental", skill) } : { step: "skills", anchor: "skills-mental" };
  }
  if (path.startsWith("skills.physical.")) {
    const skill = path.slice("skills.physical.".length);
    return skill
      ? { step: "skills", anchor: skillAnchor("physical", skill) }
      : { step: "skills", anchor: "skills-physical" };
  }
  if (path.startsWith("skills.")) return { step: "skills", anchor: "skills" };
  return null;
}

export function skillAnchor(category: "mental" | "physical", skill: string): string {
  return `skill-${category}-${skill}`;
}

export function fallbackAnchors(anchor: string): string[] {
  if (anchor.startsWith("skill-mental-")) return [anchor, "skills-mental", "skills"];
  if (anchor.startsWith("skill-physical-")) return [anchor, "skills-physical", "skills"];
  if (anchor.startsWith("power-")) return [anchor, "powers"];
  if (anchor.startsWith("weakness-")) return [anchor, "weaknesses"];
  if (anchor.startsWith("stat-")) return [anchor, "stats"];
  if (anchor === "concept-name" || anchor === "concept-campaign") return [anchor, "concept"];
  return [anchor];
}
