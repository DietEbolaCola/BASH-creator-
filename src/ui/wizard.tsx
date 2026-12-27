import { useEffect, useMemo, useState, type ReactNode } from "react";
import { evaluateCharacter, type Issue } from "../engine/evaluate";
import { STEPS, now, type Character, type StepId } from "../model/character";
import { equipmentOf } from "../model/equipment";
import { rules } from "../rules/load";
import { getCharacter, saveCharacter } from "../storage/db";
import { IssueList, NumberStepper, Overlay, PointsBar, ThemeButton } from "./bits";
import { useHouse } from "./houseContext";
import { flashIssueAnchor, requestIssueFocus, takeIssueFocus } from "./issueFocus";
import { issueJump } from "./issueJump";
import { PowersStep } from "./powers";
import { go } from "./router";
import { SkillStep, TraitStep, WeaknessStep } from "./traits";
import { EquipmentInventory } from "./equipment";
import { ConditionPanel } from "./conditions";

export function Wizard({ id, step }: { id: string; step: StepId }) {
  const { house } = useHouse();
  const [character, setCharacter] = useState<Character | null>(null);
  const [missing, setMissing] = useState(false);
  const [issuesOpen, setIssuesOpen] = useState(false);

  useEffect(() => {
    let cancel = false;
    setMissing(false);
    void getCharacter(id).then((found) => {
      if (cancel) return;
      if (!found) setMissing(true);
      else setCharacter(found);
    });
    return () => {
      cancel = true;
    };
  }, [id]);

  useEffect(() => {
    if (!character) return;
    const handle = window.setTimeout(() => {
      void saveCharacter(character);
    }, 200);
    return () => window.clearTimeout(handle);
  }, [character]);

  const evaluation = useMemo(
    () => (character ? evaluateCharacter(character, rules, house) : null),
    [character, house],
  );
  const characterReady = Boolean(character);
  useEffect(() => {
    if (!characterReady) return;
    const anchor = takeIssueFocus();
    if (!anchor) return;
    const handle = window.setTimeout(() => {
      flashIssueAnchor(anchor);
    }, 40);
    return () => window.clearTimeout(handle);
  }, [characterReady, step]);
  const jumpToIssue = (issue: Issue) => {
    const jump = issueJump(issue);
    setIssuesOpen(false);
    if (!jump) return;
    if (jump.step !== step) {
      requestIssueFocus(jump.anchor);
      go(`/c/${id}/edit/${jump.step}`);
      return;
    }
    window.setTimeout(() => {
      flashIssueAnchor(jump.anchor);
    }, 40);
  };
  if (missing) {
    return (
      <Screen title="Missing" onBack={() => go("/")}>
        <p>That character is not on this device.</p>
      </Screen>
    );
  }
  if (!character || !evaluation) {
    return (
      <Screen title="Opening" onBack={() => go("/")}>
        <p className="muted">Opening the dossier…</p>
      </Screen>
    );
  }
  const index = STEPS.findIndex((item) => item.id === step);
  const previous = index > 0 ? STEPS[index - 1].id : null;
  const next = index < STEPS.length - 1 ? STEPS[index + 1].id : null;
  return (
    <div className="screen">
      <div className="stage">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => go("/")}>
          List
        </button>
        <div className="brand">
          <span className="kicker">
            {index + 1} / {STEPS.length}
            {character.name.trim() ? ` · ${character.name.trim()}` : ""}
          </span>
          <h1 className="top-title">{STEPS[index].label}</h1>
        </div>
        <ThemeButton />
      </header>
      <nav className="steps" aria-label="Builder steps">
        {STEPS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={item.id === step ? "step" : undefined}
            onClick={() => go(`/c/${id}/edit/${item.id}`)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <main className="main">
        {step === "concept" ? <ConceptStep character={character} onChange={setCharacter} /> : null}
        {step === "stats" ? <StatsStep character={character} onChange={setCharacter} /> : null}
        {step === "powers" ? (
          <div className="stack" data-issue-anchor="powers">
            <PowersStep character={character} onChange={setCharacter} />
            <ConditionPanel character={character} onChange={setCharacter} />
          </div>
        ) : null}
        {step === "advantages" ? <TraitStep kind="advantages" character={character} onChange={setCharacter} /> : null}
        {step === "disadvantages" ? (
          <TraitStep kind="disadvantages" character={character} onChange={setCharacter} />
        ) : null}
        {step === "weaknesses" ? <WeaknessStep character={character} onChange={setCharacter} /> : null}
        {step === "skills" ? <SkillStep character={character} onChange={setCharacter} /> : null}
        {step === "equipment" ? <EquipmentInventory character={character} onChange={setCharacter} /> : null}
        {step === "review" ? <ReviewStep character={character} onChange={setCharacter} onJump={jumpToIssue} /> : null}
      </main>
      {issuesOpen ? (
        <Overlay title="Checks" onClose={() => setIssuesOpen(false)}>
          <IssueList evaluation={evaluation} onJump={jumpToIssue} />
        </Overlay>
      ) : null}
      </div>
      <footer className="dock">
        <PointsBar evaluation={evaluation} onIssues={() => setIssuesOpen(true)} />
        <div className="row">
          <button
            type="button"
            className="ghost grow"
            onClick={() => (previous ? go(`/c/${id}/edit/${previous}`) : go("/"))}
          >
            Back
          </button>
          <button
            type="button"
            className="primary grow"
            onClick={() => (next ? go(`/c/${id}/edit/${next}`) : go(`/c/${id}/sheet`))}
          >
            {next ? "Next" : "Open sheet"}
          </button>
        </div>
      </footer>
    </div>
  );
}

function Screen({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className="screen">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={onBack}>
          List
        </button>
        <h1 className="top-title">{title}</h1>
      </header>
      <main className="main">{children}</main>
    </div>
  );
}

function ConceptStep({ character, onChange }: { character: Character; onChange: (character: Character) => void }) {
  const patch = (partial: Partial<Character>) => onChange({ ...character, ...partial, updatedAt: now() });
  return (
    <div className="stack" data-issue-anchor="concept">
      <p className="muted small">
        Unspent campaign points become Hero Points. Points past the total become Setbacks. Neither blocks saving.
      </p>
      <label className="field" data-issue-anchor="concept-name">
        Name
        <input type="text" value={character.name} onChange={(event) => patch({ name: event.target.value })} />
      </label>
      <label className="field">
        Concept
        <textarea value={character.concept} onChange={(event) => patch({ concept: event.target.value })} />
      </label>
      <label className="field">
        Public identity
        <input type="text" value={character.identity} onChange={(event) => patch({ identity: event.target.value })} />
      </label>
      <label className="field">
        Mental malfunction
        <input
          type="text"
          value={character.mentalMalfunction}
          placeholder="A drive or quirk. No point cost."
          onChange={(event) => patch({ mentalMalfunction: event.target.value })}
        />
      </label>
      <label className="field">
        Table notes
        <textarea value={character.notes} onChange={(event) => patch({ notes: event.target.value })} />
      </label>
      <h2 style={{ fontFamily: "var(--display)" }}>Campaign</h2>
      <p className="small muted">Nexara hides Occultism and keeps setting guardrails on later edits.</p>
      {(
        [
          ["general", "General / unset"],
          ["catalyst", "Catalyst"],
          ["nexara", "Nexara"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          className="choice"
          aria-pressed={(character.campaignSetting ?? "general") === id}
          onClick={() => patch({ campaignSetting: id })}
        >
          <strong>{label}</strong>
        </button>
      ))}
      {character.onboardingMeta?.gmSummary ? (
        <article className="card stack">
          <h3>GM Summary</h3>
          <pre className="gm-summary">{character.onboardingMeta.gmSummary}</pre>
        </article>
      ) : null}
      <h2 style={{ fontFamily: "var(--display)" }}>Power level</h2>
      {rules.powerLevels.map((level) => (
        <button
          key={level.name}
          type="button"
          className="choice"
          aria-pressed={character.powerLevelName === level.name}
          onClick={() => patch({ powerLevelName: level.name, campaignPoints: level.characterPoints })}
        >
          <strong>{level.name}</strong>
          <p className="small">
            {level.openEnded ? `${level.characterPoints}+` : level.characterPoints} points · guide {level.recommendedStats}{" "}
            stats / {level.recommendedPowers} powers
          </p>
        </button>
      ))}
      <div className="card stack" data-issue-anchor="concept-campaign">
        <h3>Campaign points</h3>
        <p className="small muted">The Narrator can set a total between the named scales, or above Cosmic.</p>
        <NumberStepper
          label="Campaign points"
          value={character.campaignPoints}
          min={0}
          max={200}
          onChange={(campaignPoints) => {
            const named = rules.powerLevels.find((level) => level.characterPoints === campaignPoints);
            patch({ campaignPoints, powerLevelName: named ? named.name : "Custom" });
          }}
        />
      </div>
    </div>
  );
}

function StatsStep({ character, onChange }: { character: Character; onChange: (character: Character) => void }) {
  return (
    <div className="stack" data-issue-anchor="stats">
      <p className="muted small">Each stat point costs 2. The three stats run from 0 to 5.</p>
      {rules.stats.map((stat) => (
        <article key={stat.name} className="card stack" data-issue-anchor={`stat-${stat.name}`}>
          <div className="row">
            <h2 className="grow" style={{ fontFamily: "var(--display)" }}>
              {stat.name}
            </h2>
            <span className="badge">{character.stats[stat.name] * stat.costPerPoint} pts</span>
          </div>
          <p className="small">{stat.summary}</p>
          <NumberStepper
            label={stat.name}
            value={character.stats[stat.name]}
            min={stat.min}
            max={stat.max}
            onChange={(rank) =>
              onChange({
                ...character,
                updatedAt: now(),
                stats: { ...character.stats, [stat.name]: rank },
              })
            }
          />
          {character.stats[stat.name] === 0 ? <p className="small muted">{rules.zeroStatRule}</p> : null}
        </article>
      ))}
    </div>
  );
}

function ReviewStep({
  character,
  onChange,
  onJump,
}: {
  character: Character;
  onChange: (character: Character) => void;
  onJump: (issue: Issue) => void;
}) {
  const { house } = useHouse();
  const evaluation = evaluateCharacter(character, rules, house);
  return (
    <div className="stack">
      <p className="muted small">Saved on this device whenever you change something.</p>
      <ConditionPanel character={character} onChange={onChange} />
      <article className="card stack">
        <h2>{character.name.trim() || "Unnamed"}</h2>
        <p>{character.concept || "No concept yet."}</p>
        {evaluation.statLines.map((stat) => (
          <p key={stat.name}>
            {stat.name} {stat.rank} · {stat.points}
          </p>
        ))}
        {evaluation.powerLines.map((power) => (
          <p key={power.id}>
            {power.name} {power.fixed ? "fixed" : power.level} · {power.cost}
            {power.child ? ` + ${power.child.name}` : ""}
          </p>
        ))}
        {evaluation.weaknessLines.map((weakness) => (
          <p key={weakness.id}>
            {weakness.name} · refund {weakness.refund}
          </p>
        ))}
        <p>
          Advantages {evaluation.totals.advantages} · Disadvantages {evaluation.totals.disadvantages}
        </p>
        <p>Equipment {equipmentOf(character).length} · Campaign Gear · 0 CP</p>
      </article>
      <IssueList evaluation={evaluation} onJump={onJump} />
      <button type="button" className="primary" onClick={() => go(`/c/${character.id}/sheet`)}>
        Open character sheet
      </button>
    </div>
  );
}
