import { useEffect, useMemo, useRef, useState } from "react";
import { sheetRollTargets, type RollTarget } from "../engine/abilities";
import { applyConditions, conditionRollNote, playMaxHits } from "../engine/conditions";
import { evaluateCharacter } from "../engine/evaluate";
import { netDamage } from "../engine/health";
import {
  cryptoRng,
  defaultActiveIds,
  rollAbility,
  rollArtifactDice,
  rollHeroDice,
  scoreRoll,
  type DiceGroup,
  type ScoredRoll,
} from "../engine/roll";
import { now, type Character } from "../model/character";
import {
  equipmentOf,
  gearModsForRoll,
  matchingEffects,
  type InventoryItem,
} from "../model/equipment";
import { barrierOf, canSpendHeroDice, clampHeroDiceToSpend, heroDiceOf, heroDieSpendGuards, spendHeroDice } from "../model/play";
import { rules } from "../rules/load";
import { Overlay } from "./bits";
import { ConditionPanel } from "./conditions";
import { applyBarrierDelta, applyRolledDamage, applyRolledHealing } from "./healthTracker";
import { useHouse } from "./houseContext";

export type RecentRoll = {
  id: string;
  label: string;
  total: number;
  equation: string;
  conditions?: string;
};

function finishGroup(item: InventoryItem, dice: ReturnType<typeof rollArtifactDice>): DiceGroup {
  return {
    id: item.id,
    label: item.name.trim() || (item.kind === "artifact" ? "Artifact" : "Gear"),
    kind: "artifact",
    dice,
    total: dice.reduce((sum, die) => sum + die.value, 0),
    exploded: dice.some((die) => die.exploded),
  };
}

function bonusDiceFor(item: InventoryItem, rollId: string): { count: number; explode: boolean } {
  let count = 0;
  let explode = false;
  for (const effect of matchingEffects(item, rollId)) {
    count += effect.bonusDiceCount;
    explode = explode || effect.bonusDiceExplode;
  }
  return { count, explode };
}

function heroGroup(dice: ReturnType<typeof rollHeroDice>): DiceGroup {
  return {
    id: "hero",
    label: "Hero Dice",
    kind: "hero",
    dice,
    total: dice.reduce((sum, die) => sum + die.value, 0),
    exploded: dice.some((die) => die.exploded),
  };
}

function findTarget(character: Character, house: ReturnType<typeof useHouse>["house"], targetId: string, fallback: RollTarget): RollTarget {
  const evaluation = evaluateCharacter(character, rules, house);
  const play = applyConditions(character, evaluation, rules);
  const targets = sheetRollTargets(character, evaluation, play);
  return [...targets.stats, ...targets.combat, ...targets.powers, ...targets.skills].find((item) => item.id === targetId) ?? fallback;
}

export function RollCalculator({
  character,
  derivedHits,
  maxHitsOverride,
  startingHeroDice,
  target,
  recent,
  onRecent,
  onChange,
  onClose,
}: {
  character: Character;
  derivedHits: number;
  maxHitsOverride?: number;
  startingHeroDice: number;
  target: RollTarget;
  recent: RecentRoll[];
  onRecent: (roll: RecentRoll) => void;
  onChange: (character: Character) => void;
  onClose: () => void;
}) {
  const { house } = useHouse();
  const liveTarget = findTarget(character, house, target.id, target);
  const evaluation = useMemo(() => evaluateCharacter(character, rules, house), [character, house]);
  const play = useMemo(() => applyConditions(character, evaluation, rules), [character, evaluation]);
  const playHits = maxHitsOverride ?? playMaxHits(character, derivedHits, play.derived.withPowers.hits);
  const artifacts = equipmentOf(character);
  const available = heroDiceOf(character, startingHeroDice);
  const barrier = barrierOf(character);
  const [activeIds, setActiveIds] = useState(() => defaultActiveIds(artifacts, target.id));
  const [diceMod, setDiceMod] = useState(0);
  const [multiplierMod, setMultiplierMod] = useState(0);
  const [resultMod, setResultMod] = useState(liveTarget.resultBonus);
  const lastResultBonus = useRef(liveTarget.resultBonus);
  const [heroCount, setHeroCount] = useState(0);
  const [heroExplode, setHeroExplode] = useState(false);
  const [spentThisRoll, setSpentThisRoll] = useState(false);
  const [rolledZeroRule, setRolledZeroRule] = useState(liveTarget.multiplier <= 0);
  const conditionNote = conditionRollNote(play);
  const [customAmount, setCustomAmount] = useState("");
  const [incoming, setIncoming] = useState("");
  const [overheal, setOverheal] = useState(false);
  const [applyNote, setApplyNote] = useState("");
  const [groups, setGroups] = useState<DiceGroup[]>(() => {
    const rolled = rollAbility(
      {
        label: target.label,
        multiplier: liveTarget.multiplier,
        artifacts,
        activeArtifactIds: defaultActiveIds(artifacts, liveTarget.id),
        diceMod: play.rollMods.diceMod,
        multiplierMod: play.rollMods.multiplierMod,
        resultMod: target.resultBonus + play.rollMods.resultMod,
        heroDiceCount: 0,
        rollId: liveTarget.id,
      },
      cryptoRng(),
    );
    return rolled.groups;
  });

  const settings = useMemo(
    () => ({
      label: liveTarget.label,
      multiplier: liveTarget.multiplier,
      artifacts,
      activeArtifactIds: activeIds,
      diceMod: diceMod + play.rollMods.diceMod,
      multiplierMod: multiplierMod + play.rollMods.multiplierMod,
      resultMod: resultMod + play.rollMods.resultMod,
      heroDiceCount: heroCount,
      heroDiceExplode: heroExplode,
      rollId: liveTarget.id,
    }),
    [liveTarget, artifacts, activeIds, diceMod, multiplierMod, resultMod, heroCount, heroExplode, play.rollMods],
  );
  const scored: ScoredRoll = scoreRoll(settings, groups);
  const gearNote = artifacts
    .filter((item) => activeIds.includes(item.id))
    .map((item) => {
      const mods = gearModsForRoll([item], [item.id], liveTarget.id);
      const bits = [
        mods.bonusDice[0] ? `+${mods.bonusDice[0].count}d6` : "",
        mods.diceMod ? `dice ${mods.diceMod > 0 ? "+" : ""}${mods.diceMod}` : "",
        mods.multiplierMod ? `x ${mods.multiplierMod > 0 ? "+" : ""}${mods.multiplierMod}` : "",
        mods.resultMod ? `result ${mods.resultMod > 0 ? "+" : ""}${mods.resultMod}` : "",
      ].filter(Boolean);
      return bits.length ? `${item.name.trim() || "Gear"} · ${bits.join(" · ")}` : "";
    })
    .filter(Boolean)
    .join("; ");
  const diceMismatch = scored.zeroRule !== rolledZeroRule;
  const amount = customAmount.trim() ? Math.max(0, Math.round(Number(customAmount) || 0)) : scored.total;
  const incomingDamage = Math.max(0, Math.round(Number(incoming) || 0));
  const soakNet = incoming.trim() ? netDamage(incomingDamage, scored.total) : null;
  const guards = heroDieSpendGuards(available, heroCount);

  useEffect(() => {
    if (heroCount <= available) return;
    const clamped = clampHeroDiceToSpend(heroCount, available);
    setHeroCount(clamped);
    setGroups((current) => {
      const withoutHero = current.filter((group) => group.kind !== "hero");
      if (clamped === 0) return withoutHero;
      return [...withoutHero, heroGroup(rollHeroDice(cryptoRng(), clamped, heroExplode))];
    });
  }, [available, heroCount, heroExplode]);

  const remember = (roll: ScoredRoll) => {
    onRecent({
      id: `${Date.now()}-${roll.total}`,
      label: roll.label,
      total: roll.total,
      equation: conditionNote ? `${roll.equation} · ${conditionNote}` : roll.equation,
      conditions: conditionNote || undefined,
    });
  };

  useEffect(() => {
    const previous = lastResultBonus.current;
    if (previous === liveTarget.resultBonus) return;
    setResultMod((current) => current - previous + liveTarget.resultBonus);
    lastResultBonus.current = liveTarget.resultBonus;
  }, [liveTarget.resultBonus]);

  const rollFresh = (count: number, explode: boolean) => {
    const next = rollAbility({ ...settings, heroDiceCount: count, heroDiceExplode: explode }, cryptoRng());
    setGroups(next.groups);
    setRolledZeroRule(next.zeroRule);
    setSpentThisRoll(false);
  };

  const reroll = () => {
    remember(scored);
    rollFresh(clampHeroDiceToSpend(heroCount, available), heroExplode);
    setApplyNote("Re-rolled. No Hero Dice spent.");
  };

  const close = () => {
    remember(scored);
    onClose();
  };

  const setHeroSelection = (count: number, explode = heroExplode) => {
    const nextCount = clampHeroDiceToSpend(count, available);
    setHeroCount(nextCount);
    setHeroExplode(explode);
    const withoutHero = groups.filter((group) => group.kind !== "hero");
    if (nextCount === 0) {
      setGroups(withoutHero);
      return;
    }
    setGroups([...withoutHero, heroGroup(rollHeroDice(cryptoRng(), nextCount, explode))]);
  };

  const spend = (count: number) => {
    if (!canSpendHeroDice(available, count)) {
      return { remaining: available, spent: 0, short: true, ok: false };
    }
    const result = spendHeroDice(available, count);
    if (!result.ok) return result;
    onChange({ ...character, heroDice: result.remaining, updatedAt: now() });
    return result;
  };

  const rollAndSpend = () => {
    const count = clampHeroDiceToSpend(heroCount, available);
    if (!guards.canRollAndSpend || !canSpendHeroDice(available, count)) return;
    remember(scored);
    const result = spend(count);
    if (!result.ok) return;
    setHeroCount(count);
    rollFresh(count, heroExplode);
    setSpentThisRoll(true);
    setApplyNote(`Spent ${count} Hero ${count === 1 ? "Die" : "Dice"}. ${result.remaining} left.`);
  };

  const spendToReroll = () => {
    if (!guards.canRerollUsingHeroDie || !canSpendHeroDice(available, 1)) return;
    remember(scored);
    const result = spend(1);
    if (!result.ok) return;
    const nextCount = clampHeroDiceToSpend(heroCount, result.remaining);
    setHeroCount(nextCount);
    rollFresh(nextCount, heroExplode);
    setApplyNote(`Spent 1 Hero Die to re-roll. ${result.remaining} left.`);
  };

  const toggleArtifact = (artifact: InventoryItem) => {
    const turningOn = !activeIds.includes(artifact.id);
    const nextIds = turningOn ? [...activeIds, artifact.id] : activeIds.filter((id) => id !== artifact.id);
    setActiveIds(nextIds);
    const bonus = bonusDiceFor(artifact, liveTarget.id);
    if (turningOn && bonus.count > 0 && !groups.some((group) => group.id === artifact.id)) {
      setGroups([...groups, finishGroup(artifact, rollArtifactDice(cryptoRng(), bonus.count, bonus.explode))]);
    }
  };

  return (
    <Overlay title={target.label} onClose={close}>
      <div className="stack roll-calc">
        <ConditionPanel character={character} onChange={onChange} compact />
        <p className="small muted">
          {liveTarget.detail}
          {liveTarget.resultBonus ? ` · result bonus +${liveTarget.resultBonus}` : ""}
        </p>
        {conditionNote ? <p className="small adjusted-banner">Conditions: {conditionNote}</p> : null}
        {gearNote ? <p className="small adjusted-banner">Gear: {gearNote}</p> : null}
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
                <span
                  key={`${group.id}-${index}`}
                  className={`die${die.exploded ? " exploded" : ""}${group.kind === "hero" ? " hero" : ""}`}
                >
                  {die.value}
                  {die.exploded ? "!" : ""}
                </span>
              ))}
            </div>
          </div>
        ))}

        <section className="stack hero-roll">
          <h3>Hero Dice</h3>
          <p className="small">
            {available} available
            {available === 0 ? " · no Hero Dice left to spend" : ""}
            {heroCount > 0 && !spentThisRoll ? " · selected dice are on this roll but not spent yet" : ""}
          </p>
          <div className="hero-spend-stepper">
            <div className="stepper roll-stepper" role="group" aria-label="Hero Dice to spend">
              <button
                type="button"
                aria-label="Decrease Hero Dice to spend"
                disabled={heroCount <= 0}
                onClick={() => setHeroSelection(heroCount - 1)}
              >
                −
              </button>
              <span className="stat-value">{heroCount}</span>
              <button
                type="button"
                aria-label="Increase Hero Dice to spend"
                disabled={guards.plusDisabled}
                onClick={() => setHeroSelection(heroCount + 1)}
              >
                +
              </button>
            </div>
          </div>
          <div className="chips">
            {Array.from({ length: available + 1 }, (_, count) => (
              <button
                key={count}
                type="button"
                aria-pressed={heroCount === count}
                disabled={count > available}
                onClick={() => setHeroSelection(count)}
              >
                {count}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="toggle card"
            aria-pressed={heroExplode}
            onClick={() => setHeroSelection(heroCount, !heroExplode)}
          >
            <span>
              <strong>Hero Dice explode on 6</strong>
              <p className="small muted">Off is the table default: each Hero Die is a flat +1d6 before multiplying.</p>
            </span>
            <span className="switch" data-on={heroExplode ? "true" : "false"} />
          </button>
          <div className="stack roll-actions">
            <button type="button" className="primary" onClick={reroll}>
              Reroll
            </button>
            <button
              type="button"
              className="primary"
              onClick={rollAndSpend}
              disabled={guards.rollAndSpendDisabled}
            >
              Roll & spend Hero Die
            </button>
            <button
              type="button"
              className="ghost"
              onClick={spendToReroll}
              disabled={guards.rerollUsingHeroDieDisabled}
            >
              Reroll using Hero Die
            </button>
          </div>
        </section>

        <section className="stack apply-roll">
          <h3>Apply to Health / Barrier</h3>
          <p className="small muted">Uses the roll total unless you type a custom amount.</p>
          <label className="field">
            Custom amount
            <input
              type="number"
              min={0}
              value={customAmount}
              placeholder={String(scored.total)}
              onChange={(event) => setCustomAmount(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="toggle card"
            aria-pressed={overheal}
            onClick={() => setOverheal((value) => !value)}
          >
            <span>
              <strong>Allow overheal</strong>
              <p className="small muted">Off clamps healing at Max Hits.</p>
            </span>
            <span className="switch" data-on={overheal ? "true" : "false"} />
          </button>
          <div className="row">
            <button
              type="button"
              className="primary grow"
              onClick={() => {
                onChange(applyRolledHealing(character, derivedHits, amount, overheal, playHits));
                setApplyNote(`Healed ${amount} Hits.`);
              }}
            >
              Apply Result as Healing (+)
            </button>
          </div>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              onChange(applyRolledDamage(character, derivedHits, amount, playHits));
              setApplyNote(`Applied ${amount} damage.`);
            }}
          >
            Apply Result as Damage (−)
          </button>
          <label className="field">
            Incoming damage
            <input
              type="number"
              min={0}
              value={incoming}
              placeholder="Optional, for Soak or Defence"
              onChange={(event) => setIncoming(event.target.value)}
            />
          </label>
          {soakNet != null ? (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                onChange(applyRolledDamage(character, derivedHits, soakNet, playHits));
                setApplyNote(`Incoming ${incomingDamage} − soak ${scored.total} = ${soakNet} damage.`);
              }}
            >
              Apply net damage {soakNet}
            </button>
          ) : null}
          {barrier.enabled ? (
            <div className="row">
              <button
                type="button"
                className="ghost grow"
                onClick={() => {
                  onChange(applyBarrierDelta(character, derivedHits, amount, playHits));
                  setApplyNote(`Restored ${amount} Barrier Hits.`);
                }}
              >
                Barrier +{amount}
              </button>
              <button
                type="button"
                className="ghost grow"
                onClick={() => {
                  onChange(applyBarrierDelta(character, derivedHits, -amount, playHits));
                  setApplyNote(`Drained ${amount} Barrier Hits.`);
                }}
              >
                Barrier −{amount}
              </button>
            </div>
          ) : null}
          {applyNote ? <p className="small">{applyNote}</p> : null}
        </section>

        {artifacts.some((item) => matchingEffects(item, liveTarget.id).length > 0) ? (
          <div className="stack">
            <h3>Equipment</h3>
            {artifacts
              .filter((item) => matchingEffects(item, liveTarget.id).length > 0)
              .map((artifact) => {
                const on = activeIds.includes(artifact.id);
                const bonus = bonusDiceFor(artifact, liveTarget.id);
                return (
                  <button
                    key={artifact.id}
                    type="button"
                    className="toggle card"
                    aria-pressed={on}
                    onClick={() => toggleArtifact(artifact)}
                  >
                    <span>
                      <strong>{artifact.name.trim() || (artifact.kind === "artifact" ? "Unnamed artifact" : "Unnamed gear")}</strong>
                      <p className="small muted">
                        {artifact.kind === "artifact" ? "Artifact" : "Gear"}
                        {artifact.equipped ? " · Equipped" : " · Packed"}
                        {bonus.count ? ` · +${bonus.count}d6` : ""}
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
        {recent.length ? (
          <div className="stack">
            <h3>Recent rolls</h3>
            {recent.map((item) => (
              <p key={item.id} className="small">
                <strong>{item.label}</strong> {item.total}
                <span className="muted"> · {item.equation}</span>
                {item.conditions ? <span className="muted"> · {item.conditions}</span> : null}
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
