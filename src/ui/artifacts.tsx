import { useState } from "react";
import { artifactsOf, blankArtifact, now, type Artifact, type Character } from "../model/character";
import { Overlay } from "./bits";

function patchArtifacts(character: Character, artifacts: Artifact[]): Character {
  return { ...character, artifacts, updatedAt: now() };
}

export function ArtifactList({
  character,
  onChange,
}: {
  character: Character;
  onChange: (character: Character) => void;
}) {
  const artifacts = artifactsOf(character);
  const [editing, setEditing] = useState<Artifact | null>(null);
  const [creating, setCreating] = useState(false);

  const save = (artifact: Artifact) => {
    const exists = artifacts.some((item) => item.id === artifact.id);
    const next = exists ? artifacts.map((item) => (item.id === artifact.id ? artifact : item)) : [...artifacts, artifact];
    onChange(patchArtifacts(character, next));
    setEditing(null);
    setCreating(false);
  };

  return (
    <div className="stack">
      <p className="small muted">Campaign Gear · 0 CP. These items stay off the point total.</p>
      {artifacts.length === 0 ? <p className="muted">No artifacts yet.</p> : null}
      {artifacts.map((artifact) => (
        <article key={artifact.id} className="card stack">
          <div className="row">
            <strong className="grow">{artifact.name.trim() || "Unnamed artifact"}</strong>
            <span className="badge">{artifact.equipped ? "Equipped" : "Packed"}</span>
          </div>
          <p className="small muted">
            {artifact.bonusDiceCount ? `+${artifact.bonusDiceCount}d6${artifact.bonusDiceExplode ? " exploding" : ""}` : "No bonus dice"}
            {artifact.diceMod ? ` · dice ${artifact.diceMod > 0 ? "+" : ""}${artifact.diceMod}` : ""}
            {artifact.multiplierMod ? ` · x${artifact.multiplierMod > 0 ? "+" : ""}${artifact.multiplierMod}` : ""}
            {artifact.resultMod ? ` · result ${artifact.resultMod > 0 ? "+" : ""}${artifact.resultMod}` : ""}
          </p>
          {artifact.notes.trim() ? <p className="small">{artifact.notes}</p> : null}
          <div className="row">
            <button
              type="button"
              className="ghost grow"
              aria-pressed={artifact.equipped}
              onClick={() =>
                onChange(
                  patchArtifacts(
                    character,
                    artifacts.map((item) => (item.id === artifact.id ? { ...item, equipped: !item.equipped } : item)),
                  ),
                )
              }
            >
              {artifact.equipped ? "Unequip" : "Equip"}
            </button>
            <button type="button" className="ghost grow" onClick={() => setEditing(artifact)}>
              Edit
            </button>
          </div>
        </article>
      ))}
      <button type="button" className="primary" onClick={() => setCreating(true)}>
        Add artifact
      </button>
      {creating || editing ? (
        <ArtifactForm
          artifact={editing ?? blankArtifact()}
          onCancel={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSave={save}
          onDelete={
            editing
              ? () => {
                  onChange(patchArtifacts(character, artifacts.filter((item) => item.id !== editing.id)));
                  setEditing(null);
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}

function ArtifactForm({
  artifact,
  onSave,
  onCancel,
  onDelete,
}: {
  artifact: Artifact;
  onSave: (artifact: Artifact) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState(artifact);
  const set = (partial: Partial<Artifact>) => setDraft({ ...draft, ...partial });
  return (
    <Overlay title={artifact.name.trim() ? "Edit artifact" : "New artifact"} onClose={onCancel}>
      <div className="stack">
        <label className="field">
          Name
          <input
            type="text"
            value={draft.name}
            placeholder="e.g., Starblade"
            onChange={(event) => set({ name: event.target.value })}
          />
        </label>
        <button type="button" className="toggle card" aria-pressed={draft.equipped} onClick={() => set({ equipped: !draft.equipped })}>
          <span>
            <strong>Equipped</strong>
            <p className="small muted">Equipped artifacts start active in the Roll Calculator.</p>
          </span>
          <span className="switch" data-on={draft.equipped ? "true" : "false"} />
        </button>
        <label className="field">
          Bonus dice
          <input
            type="number"
            min={0}
            max={10}
            value={draft.bonusDiceCount}
            onChange={(event) => set({ bonusDiceCount: Math.max(0, Math.round(Number(event.target.value) || 0)) })}
          />
        </label>
        <button
          type="button"
          className="toggle card"
          aria-pressed={draft.bonusDiceExplode}
          onClick={() => set({ bonusDiceExplode: !draft.bonusDiceExplode })}
        >
          <span>
            <strong>Bonus dice explode</strong>
            <p className="small muted">Pairs explode on doubles. A single leftover die explodes on 6.</p>
          </span>
          <span className="switch" data-on={draft.bonusDiceExplode ? "true" : "false"} />
        </button>
        <SignedField label="Dice modifier" value={draft.diceMod} onChange={(diceMod) => set({ diceMod })} />
        <SignedField label="Multiplier modifier" value={draft.multiplierMod} onChange={(multiplierMod) => set({ multiplierMod })} />
        <SignedField label="Result modifier" value={draft.resultMod} onChange={(resultMod) => set({ resultMod })} />
        <label className="field">
          Notes
          <textarea value={draft.notes} onChange={(event) => set({ notes: event.target.value })} />
        </label>
        <button type="button" className="primary" onClick={() => onSave(draft)}>
          Save artifact
        </button>
        {onDelete ? (
          <button type="button" className="danger" onClick={onDelete}>
            Delete artifact
          </button>
        ) : null}
      </div>
    </Overlay>
  );
}

function SignedField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <div>
      <p>{label}</p>
      <div className="stepper" role="group" aria-label={label}>
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => onChange(value - 1)}>
          −
        </button>
        <span className="stat-value">{value}</span>
        <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
