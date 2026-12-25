import { useMemo, useState } from "react";
import { evaluateCharacter } from "../engine/evaluate";
import { now } from "../model/character";
import {
  CAMPAIGNS,
  COMPLICATIONS,
  DEFENSES,
  EDGES,
  INSTINCTS,
  LIFE_OPTIONS,
  MOVEMENTS,
  OFFENSES,
  POWER_SOURCES,
  TRAIT_CONFLICTS,
  WEAKNESSES_DEVASTATING,
  WEAKNESSES_STANDARD,
  traitPairLimit,
} from "../onboarding/config";
import { applyIdentity, defaultAnswers, generateStarterBuilds, type StarterBuild } from "../onboarding/generate";
import { buildGmSummary } from "../onboarding/gmSummary";
import type {
  CampaignId,
  ComplicationId,
  EdgeId,
  OnboardingAnswers,
  OnboardingIdentity,
} from "../onboarding/types";
import { rules } from "../rules/load";
import { saveCharacter } from "../storage/db";
import { ThemeButton } from "./bits";
import { useHouse } from "./houseContext";
import { go } from "./router";

type Stage = 1 | 2 | 3;

const EMPTY_IDENTITY: OnboardingIdentity = {
  name: "",
  realName: "",
  playerName: "",
  mentalMalfunction: "",
  description: "",
};

export function OnboardingScreen() {
  const { house } = useHouse();
  const [stage, setStage] = useState<Stage>(1);
  const [answers, setAnswers] = useState<OnboardingAnswers>(() => defaultAnswers("catalyst", 30));
  const [identity, setIdentity] = useState<OnboardingIdentity>(EMPTY_IDENTITY);
  const [focus, setFocus] = useState(0);
  const [copied, setCopied] = useState("");
  const [showDevastating] = useState(false);

  const builds = useMemo(() => (stage === 3 ? generateStarterBuilds(answers) : []), [answers, stage]);
  const current = builds[focus] ?? builds[0];
  const pairLimit = traitPairLimit(answers.tier);

  const patch = (partial: Partial<OnboardingAnswers>) => setAnswers((currentAnswers) => ({ ...currentAnswers, ...partial }));

  const setCampaign = (campaign: CampaignId) => {
    const next = defaultAnswers(campaign, CAMPAIGNS[campaign].tier);
    setAnswers({
      ...next,
      instinct: answers.instinct,
      offense: answers.offense,
      defense: answers.defense,
      movement: answers.movement,
      complexity: answers.complexity,
    });
  };

  const sources = POWER_SOURCES.filter((item) => item.campaigns.includes(answers.campaign));
  const lives = LIFE_OPTIONS[answers.campaign];
  const advantageNames = answers.edges.map((id) => EDGES.find((edge) => edge.id === id)?.advantage ?? "");
  const complications = COMPLICATIONS.filter((item) => {
    if (item.sources && !item.sources.includes(answers.powerSource)) return false;
    return !TRAIT_CONFLICTS.some(
      (conflict) => advantageNames.includes(conflict.advantage) && conflict.disadvantage === item.disadvantage,
    );
  });

  const toggleEdge = (id: EdgeId) => {
    setAnswers((currentAnswers) => {
      const has = currentAnswers.edges.includes(id);
      let edges = has ? currentAnswers.edges.filter((item) => item !== id) : [...currentAnswers.edges, id];
      if (edges.length > pairLimit) edges = edges.slice(edges.length - pairLimit);
      const names = edges.map((edgeId) => EDGES.find((edge) => edge.id === edgeId)?.advantage ?? "");
      const complicationsNext = currentAnswers.complications.filter((compId) => {
        const disadvantage = COMPLICATIONS.find((item) => item.id === compId)?.disadvantage ?? "";
        return !TRAIT_CONFLICTS.some((conflict) => names.includes(conflict.advantage) && conflict.disadvantage === disadvantage);
      });
      return { ...currentAnswers, edges, complications: complicationsNext };
    });
  };

  const toggleComplication = (id: ComplicationId) => {
    setAnswers((currentAnswers) => {
      const has = currentAnswers.complications.includes(id);
      let complicationsNext = has
        ? currentAnswers.complications.filter((item) => item !== id)
        : [...currentAnswers.complications, id];
      if (complicationsNext.length > pairLimit) complicationsNext = complicationsNext.slice(complicationsNext.length - pairLimit);
      return { ...currentAnswers, complications: complicationsNext };
    });
  };

  const stage1Ready =
    Boolean(answers.campaign) &&
    Boolean(answers.powerSource) &&
    Boolean(answers.lifeOffClock) &&
    answers.edges.length >= 1 &&
    answers.edges.length === answers.complications.length;
  const stage2Ready = Boolean(answers.instinct && answers.offense && answers.defense && answers.movement && answers.complexity);

  const loadBuild = async (build: StarterBuild) => {
    const character = applyIdentity(build.character, identity, answers);
    const gmSummary = buildGmSummary({
      character,
      answers,
      variant: build.variant,
      flags: build.flags,
    });
    character.onboardingMeta = {
      campaign: answers.campaign,
      tier: answers.tier,
      answers: { ...answers },
      hs4Status: answers.hs4Status,
      chosenVariant: build.variant,
      gmSummary,
      flags: build.flags,
      generatedAt: now(),
    };
    character.notes = [character.notes, gmSummary].filter(Boolean).join("\n\n");
    character.campaignSetting = answers.campaign;
    await saveCharacter(character);
    go(`/c/${character.id}/edit/review`);
  };

  const copySummary = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("GM Summary copied.");
    } catch {
      setCopied("Copy failed. Select the summary text instead.");
    }
  };

  return (
    <div className="screen">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => go("/")}>
          List
        </button>
        <div className="brand">
          <span className="kicker">New Player Wizard · Stage {stage} of 3</span>
          <h1 className="top-title">{stage === 1 ? "World & Vibe" : stage === 2 ? "Combat & Powers" : "Confirm"}</h1>
        </div>
        <ThemeButton />
      </header>
      <main className="main stack">
        {stage === 1 ? (
          <>
            <p className="muted small">Answer in plain language. The wizard builds a legal starter you can still edit.</p>
            <h2>Which world is your hero from?</h2>
            {(["catalyst", "nexara"] as const).map((campaign) => (
              <button
                key={campaign}
                type="button"
                className="choice"
                aria-pressed={answers.campaign === campaign}
                onClick={() => setCampaign(campaign)}
              >
                <strong>{CAMPAIGNS[campaign].label}</strong>
                <p className="small">{CAMPAIGNS[campaign].blurb}</p>
                <p className="small muted">Starting points: {CAMPAIGNS[campaign].tier}</p>
              </button>
            ))}
            <h2>Where do your powers come from?</h2>
            {sources.map((source) => (
              <button
                key={source.id}
                type="button"
                className="choice"
                aria-pressed={answers.powerSource === source.id}
                onClick={() => patch({ powerSource: source.id })}
              >
                <strong>{answers.campaign === "nexara" ? source.nexara : source.catalyst}</strong>
              </button>
            ))}
            <h2>When you're not saving the day, who are you?</h2>
            {lives.map((life) => (
              <button
                key={life.id}
                type="button"
                className="choice"
                aria-pressed={answers.lifeOffClock === life.id}
                onClick={() => patch({ lifeOffClock: life.id })}
              >
                <strong>{life.label}</strong>
                <p className="small">{life.hook}</p>
              </button>
            ))}
            {answers.campaign === "nexara" ? (
              <article className="card stack">
                <h3>Harmony Score Assessment (Form HS-4)</h3>
                <p className="small muted">
                  Form HS-4 stays a separate GM form. This wizard does not score Harmony, show brackets, or apply a caste
                  modifier.
                </p>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => patch({ hs4Status: "completed" })}
                >
                  I'll complete HS-4 separately
                </button>
                <button type="button" className="ghost" onClick={() => patch({ hs4Status: "skipped" })}>
                  Skip for now
                </button>
                <p className="small">Status: {answers.hs4Status === "not_offered" ? "offered" : answers.hs4Status}</p>
              </article>
            ) : null}
            <h2>What's your edge outside a straight fight?</h2>
            <p className="small muted">Pick {pairLimit === 1 ? "1" : `up to ${pairLimit}`}.</p>
            {EDGES.map((edge) => (
              <button
                key={edge.id}
                type="button"
                className="choice"
                aria-pressed={answers.edges.includes(edge.id)}
                onClick={() => toggleEdge(edge.id)}
              >
                <strong>{edge.label}</strong>
                <p className="small">{edge.advantage}</p>
              </button>
            ))}
            <h2>What complicates your hero's life?</h2>
            {complications.map((item) => (
              <button
                key={item.id}
                type="button"
                className="choice"
                aria-pressed={answers.complications.includes(item.id)}
                onClick={() => toggleComplication(item.id)}
              >
                <strong>{item.label}</strong>
                <p className="small">{item.disadvantage}</p>
              </button>
            ))}
            <article className="card stack">
              <h3>Classic comic-book weakness</h3>
              <p className="small muted">Optional. Default is off. A weakness refunds Power Points.</p>
              <button
                type="button"
                className="choice"
                aria-pressed={answers.weakness == null}
                onClick={() => patch({ weakness: null })}
              >
                <strong>No weakness</strong>
              </button>
              {(showDevastating ? [...WEAKNESSES_STANDARD, ...WEAKNESSES_DEVASTATING] : WEAKNESSES_STANDARD).map((weakness) => (
                <button
                  key={weakness.name}
                  type="button"
                  className="choice"
                  aria-pressed={answers.weakness?.name === weakness.name}
                  onClick={() => patch({ weakness: { name: weakness.name, source: answers.weakness?.source ?? "" } })}
                >
                  <strong>{weakness.label}</strong>
                  <p className="small">Refund {weakness.refund}</p>
                </button>
              ))}
              {answers.weakness ? (
                <label className="field">
                  What is the source?
                  <input
                    type="text"
                    value={answers.weakness.source}
                    placeholder="fire, a mineral, sunlight…"
                    onChange={(event) =>
                      patch({ weakness: { name: answers.weakness?.name ?? "Vulnerability", source: event.target.value } })
                    }
                  />
                </label>
              ) : null}
            </article>
          </>
        ) : null}

        {stage === 2 ? (
          <>
            <h2>When trouble starts, what's your first instinct?</h2>
            {INSTINCTS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="choice"
                aria-pressed={answers.instinct === item.id}
                onClick={() => patch({ instinct: item.id })}
              >
                <strong>{item.label}</strong>
              </button>
            ))}
            <h2>How do you take down a threat?</h2>
            {OFFENSES.map((item) => (
              <button
                key={item.id}
                type="button"
                className="choice"
                aria-pressed={answers.offense === item.id}
                onClick={() => patch({ offense: item.id })}
              >
                <strong>{item.label}</strong>
              </button>
            ))}
            <h2>How do you stay in the fight?</h2>
            {DEFENSES.map((item) => (
              <button
                key={item.id}
                type="button"
                className="choice"
                aria-pressed={answers.defense === item.id}
                onClick={() => patch({ defense: item.id })}
              >
                <strong>{item.label}</strong>
              </button>
            ))}
            <h2>How do you get around?</h2>
            {MOVEMENTS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="choice"
                aria-pressed={answers.movement === item.id}
                onClick={() => patch({ movement: item.id })}
              >
                <strong>{item.label}</strong>
              </button>
            ))}
            <h2>How complex should your starter hero be?</h2>
            <button
              type="button"
              className="choice"
              aria-pressed={answers.complexity === "streamlined"}
              onClick={() => patch({ complexity: "streamlined" })}
            >
              <strong>Streamlined (Recommended)</strong>
              <p className="small">A few strong core powers, with leftover points banked as Hero Points.</p>
            </button>
            <button
              type="button"
              className="choice"
              aria-pressed={answers.complexity === "toolbox"}
              onClick={() => patch({ complexity: "toolbox" })}
            >
              <strong>Toolbox</strong>
              <p className="small">More lighter powers and a couple of utility picks.</p>
            </button>
          </>
        ) : null}

        {stage === 3 ? (
          <>
            <p className="muted small">Pick a starter. Every field stays editable after you load it.</p>
            <label className="field">
              Hero name
              <input type="text" value={identity.name} onChange={(event) => setIdentity({ ...identity, name: event.target.value })} />
            </label>
            <label className="field">
              Real name
              <input
                type="text"
                value={identity.realName}
                onChange={(event) => setIdentity({ ...identity, realName: event.target.value })}
              />
            </label>
            <label className="field">
              Player name
              <input
                type="text"
                value={identity.playerName}
                onChange={(event) => setIdentity({ ...identity, playerName: event.target.value })}
              />
            </label>
            <label className="field">
              Mental malfunction
              <input
                type="text"
                value={identity.mentalMalfunction}
                onChange={(event) => setIdentity({ ...identity, mentalMalfunction: event.target.value })}
              />
            </label>
            <label className="field">
              Description
              <textarea
                value={identity.description}
                onChange={(event) => setIdentity({ ...identity, description: event.target.value })}
              />
            </label>
            {builds.map((build, index) => {
              const evaluation = evaluateCharacter(build.character, rules, house);
              const summary = buildGmSummary({
                character: build.character,
                answers,
                variant: build.variant,
                flags: build.flags,
              });
              return (
                <article key={build.variant} className={`card stack${index === focus ? " onboarding-focus" : ""}`}>
                  <h2>{build.title}</h2>
                  <p>{build.concept}</p>
                  <p className="small">{build.summary}</p>
                  <p>
                    Brawn {build.character.stats.Brawn} · Agility {build.character.stats.Agility} · Mind {build.character.stats.Mind}{" "}
                    ({evaluation.totals.statPoints} CP)
                  </p>
                  {evaluation.powerLines.map((power) => (
                    <p key={power.id} className="small">
                      {power.name} {power.fixed ? "fixed" : power.level} · {power.cost} CP
                      {power.note ? ` · ${power.note}` : ""}
                    </p>
                  ))}
                  <p className="small">
                    Skills:{" "}
                    {[...build.character.skills.mental, ...build.character.skills.physical]
                      .map((skill) => `${skill.skill} ${skill.slots}`)
                      .join(", ")}
                  </p>
                  <p className="small">
                    {build.character.advantages.map((item) => item.name).join(", ")} /{" "}
                    {build.character.disadvantages.map((item) => item.name).join(", ")}
                  </p>
                  {build.character.weaknesses.length ? (
                    <p className="small">Weakness: {build.character.weaknesses.map((item) => item.name).join(", ")}</p>
                  ) : null}
                  <p>
                    {evaluation.totals.statPoints} + {evaluation.totals.powerPoints} − {evaluation.totals.weaknessRefund} ={" "}
                    {evaluation.totals.total} / {answers.tier} · {evaluation.totals.heroPoints} Hero Points
                  </p>
                  <p className="small">
                    Priority {evaluation.derived.withPowers.priority} · Defence {evaluation.derived.withPowers.defence} · Mental
                    Defence {evaluation.derived.withPowers.mental_defence} · Soak {evaluation.derived.withPowers.soak} · Hits{" "}
                    {evaluation.derived.withPowers.hits}
                  </p>
                  <p className="small muted">Does this look like what you want?</p>
                  <button type="button" className="primary" onClick={() => void loadBuild(build)}>
                    Yes, load this build
                  </button>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => setFocus((focus + 1) % builds.length)}
                  >
                    Show me another option
                  </button>
                  <button type="button" className="ghost" onClick={() => setStage(1)}>
                    Change my answers
                  </button>
                  <details>
                    <summary>GM Summary</summary>
                    <pre className="gm-summary">{summary}</pre>
                    <button type="button" className="ghost" onClick={() => void copySummary(summary)}>
                      Copy GM Summary
                    </button>
                  </details>
                </article>
              );
            })}
            {copied ? <p className="small">{copied}</p> : null}
            {current ? <p className="small muted">Showing {current.title}.</p> : null}
          </>
        ) : null}
      </main>
      <footer className="dock">
        <div className="row">
          <button
            type="button"
            className="ghost grow"
            onClick={() => (stage === 1 ? go("/") : setStage((stage - 1) as Stage))}
          >
            Back
          </button>
          {stage < 3 ? (
            <button
              type="button"
              className="primary grow"
              disabled={stage === 1 ? !stage1Ready : !stage2Ready}
              onClick={() => {
                if (stage === 1 && answers.campaign === "nexara" && answers.hs4Status === "not_offered") {
                  patch({ hs4Status: "skipped" });
                }
                setStage((stage + 1) as Stage);
                setFocus(0);
              }}
            >
              Next
            </button>
          ) : (
            <button type="button" className="primary grow" onClick={() => go("/")}>
              Done
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
