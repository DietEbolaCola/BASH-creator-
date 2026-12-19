import { useEffect, useState } from "react";
import { evaluateCharacter } from "../engine/evaluate";
import { createCharacter, now, slug, uid, type Character } from "../model/character";
import { rules } from "../rules/load";
import { sampleToCharacter } from "../model/sample";
import { deliverFile } from "../export/files";
import { toCharacterFile } from "../import/pipeline";
import { deleteCharacter, listCharacters, saveCharacter } from "../storage/db";
import { useHouse } from "./houseContext";
import { Overlay, ThemeButton } from "./bits";
import { go } from "./router";

export function ListScreen() {
  const { house } = useHouse();
  const [characters, setCharacters] = useState<Character[] | null>(null);
  const [active, setActive] = useState<Character | null>(null);
  const [renaming, setRenaming] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const refresh = async () => setCharacters(await listCharacters());
  useEffect(() => {
    void refresh();
  }, []);

  const create = async () => {
    const character = createCharacter(rules);
    await saveCharacter(character);
    go(`/c/${character.id}/edit/concept`);
  };

  const addSamples = async () => {
    const existing = new Set((characters ?? []).map((character) => character.name));
    for (const sample of rules.samples) {
      if (existing.has(sample.name)) continue;
      const character = sampleToCharacter(sample);
      character.id = uid();
      await saveCharacter(character);
    }
    await refresh();
  };

  return (
    <div className="screen">
      <header className="topbar">
        <div className="brand">
          <span className="kicker">Offline</span>
          <h1>BASH Creator</h1>
        </div>
        <button type="button" className="icon-btn" onClick={() => go("/settings")}>
          Rules
        </button>
        <ThemeButton />
      </header>
      <main className="main stack">
        <p className="muted">A phone sheet for one table. Portrait wiki lookup is the only optional network call.</p>
        <button type="button" className="primary" onClick={() => void create()}>
          New character
        </button>
        <button type="button" className="ghost" onClick={() => go("/import")}>
          Import
        </button>
        {characters && characters.length === 0 ? (
          <div className="empty stack">
            <h2 style={{ fontFamily: "var(--display)" }}>No dossiers yet</h2>
            <p className="muted">Start a character, or drop in the three sample heroes to see a finished sheet.</p>
            <button type="button" className="ghost" onClick={() => void addSamples()}>
              Add sample heroes
            </button>
          </div>
        ) : null}
        {characters?.map((character) => {
          const evaluation = evaluateCharacter(character, rules, house);
          const label = evaluation.totals.setbacks > 0 ? `${evaluation.totals.setbacks} setbacks` : `${evaluation.totals.heroPoints} hero points`;
          return (
            <article key={character.id} className="card stack">
              <button type="button" className="choice" onClick={() => go(`/c/${character.id}/edit/concept`)}>
                <strong>{character.name.trim() || "Unnamed character"}</strong>
                <p className="small muted">{character.concept.trim() || "No concept"}</p>
                <p className="small">
                  {character.powerLevelName} · {evaluation.totals.total} built · {label}
                </p>
              </button>
              <div className="row">
                <button type="button" className="ghost grow" onClick={() => go(`/c/${character.id}/sheet`)}>
                  Sheet
                </button>
                <button
                  type="button"
                  className="ghost grow"
                  onClick={() => {
                    setActive(character);
                    setRenaming(character.name);
                    setConfirmDelete(false);
                  }}
                >
                  More
                </button>
              </div>
            </article>
          );
        })}
        {characters && characters.length > 0 ? (
          <button type="button" className="ghost" onClick={() => void addSamples()}>
            Add sample heroes
          </button>
        ) : null}
      </main>
      {active ? (
        <Overlay
          title={active.name.trim() || "Character"}
          onClose={() => {
            setActive(null);
            setConfirmDelete(false);
          }}
        >
          <div className="stack">
            <label className="field">
              Rename
              <input type="text" value={renaming} onChange={(event) => setRenaming(event.target.value)} />
            </label>
            <button
              type="button"
              className="primary"
              onClick={() => {
                const next = { ...active, name: renaming, updatedAt: now() };
                void saveCharacter(next).then(refresh);
                setActive(null);
              }}
            >
              Save name
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                const copy = {
                  ...structuredClone(active),
                  id: uid(),
                  name: `Copy of ${active.name || "character"}`,
                  createdAt: now(),
                  updatedAt: now(),
                };
                void saveCharacter(copy).then(refresh);
                setActive(null);
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                const body = JSON.stringify(toCharacterFile(active, house), null, 2);
                void deliverFile({
                  filename: `${slug(active.name || "character")}.json`,
                  title: active.name || "Character",
                  mime: "application/json",
                  text: body,
                });
              }}
            >
              Export JSON
            </button>
            {confirmDelete ? (
              <button
                type="button"
                className="danger"
                onClick={() => {
                  void deleteCharacter(active.id).then(refresh);
                  setActive(null);
                }}
              >
                Delete forever
              </button>
            ) : (
              <button type="button" className="danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
          </div>
        </Overlay>
      ) : null}
    </div>
  );
}
