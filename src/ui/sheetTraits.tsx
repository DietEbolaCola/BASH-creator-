import {
  anyAdvantageUsed,
  distinctNote,
  isAdvantageUsed,
  isLimitedUseAdvantage,
  limitedUseLabel,
  resetIssueUses,
  toggleAdvantageUsed,
  traitSummary,
} from "../model/advantages";
import type { Character } from "../model/character";
import { rules } from "../rules/load";

export function SheetTraits({
  character,
  onChange,
}: {
  character: Character;
  onChange: (character: Character) => void;
}) {
  const usedAny = anyAdvantageUsed(character);
  return (
    <>
      <section className="card stack">
        <div className="row trait-head">
          <h2 className="grow">Advantages</h2>
          {usedAny ? (
            <button type="button" className="text-btn reset-uses" onClick={() => onChange(resetIssueUses(character))}>
              Reset Issue Uses
            </button>
          ) : null}
        </div>
        {character.advantages.length === 0 ? <p className="muted">None</p> : null}
        {character.advantages.map((item) => {
          const def = rules.advantageByName.get(item.name);
          const summary = traitSummary(rules, "advantages", item.name);
          const note = distinctNote(summary, item.note);
          const trackable = isLimitedUseAdvantage(def, item.note);
          const used = isAdvantageUsed(item);
          const limit = limitedUseLabel(def, item.note);
          const body = (
            <>
              <div className="row trait-title">
                <strong className="grow">{item.name}</strong>
                {trackable ? (
                  <span className={`status-pill${used ? " used" : ""}`}>{used ? `Used · ${limit}` : "Available"}</span>
                ) : null}
                {used ? (
                  <span className="used-check" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </div>
              {summary ? <p className="small">{summary}</p> : null}
              {note ? <p className="small muted">{note}</p> : null}
            </>
          );
          if (!trackable) {
            return (
              <article key={item.id} className="trait-card">
                {body}
              </article>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              className={`trait-card trackable${used ? " used" : ""}`}
              aria-pressed={used}
              aria-label={`${item.name}: ${used ? `Used, ${limit}` : "Available"}. Tap to ${used ? "mark available" : "mark used"}.`}
              onClick={() => onChange(toggleAdvantageUsed(character, item.id))}
            >
              {body}
            </button>
          );
        })}
      </section>
      <section className="card stack">
        <h2>Disadvantages</h2>
        {character.disadvantages.length === 0 ? <p className="muted">None</p> : null}
        {character.disadvantages.map((item) => {
          const summary = traitSummary(rules, "disadvantages", item.name);
          const note = distinctNote(summary, item.note);
          return (
            <article key={item.id} className="trait-card">
              <strong>{item.name}</strong>
              {summary ? <p className="small">{summary}</p> : null}
              {note ? <p className="small muted">{note}</p> : null}
            </article>
          );
        })}
      </section>
    </>
  );
}
