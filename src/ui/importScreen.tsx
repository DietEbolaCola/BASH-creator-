import { useState } from "react";
import { ImportError, importDocument, type ImportResult } from "../import/pipeline";
import { rules } from "../rules/load";
import { saveCharacter } from "../storage/db";
import { go } from "./router";

function parseRaw(raw: string): { result: ImportResult | null; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { result: null, error: "Paste the JSON, or choose a file." };
  try {
    return { result: importDocument(JSON.parse(trimmed), rules), error: "" };
  } catch (error) {
    if (error instanceof ImportError) return { result: null, error: error.message };
    return { result: null, error: "That text is not valid JSON." };
  }
}

export function ImportScreen() {
  const stored = sessionStorage.getItem("bash-creator-import") ?? "";
  const [raw, setRaw] = useState(stored);
  const [attempted, setAttempted] = useState(stored.trim().length > 0);
  const [state, setState] = useState(() => parseRaw(stored));

  const read = (text: string) => {
    setRaw(text);
    setAttempted(true);
    sessionStorage.setItem("bash-creator-import", text);
    setState(parseRaw(text));
  };

  return (
    <div className="screen">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => go("/")}>
          List
        </button>
        <div className="brand">
          <span className="kicker">{state.result?.label ?? "JSON"}</span>
          <h1 className="top-title">Import</h1>
        </div>
      </header>
      <main className="main stack">
        <p className="muted small">
          Paste the JSON bashcreator.net puts on the clipboard, or choose a .json or .txt file. Nothing is downloaded.
        </p>
        <label className="field">
          JSON
          <textarea value={raw} onChange={(event) => setRaw(event.target.value)} placeholder='{"name":"…"}' />
        </label>
        <button type="button" className="primary" onClick={() => read(raw)}>
          Read this JSON
        </button>
        <label className="ghost text-btn" style={{ display: "grid", placeItems: "center" }}>
          Choose a .json or .txt file
          <input
            type="file"
            accept=".json,.txt,application/json,text/plain"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void file.text().then(read);
              event.target.value = "";
            }}
          />
        </label>
        {attempted && state.error ? <p className="issue">{state.error}</p> : null}
        {state.result ? <Review result={state.result} /> : null}
      </main>
    </div>
  );
}

function Review({ result }: { result: ImportResult }) {
  return (
    <div className="stack">
      <article className="card stack">
        <h2>{result.character.name || "Unnamed import"}</h2>
        <p className="small muted">{result.character.concept}</p>
        <p className="small">
          {result.character.powers.length} powers · {result.character.advantages.length} advantages ·{" "}
          {result.character.disadvantages.length} disadvantages
        </p>
      </article>
      {result.warnings.map((warning) => (
        <p key={warning} className="issue">
          {warning}
        </p>
      ))}
      {result.unmapped.length ? (
        <article className="card stack">
          <h3>Not mapped</h3>
          {result.unmapped.map((item) => (
            <p key={item} className="small">
              {item}
            </p>
          ))}
        </article>
      ) : (
        <p className="muted">Every recognized field landed on the character.</p>
      )}
      <button
        type="button"
        className="primary"
        onClick={() => {
          void saveCharacter(result.character).then(() => {
            sessionStorage.removeItem("bash-creator-import");
            go(`/c/${result.character.id}/edit/review`);
          });
        }}
      >
        Save character
      </button>
      <button
        type="button"
        className="ghost"
        onClick={() => {
          sessionStorage.removeItem("bash-creator-import");
          go("/");
        }}
      >
        Discard
      </button>
    </div>
  );
}
