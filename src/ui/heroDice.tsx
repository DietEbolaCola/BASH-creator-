import { now, type Character } from "../model/character";
import { heroDiceOf } from "../model/play";

export function HeroDiceControls({
  character,
  starting,
  onChange,
}: {
  character: Character;
  starting: number;
  onChange: (character: Character) => void;
}) {
  const current = heroDiceOf(character, starting);
  const set = (heroDice: number) => onChange({ ...character, heroDice: Math.max(0, heroDice), updatedAt: now() });
  return (
    <div className="hero-dice">
      <button type="button" className="nudge" aria-label="Spend a Hero Die" disabled={current <= 0} onClick={() => set(current - 1)}>
        −
      </button>
      <div>
        <b>{current}</b>
        <span className="small muted">hero dice</span>
      </div>
      <button type="button" className="nudge" aria-label="Add a Hero Die" onClick={() => set(current + 1)}>
        +
      </button>
      {current !== starting ? (
        <button type="button" className="text-btn hero-reset" onClick={() => set(starting)}>
          Reset to {starting}
        </button>
      ) : null}
    </div>
  );
}
