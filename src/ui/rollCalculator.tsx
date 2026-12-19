import { useMemo, useState } from "react";
import type { RollTarget } from "../engine/abilities";
import {
  cryptoRng,
  defaultActiveIds,
  rollAbility,
  rollArtifactDice,
  scoreRoll,
  type DiceGroup,
  type ScoredRoll,
} from "../engine/roll";
import { artifactsOf, type Artifact, type Character } from "../model/character";
import { Overlay } from "./bits";

export type RecentRoll = {
  id: string;
  label: string;
  total: number;
  equation: string;
};

function finishGroup(artifact: Artifact, dice: ReturnType<typeof rollArtifactDice>): DiceGroup {
  return {
    id: artifact.id,
    label: artifact.name.trim() || "Artifact",
    kind: "artifact",
    dice,
    total: dice.reduce((sum, die) => sum + die.value, 0),
    exploded: dice.some((die) => die.exploded),
  };
}

export function RollCalculator({
  character,
  target,
  recent,
  onRecent,
  onClose,
}: {
  character: Character;
  target: RollTarget;
  recent: RecentRoll[];
  onRecent: (roll: RecentRoll) => void;
  onClose: () => void;
}) {
  const artifacts = artifactsOf(character);
  const [activeIds, setActiveIds] = useState(() => defaultActiveIds(artifacts));
  const [diceMod, setDiceMod] = useState(0);
  const [multiplierMod, setMultiplierMod] = useState(0);
  const [resultMod, setResultMod] = useState(target.resultBonus);
  const [rolledZeroRule, setRolledZeroRule] = useState(target.multiplier <= 0);
  const [groups, setGroups] = useState<DiceGroup[]>(() => {
    const rolled = rollAbility(
      {
        label: target.label,
        multiplier: target.multiplier,
        artifacts,
        activeArtifactIds: defaultActiveIds(artifacts),
        diceMod: 0,
        multiplierMod: 0,
        resultMod: target.resultBonus,
      },
      cryptoRng(),
    );
    return rolled.groups;
  });

  const settings = useMemo(
    () => ({
      label: target.label,
      multiplier: target.multiplier,
      artifacts,
      activeArtifactIds: activeIds,
      diceMod,
      multiplierMod,
      resultMod,
    }),
    [target, artifacts, activeIds, diceMod, multiplierMod, resultMod],
  );
  const scored: ScoredRoll = scoreRoll(settings, groups);
  const diceMismatch = scored.zeroRule !== rolledZeroRule;

  const remember = (roll: ScoredRoll) => {
    onRecent({
      id: `${Date.now()}-${roll.total}`,
      label: roll.label,
      total: roll.total,
      equation: roll.equation,
    });
  };

  const reroll = () => {
    remember(scored);
    const next = rollAbility(settings, cryptoRng());
    setGroups(next.groups);
    setRolledZeroRule(next.zeroRule);
  };

  const close = () => {
    remember(scored);
    onClose();
  };

  const toggleArtifact = (artifact: Artifact) => {
    const turningOn = !activeIds.includes(artifact.id);
    const nextIds = turningOn ? [...activeIds, artifact.id] : activeIds.filter((id) => id !== artifact.id);
    setActiveIds(nextIds);
    if (turningOn && artifact.bonusDiceCount > 0 && !groups.some((group) => group.id === artifact.id)) {
      setGroups([...groups, finishGroup(artifact, rollArtifactDice(cryptoRng(), artifact.bonusDiceCount, artifact.bonusDiceExplode))]);
    }
  };

  return (
    <Overlay title={target.label} onClose={close}>
      <div className="stack roll-calc">
        <p className="small muted">
          {target.detail}
          {target.resultBonus ? ` · result bonus +${target.resultBonus}` : ""}
        </p>
        <p className="roll-total">{scored.total}</p>
        <p className="equation">{scored.equation}</p>
        {scored.zeroRule ? <p className="small">Multiplier 0 rolls 1d6, exploding on 6, and counts as x1.</p> : null}
        {scored.clamped ? <p className="small">Dice modifiers would drop the pool below 0, so the pool counts as 0.</p> : null}
        {diceMismatch ? <p className="small">The multiplier rule changed. Re-roll to use the matching dice.</p> : null}
        {scored.groups.map((group) => (
          <div key={group.id} className="stack">
            <p className="small">
              <strong>{group.kind === "base" ? "Base roll" : group.label}</strong> · {group.total}
              {group.exploded ? " · exploded" : ""}
            </p>
            <div className="dice-row">
              {group.dice.map((die, index) => (
                <span key={`${group.id}-${index}`} className={die.exploded ? "die exploded" : "die"}>
                  {die.value}
                  {die.exploded ? "!" : ""}
                </span>
              ))}
            </div>
          </div>
        ))}
        {artifacts.length ? (
          <div className="stack">
            <h3>Artifacts</h3>
            {artifacts.map((artifact) => {
              const on = activeIds.includes(artifact.id);
              return (
                <button
                  key={artifact.id}
                  type="button"
                  className="toggle card"
                  aria-pressed={on}
                  onClick={() => toggleArtifact(artifact)}
                >
                  <span>
                    <strong>{artifact.name.trim() || "Unnamed artifact"}</strong>
                    <p className="small muted">
                      {artifact.equipped ? "Equipped" : "Unequipped"}
                      {artifact.bonusDiceCount ? ` · +${artifact.bonusDiceCount}d6` : ""}
                    </p>
                  </span>
                  <span className="switch" data-on={on ? "true" : "false"} />
                </button>
              );
            })}
          </div>
        ) : null}
        <div className="mod-grid">
          <ModStepper label="Dice mod" value={diceMod} onChange={setDiceMod} />
          <ModStepper label="Multiplier mod" value={multiplierMod} onChange={setMultiplierMod} />
          <ModStepper label="Result mod" value={resultMod} onChange={setResultMod} />
        </div>
        <button type="button" className="primary" onClick={reroll}>
          Re-roll
        </button>
        {recent.length ? (
          <div className="stack">
            <h3>Recent rolls</h3>
            {recent.map((item) => (
              <p key={item.id} className="small">
                <strong>{item.label}</strong> {item.total}
                <span className="muted"> · {item.equation}</span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </Overlay>
  );
}

function ModStepper({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <div>
      <p>{label}</p>
      <div className="stepper roll-stepper" role="group" aria-label={label}>
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => onChange(value - 1)}>
          −
        </button>
        <span className="stat-value">{value > 0 ? `+${value}` : value}</span>
        <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
