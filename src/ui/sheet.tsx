import { useEffect, useMemo, useState } from "react";
import { evaluateCharacter } from "../engine/evaluate";
import { houseSummary } from "../engine/house";
import { slug, type Character } from "../model/character";
import { rules } from "../rules/load";
import { buildPdf } from "../export/pdf";
import { deliverFile } from "../export/files";
import { characterToText } from "../export/text";
import { toCharacterFile } from "../import/pipeline";
import { getCharacter } from "../storage/db";
import { useHouse } from "./houseContext";
import { ThemeButton } from "./bits";
import { go } from "./router";

export function SheetScreen({ id }: { id: string }) {
  const { house } = useHouse();
  const [character, setCharacter] = useState<Character | null>(null);
  const [missing, setMissing] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    let cancel = false;
    void getCharacter(id).then((found) => {
      if (cancel) return;
      if (!found) setMissing(true);
      else setCharacter(found);
    });
    return () => {
      cancel = true;
    };
  }, [id]);

  const evaluation = useMemo(
    () => (character ? evaluateCharacter(character, rules, house) : null),
    [character, house],
  );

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
  if (!character || !evaluation) {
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
  const shareJson = async () => {
    const body = JSON.stringify(toCharacterFile(character, house), null, 2);
    const result = await deliverFile({
      filename: `${base}.json`,
      title: character.name || "Character",
      mime: "application/json",
      text: body,
    });
    setStatus(result === "shared" ? "Share sheet opened." : "JSON downloaded.");
  };

  const derived = evaluation.derived.withPowers;
  const baseDerived = evaluation.derived.base;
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
        <ThemeButton />
      </header>
      <main className="main stack">
        <p className="sheet-name">{character.name.trim() || "Unnamed"}</p>
        <p>{character.concept.trim() || "No concept yet."}</p>
        {character.identity.trim() ? <p className="muted">Identity: {character.identity}</p> : null}
        {character.imageUrl.trim() ? (
          <p className="small muted">Portrait link, not downloaded: {character.imageUrl.trim()}</p>
        ) : null}
        <p className="small muted">{houseSummary(house)}</p>
        <div className="stat-grid">
          <div>
            <b>{evaluation.totals.total}</b>
            <span className="small muted">built</span>
          </div>
          <div>
            <b>{evaluation.totals.setbacks > 0 ? evaluation.totals.setbacks : evaluation.totals.heroPoints}</b>
            <span className="small muted">{evaluation.totals.setbacks > 0 ? "setbacks" : "hero points"}</span>
          </div>
          <div>
            <b>{evaluation.totals.heroDice}</b>
            <span className="small muted">hero dice</span>
          </div>
          <div>
            <b>{evaluation.totals.campaign}</b>
            <span className="small muted">campaign</span>
          </div>
        </div>
        <section className="card stack">
          <h2>Stats</h2>
          <div className="stat-grid">
            {evaluation.statLines.map((stat) => (
              <div key={stat.name}>
                <b>{stat.rank}</b>
                <span>
                  {stat.name} · {stat.points}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section className="card stack">
          <h2>Derived</h2>
          <div className="stat-grid">
            <Derived label="Priority" value={derived.priority} base={baseDerived.priority} />
            <Derived label="Defence" value={derived.defence} base={baseDerived.defence} />
            <Derived label="Mental" value={derived.mental_defence} base={baseDerived.mental_defence} />
            <Derived label="Soak" value={derived.soak} base={baseDerived.soak} />
            <Derived label="Hits" value={derived.hits} base={baseDerived.hits} />
          </div>
          {evaluation.derived.resultNotes.map((note) => (
            <p key={note} className="small">
              {note}
            </p>
          ))}
        </section>
        <section className="card stack">
          <h2>Movement</h2>
          <div className="move-grid">
            <div>
              <b>{evaluation.movement.lift}</b>
              <span className="small muted">lift</span>
            </div>
            <div>
              <b>{evaluation.movement.run}</b>
              <span className="small muted">run</span>
            </div>
            <div>
              <b>{evaluation.movement.jump}</b>
              <span className="small muted">jump</span>
            </div>
            <div>
              <b>{evaluation.movement.fly}</b>
              <span className="small muted">fly</span>
            </div>
            <div>
              <b>{evaluation.movement.climb}</b>
              <span className="small muted">climb</span>
            </div>
            <div>
              <b>{evaluation.movement.swim}</b>
              <span className="small muted">swim</span>
            </div>
          </div>
        </section>
        <section className="card stack">
          <h2>Powers · {evaluation.totals.powerPoints}</h2>
          {evaluation.powerLines.length === 0 ? <p className="muted">None</p> : null}
          {evaluation.powerLines.map((power) => (
            <div key={power.id}>
              <div className="row">
                <strong className="grow">
                  {power.name} {power.fixed ? "" : power.level}
                </strong>
                <span>{power.charged ? power.cost : `0 (book ${power.bookCost})`}</span>
              </div>
              {power.note ? <p className="small muted">{power.note}</p> : null}
              {power.toHit != null || power.damage != null ? (
                <p className="small">
                  To hit {power.toHit ?? "—"} · Damage {power.damage ?? "—"}
                </p>
              ) : null}
              {power.stat ? <p className="small">Stat: {power.stat}</p> : null}
              {power.styles.length ? <p className="small">Styles: {power.styles.join(", ")}</p> : null}
              {power.mods.map((mod) => (
                <p key={`${power.id}-${mod.name}-${mod.detail}`} className="small muted">
                  {mod.name} {mod.kind === "limit" ? `−${mod.amount}` : `+${mod.amount}`}
                  {mod.detail ? ` · ${mod.detail}` : ""}
                </p>
              ))}
              {power.child ? (
                <p className="small">
                  Nested {power.child.name} {power.child.fixed ? "" : power.child.level}
                  {power.child.charged ? ` · ${power.child.cost}` : " · not charged"}
                </p>
              ) : null}
            </div>
          ))}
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
        <section className="card stack">
          <h2>Advantages and disadvantages</h2>
          <p>{character.advantages.map((item) => item.name).join(", ") || "No advantages"}</p>
          <p>{character.disadvantages.map((item) => item.name).join(", ") || "No disadvantages"}</p>
        </section>
        <section className="card stack">
          <h2>Skills</h2>
          <p className="small muted">
            {evaluation.skillBudget.usedMental + evaluation.skillBudget.usedPhysical} of {evaluation.skillBudget.total} slots
            · languages {evaluation.languages}
          </p>
          {evaluation.skillLines.map((skill) => (
            <p key={`${skill.category}-${skill.skill}`}>
              <strong>{skill.skill}</strong> x{skill.multiplier}
              <span className="muted">
                {" "}
                · {skill.slots} slots · {skill.specialties.join(", ")}
              </span>
            </p>
          ))}
        </section>
        <section className="card stack">
          <h2>Mental malfunction</h2>
          <p>{character.mentalMalfunction.trim() || "None written down."}</p>
          {character.notes.trim() ? <p className="small muted">{character.notes}</p> : null}
        </section>
        {evaluation.issues.length ? (
          <section className="stack">
            {evaluation.issues.map((item, index) => (
              <p key={`${item.code}-${index}`} className={item.severity === "info" ? "issue info" : "issue"}>
                {item.message}
              </p>
            ))}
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
    </div>
  );
}

function Derived({ label, value, base }: { label: string; value: number; base: number }) {
  return (
    <div>
      <b>{value}</b>
      <span className="small">
        {label}
        {value === base ? "" : ` · base ${base}`}
      </span>
    </div>
  );
}
