import { useEffect, useMemo, useState, type ReactNode } from "react";
import { sheetRollTargets, type RollTarget } from "../engine/abilities";
import { applyConditions, formatAdjusted, playMaxHits } from "../engine/conditions";
import { evaluateCharacter, type Issue } from "../engine/evaluate";
import { houseSummary } from "../engine/house";
import { slug, type Character } from "../model/character";
import {
  isShortcut,
  nestedPowerVisible,
  powerShortcutId,
  powerVisible,
  shortcutIdsOf,
  skillShortcutId,
  skillVisible,
  toggleShortcut,
} from "../model/shortcuts";
import { withPlayDefaults } from "../model/play";
import { rules } from "../rules/load";
import { buildPdf } from "../export/pdf";
import { canShareFiles, deliverFile, downloadFile, shareFile } from "../export/files";
import { characterToText } from "../export/text";
import { toCharacterFile } from "../import/pipeline";
import { getCharacter, saveCharacter } from "../storage/db";
import { useHouse } from "./houseContext";
import { IssueList, SettingsButton, ThemeButton } from "./bits";
import { requestIssueFocus } from "./issueFocus";
import { issueJump } from "./issueJump";
import { EquipmentInventory } from "./equipment";
import { ConditionPanel, LinkedConditionToggles } from "./conditions";
import { HealthTracker } from "./healthTracker";
import { HeroDiceControls } from "./heroDice";
import { PortraitCard } from "./portrait";
import { RollCalculator, type RecentRoll } from "./rollCalculator";
import { go } from "./router";
import { SheetTraits } from "./sheetTraits";

export function SheetScreen({ id }: { id: string }) {
  const { house } = useHouse();
  const [character, setCharacter] = useState<Character | null>(null);
  const [missing, setMissing] = useState(false);
  const [status, setStatus] = useState("");
  const [rolling, setRolling] = useState<RollTarget | null>(null);
  const [recent, setRecent] = useState<RecentRoll[]>([]);
  const [shortcutsOnly, setShortcutsOnly] = useState(false);

  useEffect(() => {
    let cancel = false;
    void getCharacter(id).then((found) => {
      if (cancel) return;
      if (!found) {
        setMissing(true);
        return;
      }
      const evaluation = evaluateCharacter(found, rules, house);
      const hydrated = withPlayDefaults(found, evaluation.derived.withPowers.hits, evaluation.totals.heroDice);
      setCharacter(hydrated);
      void saveCharacter(hydrated);
    });
    return () => {
      cancel = true;
    };
  }, [id]);

  const evaluation = useMemo(
    () => (character ? evaluateCharacter(character, rules, house) : null),
    [character, house],
  );
  const play = useMemo(
    () => (character && evaluation ? applyConditions(character, evaluation, rules) : null),
    [character, evaluation],
  );
  const targets = useMemo(
    () => (character && evaluation && play ? sheetRollTargets(character, evaluation, play) : null),
    [character, evaluation, play],
  );

  const persist = (next: Character) => {
    setCharacter(next);
    void saveCharacter(next);
  };

  if (missing) {
    return (
      <div className="screen">
        <header className="topbar">
          <button type="button" className="icon-btn" onClick={() => go("/")}>
            List
          </button>
          <h1 className="top-title">Missing</h1>
        </header>
        <main className="main">That character is not on this device.</main>
      </div>
    );
  }
  if (!character || !evaluation || !play || !targets) {
    return (
      <div className="screen">
        <main className="main muted">Opening the sheet…</main>
      </div>
    );
  }

  const text = characterToText(character, evaluation, house, rules);
  const base = slug(character.name || "character");
  const shareText = async () => {
    const result = await deliverFile({
      filename: `${base}.txt`,
      title: character.name || "Character",
      mime: "text/plain",
      text,
    });
    setStatus(result === "shared" ? "Share sheet opened." : "Text file saved, and the sheet was copied.");
  };
  const sharePdf = async () => {
    const bytes = await buildPdf(character, evaluation, house, rules);
    const result = await deliverFile({
      filename: `${base}.pdf`,
      title: `${character.name || "Character"} sheet`,
      mime: "application/pdf",
      bytes,
    });
    setStatus(result === "shared" ? "Share sheet opened." : "PDF downloaded.");
  };
  const jsonBody = () => JSON.stringify(toCharacterFile(character, house), null, 2);
  const shareJson = async () => {
    const result = await deliverFile({
      filename: `${base}.json`,
      title: character.name || "Character",
      mime: "application/json",
      text: jsonBody(),
    });
    setStatus(result === "shared" ? "Share sheet opened." : "JSON downloaded.");
  };
  const downloadJson = async () => {
    await downloadFile({
      filename: `${base}.json`,
      mime: "application/json",
      text: jsonBody(),
    });
    setStatus("JSON downloaded.");
  };
  const shareJsonFile = async () => {
    const body = jsonBody();
    const result = await shareFile({
      filename: `${base}.json`,
      title: character.name || "Character",
      mime: "application/json",
      text: body,
    });
    if (result === "shared") {
      setStatus("Share sheet opened.");
      return;
    }
    await downloadFile({
      filename: `${base}.json`,
      mime: "application/json",
      text: body,
    });
    setStatus(result === "cancelled" ? "Share cancelled. JSON downloaded." : "JSON downloaded.");
  };

  const derived = play.derived.withPowers;
  const purchasedDerived = evaluation.derived.withPowers;
  const playHits = playMaxHits(character, purchasedDerived.hits, derived.hits);
  return (
    <div className="screen">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => go("/")}>
          List
        </button>
        <div className="brand">
          <span className="kicker">Sheet</span>
          <h1 className="top-title">{character.powerLevelName}</h1>
        </div>
        <SettingsButton />
        <ThemeButton />
      </header>
      <main className="main stack">
        <div className="shortcuts-bar no-print">
          <button
            type="button"
            className="ghost grow"
            aria-pressed={shortcutsOnly}
            aria-label={shortcutsOnly ? "Show all abilities" : "Show Shortcuts only"}
            onClick={() => setShortcutsOnly((value) => !value)}
          >
            Shortcuts ({shortcutIdsOf(character).length}) · {shortcutsOnly ? "On" : "Off"}
          </button>
        </div>
        {shortcutsOnly && shortcutIdsOf(character).length === 0 ? (
          <p className="small muted">Tap the star next to any power or skill to add it to Shortcuts.</p>
        ) : null}
        <div className="sheet-hero">
          <PortraitCard character={character} onChange={persist} />
          <div className="stack">
            <p className="sheet-name">{character.name.trim() || "Unnamed"}</p>
            <p>{character.concept.trim() || "No concept yet."}</p>
            {character.identity.trim() ? <p className="muted">Identity: {character.identity}</p> : null}
          </div>
        </div>
        <p className="small muted">{houseSummary(house)}</p>
        <p className="small muted no-print">Tap a stat, power, skill, or combat number to roll it.</p>
        <div className="stat-grid">
          <div>
            <b>{evaluation.totals.total}</b>
            <span className="small muted">built</span>
          </div>
          <div>
            <b>{evaluation.totals.setbacks > 0 ? evaluation.totals.setbacks : evaluation.totals.heroPoints}</b>
            <span className="small muted">{evaluation.totals.setbacks > 0 ? "setbacks" : "hero points"}</span>
          </div>
          <HeroDiceControls character={character} starting={evaluation.totals.heroDice} onChange={persist} />
          <div>
            <b>{evaluation.totals.campaign}</b>
            <span className="small muted">campaign</span>
          </div>
        </div>
        <HealthTracker
          character={character}
          derivedHits={purchasedDerived.hits}
          maxHitsOverride={playHits}
          onChange={persist}
        />
        <ConditionPanel character={character} onChange={persist} />
        <section className={`card stack${play.anyActive ? " conditions-live" : ""}`}>
          <h2>Stats</h2>
          {play.anyActive ? <p className="small adjusted-banner">A condition is on. Adjusted numbers are marked.</p> : null}
          <div className="stat-grid">
            {targets.stats.map((stat) => {
              const name = stat.label as "Brawn" | "Agility" | "Mind";
              const adjusted = play.statsAdjusted[name];
              return (
                <RollTile
                  key={stat.id}
                  target={stat}
                  value={adjusted ? formatAdjusted(play.baseStats[name], play.stats[name]) : stat.multiplier}
                  note={stat.label}
                  adjusted={adjusted}
                  onRoll={setRolling}
                />
              );
            })}
          </div>
        </section>
        <section className={`card stack${play.anyActive ? " conditions-live" : ""}`}>
          <h2>Derived</h2>
          <div className="stat-grid">
            {targets.combat.map((item) => {
              const key = item.id.replace("combat-", "");
              const value =
                key === "defence"
                  ? derived.defence
                  : key === "mental"
                    ? derived.mental_defence
                    : key === "soak"
                      ? derived.soak
                      : key === "priority"
                        ? derived.priority
                        : item.multiplier;
              const purchasedValue =
                key === "defence"
                  ? purchasedDerived.defence
                  : key === "mental"
                    ? purchasedDerived.mental_defence
                    : key === "soak"
                      ? purchasedDerived.soak
                      : key === "priority"
                        ? purchasedDerived.priority
                        : key === "melee"
                          ? character.stats.Brawn
                          : key === "ranged"
                            ? character.stats.Agility
                            : key === "mind-soak"
                              ? character.stats.Mind
                              : value;
              const adjusted = value !== purchasedValue;
              return (
                <RollTile
                  key={item.id}
                  target={item}
                  value={adjusted ? formatAdjusted(purchasedValue, value) : value}
                  note={item.label}
                  adjusted={adjusted}
                  onRoll={setRolling}
                />
              );
            })}
            <div className={play.derivedAdjusted.hits || playHits !== (character.maxHits ?? purchasedDerived.hits) ? "adjusted" : undefined}>
              <b>{Math.min(character.currentHits ?? playHits, playHits)}</b>
              <span className="small">
                Hits · max {playHits !== purchasedDerived.hits ? formatAdjusted(purchasedDerived.hits, playHits) : playHits}
              </span>
            </div>
          </div>
          {play.derived.resultNotes.map((note) => (
            <p key={note} className="small">
              {note}
            </p>
          ))}
        </section>
        <section className={`card stack${play.anyActive ? " conditions-live" : ""}`}>
          <h2>Movement</h2>
          <div className="move-grid">
            <div className={play.movement.lift !== evaluation.movement.lift ? "adjusted" : undefined}>
              <b>
                {play.movement.lift !== evaluation.movement.lift
                  ? `${evaluation.movement.lift} → ${play.movement.lift}`
                  : play.movement.lift}
              </b>
              <span className="small muted">lift</span>
            </div>
            {(
              [
                ["run", play.movement.run, evaluation.movement.run],
                ["jump", play.movement.jump, evaluation.movement.jump],
                ["fly", play.movement.fly, evaluation.movement.fly],
                ["climb", play.movement.climb, evaluation.movement.climb],
                ["swim", play.movement.swim, evaluation.movement.swim],
              ] as const
            ).map(([label, value, purchased]) => (
              <div key={label} className={value !== purchased ? "adjusted" : undefined}>
                <b>{value !== purchased ? formatAdjusted(purchased, value) : value}</b>
                <span className="small muted">{label}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card stack">
          <h2>Powers · {evaluation.totals.powerPoints}</h2>
          {evaluation.powerLines.length === 0 ? <p className="muted">None</p> : null}
          {shortcutsOnly &&
          evaluation.powerLines.every((power) => {
            const instance = character.powers.find((item) => item.id === power.id);
            return !instance || !powerVisible(character, instance, true);
          }) ? (
            <p className="muted">No pinned powers.</p>
          ) : null}
          {evaluation.powerLines.map((power) => {
            const instance = character.powers.find((item) => item.id === power.id);
            if (instance && !powerVisible(character, instance, shortcutsOnly)) return null;
            const live = play.powerLines.find((line) => line.id === power.id) ?? power;
            const unavailable = play.unavailablePowerIds.includes(power.id);
            const levelChanged = !power.fixed && live.level !== power.level;
            const parentPinned = isShortcut(character, powerShortcutId(power.id));
            const showParent = !shortcutsOnly || parentPinned;
            return (
            <div key={power.id} className={`stack${unavailable || levelChanged ? " adjusted" : ""}`}>
              {showParent ? (
                <AbilityPinRow
                  pinned={parentPinned}
                  label={power.name}
                  onToggle={() => persist(toggleShortcut(character, powerShortcutId(power.id)))}
                >
                  <PowerRoll
                    powerId={power.id}
                    name={power.name}
                    level={power.fixed ? "" : levelChanged ? `${power.level} → ${live.level}` : String(live.level)}
                    targets={targets.powers}
                    unavailable={unavailable}
                    onRoll={setRolling}
                  />
                </AbilityPinRow>
              ) : (
                <p className="small muted">{power.name}</p>
              )}
              <LinkedConditionToggles character={character} powerId={power.id} onChange={persist} />
              <div className="row">
                <span className="grow small muted">
                  {power.charged ? `${power.cost} ${power.cost === 1 ? "pt" : "pts"}` : `0 (book ${power.bookCost})`}
                  {unavailable ? " · unavailable" : ""}
                </span>
              </div>
              {power.note ? <p className="small muted">{power.note}</p> : null}
              {power.toHit != null || power.damage != null ? (
                <div className="row">
                  {targets.powers
                    .filter((item) => item.id === `power-${power.id}-tohit` || item.id === `power-${power.id}-damage`)
                    .map((item) => (
                      <button key={item.id} type="button" className="roll-chip" onClick={() => setRolling(item)}>
                        {item.label} · {item.detail}
                      </button>
                    ))}
                </div>
              ) : null}
              {power.stat ? <p className="small">Stat: {power.stat}</p> : null}
              {power.styles.length ? <p className="small">Styles: {power.styles.join(", ")}</p> : null}
              {power.mods.map((mod) => (
                <p key={`${power.id}-${mod.name}-${mod.detail}`} className="small muted">
                  {mod.name} {mod.kind === "limit" ? `−${mod.amount}` : `+${mod.amount}`}
                  {mod.detail ? ` · ${mod.detail}` : ""}
                </p>
              ))}
              {power.child && instance && nestedPowerVisible(character, instance, shortcutsOnly) ? (
                <div className="stack">
                  <AbilityPinRow
                    pinned={isShortcut(character, powerShortcutId(power.child.id))}
                    label={`Nested ${power.child.name}`}
                    onToggle={() => persist(toggleShortcut(character, powerShortcutId(power.child!.id)))}
                  >
                    <PowerRoll
                      powerId={power.child.id}
                      name={`Nested ${power.child.name}`}
                      level={power.child.fixed ? "" : String((live.child ?? power.child).level)}
                      targets={targets.powers}
                      unavailable={play.unavailablePowerIds.includes(power.child.id)}
                      onRoll={setRolling}
                    />
                  </AbilityPinRow>
                  <LinkedConditionToggles character={character} powerId={power.child.id} onChange={persist} />
                  <p className="small">{power.child.charged ? `${power.child.cost} pts` : "not charged"}</p>
                </div>
              ) : null}
            </div>
            );
          })}
          {evaluation.shareLines.map((share) => (
            <p key={share.names.join()} className="small">
              {share.names.join(" + ")} share a limitation and cost {share.pairCost} together.
            </p>
          ))}
        </section>
        <section className="card stack">
          <h2>Weaknesses · −{evaluation.totals.weaknessRefund}</h2>
          {evaluation.weaknessLines.length === 0 ? <p className="muted">None</p> : null}
          {evaluation.weaknessLines.map((weakness) => (
            <p key={weakness.id}>
              <strong>{weakness.name}</strong> refund {weakness.refund}
              {weakness.sourceDetail ? ` · ${weakness.sourceDetail}` : ""}
            </p>
          ))}
        </section>
        <SheetTraits character={character} onChange={persist} />
        {(!shortcutsOnly ||
          play.skillLines.some((skill) => skillVisible(character, skill.category, skill.skill, true))) ? (
        <section className="card stack">
          <h2>Skills</h2>
          <p className="small muted">
            {evaluation.skillBudget.usedMental + evaluation.skillBudget.usedPhysical} of {evaluation.skillBudget.total} slots
            · languages {play.languages !== evaluation.languages ? `${evaluation.languages} → ${play.languages}` : play.languages}
          </p>
          {(["mental", "physical"] as const).map((category) => {
            const rows = play.skillLines.filter(
              (skill) => skill.category === category && skillVisible(character, category, skill.skill, shortcutsOnly),
            );
            if (rows.length === 0) return null;
            return (
              <div key={category} className="stack">
                <h3>{category === "mental" ? "Mental" : "Physical"}</h3>
                {rows.map((skill) => {
                  const purchased = evaluation.skillLines.find(
                    (item) => item.skill === skill.skill && item.category === skill.category,
                  );
                  const target = targets.skills.find((item) => item.id === `skill-${skill.category}-${skill.skill}`);
                  if (!target) return null;
                  const adjusted = purchased != null && purchased.multiplier !== skill.multiplier;
                  const shortcutId = skillShortcutId(category, skill.skill);
                  return (
                    <AbilityPinRow
                      key={target.id}
                      pinned={isShortcut(character, shortcutId)}
                      label={skill.skill}
                      onToggle={() => persist(toggleShortcut(character, shortcutId))}
                    >
                      <button
                        type="button"
                        className={`roll-row${adjusted ? " adjusted" : ""}`}
                        onClick={() => setRolling(target)}
                      >
                        <strong>{skill.skill}</strong>
                        <span className="muted">
                          {adjusted && purchased ? `${purchased.multiplier} → ${skill.multiplier}` : target.detail} ·{" "}
                          {skill.slots} {skill.slots === 1 ? "slot" : "slots"} · {skill.specialties.join(", ")}
                        </span>
                        <span className="tap-cue">Roll</span>
                      </button>
                    </AbilityPinRow>
                  );
                })}
              </div>
            );
          })}
        </section>
        ) : shortcutsOnly ? (
          <section className="card stack">
            <h2>Skills</h2>
            <p className="muted">No pinned skills.</p>
          </section>
        ) : null}
        <section className="card stack">
          <h2>Equipment</h2>
          <EquipmentInventory character={character} onChange={persist} />
        </section>
        <section className="card stack">
          <h2>Mental malfunction</h2>
          <p>{character.mentalMalfunction.trim() || "None written down."}</p>
          {character.notes.trim() ? <p className="small muted gm-summary">{character.notes}</p> : null}
        </section>
        {character.onboardingMeta?.gmSummary ? (
          <section className="card stack">
            <h2>GM Summary</h2>
            <pre className="gm-summary">{character.onboardingMeta.gmSummary}</pre>
            <button
              type="button"
              className="ghost no-print"
              onClick={() => {
                void navigator.clipboard.writeText(character.onboardingMeta?.gmSummary ?? "").then(
                  () => setStatus("GM Summary copied."),
                  () => setStatus("Copy failed. Select the summary text instead."),
                );
              }}
            >
              Copy GM Summary
            </button>
          </section>
        ) : null}
        {evaluation.issues.length ? (
          <section className="stack">
            <IssueList
              evaluation={evaluation}
              onJump={(item: Issue) => {
                const jump = issueJump(item);
                if (!jump) return;
                requestIssueFocus(jump.anchor);
                go(`/c/${id}/edit/${jump.step}`);
              }}
            />
          </section>
        ) : (
          <p className="muted">No warnings.</p>
        )}
        <p className="small muted">Rules data {rules.meta.generated}. Summaries are paraphrases, not the book.</p>
        <div className="stack no-print">
          <button type="button" className="primary" onClick={() => go(`/c/${id}/edit/review`)}>
            Edit
          </button>
          <button type="button" className="ghost" onClick={() => void shareText()}>
            Share text
          </button>
          <button type="button" className="ghost" onClick={() => void sharePdf()}>
            Export PDF
          </button>
          <button type="button" className="ghost" onClick={() => void shareJson()}>
            Export JSON
          </button>
          <button type="button" className="ghost" onClick={() => void downloadJson()}>
            Download JSON
          </button>
          {canShareFiles() ? (
            <button type="button" className="ghost" onClick={() => void shareJsonFile()}>
              Share JSON
            </button>
          ) : null}
          <button
            type="button"
            className="ghost"
            onClick={() => {
              window.print();
              setStatus("Print dialog opened.");
            }}
          >
            Print
          </button>
        </div>
        {status ? <p className="small">{status}</p> : null}
      </main>
      {rolling ? (
        <RollCalculator
          character={character}
          derivedHits={purchasedDerived.hits}
          maxHitsOverride={playHits}
          startingHeroDice={evaluation.totals.heroDice}
          target={rolling}
          recent={recent}
          onRecent={(roll) => setRecent((current) => [roll, ...current].slice(0, 5))}
          onChange={persist}
          onClose={() => setRolling(null)}
        />
      ) : null}
    </div>
  );
}

function RollTile({
  target,
  value,
  note,
  adjusted,
  onRoll,
}: {
  target: RollTarget;
  value: number | string;
  note?: string;
  adjusted?: boolean;
  onRoll: (target: RollTarget) => void;
}) {
  return (
    <button
      type="button"
      className={`roll-tile${adjusted ? " adjusted" : ""}`}
      onClick={() => onRoll(target)}
      aria-label={`Roll ${target.label}`}
    >
      <b>{value}</b>
      <span className="small">{note ?? target.label}</span>
      <span className="tap-cue">Roll</span>
    </button>
  );
}

function AbilityPinRow({
  pinned,
  label,
  onToggle,
  children,
}: {
  pinned: boolean;
  label: string;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="ability-row">
      <div className="grow">{children}</div>
      <button
        type="button"
        className={`pin-btn${pinned ? " on" : ""}`}
        aria-pressed={pinned}
        aria-label={pinned ? `Remove ${label} from Shortcuts` : `Add ${label} to Shortcuts`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onToggle();
        }}
      >
        {pinned ? "★" : "☆"}
      </button>
    </div>
  );
}

function PowerRoll({
  powerId,
  name,
  level,
  targets,
  unavailable,
  onRoll,
}: {
  powerId: string;
  name: string;
  level: string;
  targets: RollTarget[];
  unavailable?: boolean;
  onRoll: (target: RollTarget) => void;
}) {
  const target = targets.find((item) => item.id === `power-${powerId}`);
  if (!target || unavailable) {
    return (
      <strong>
        {name} {level}
        {unavailable ? " · unavailable" : ""}
      </strong>
    );
  }
  return (
    <button type="button" className="roll-row" onClick={() => onRoll(target)}>
      <strong className="grow">
        {name} {level}
      </strong>
      <span className="muted">{target.detail}</span>
      <span className="tap-cue">Roll</span>
    </button>
  );
}
