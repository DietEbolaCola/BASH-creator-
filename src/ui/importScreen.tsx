import { useEffect, useState } from "react";
import {
  formatImportSummary,
  importText,
  importTexts,
  matchingCount,
  planImports,
  summarizeApply,
  type DuplicateMode,
  type ImportFailure,
  type ParsedImport,
} from "../import/batch";
import type { ImportResult } from "../import/pipeline";
import type { Character } from "../model/character";
import { rules } from "../rules/load";
import { listCharacters, saveCharacter } from "../storage/db";
import { ThemeButton } from "./bits";
import { go } from "./router";

function emptyParse(): ParsedImport {
  return { results: [], failures: [] };
}

export function ImportScreen() {
  const stored = sessionStorage.getItem("bash-creator-import") ?? "";
  const [raw, setRaw] = useState(stored);
  const [attempted, setAttempted] = useState(stored.trim().length > 0);
  const [parsed, setParsed] = useState<ParsedImport>(() => (stored.trim() ? importText(stored, rules) : emptyParse()));
  const [existing, setExisting] = useState<Character[]>([]);
  const [mode, setMode] = useState<DuplicateMode>("update");
  const [summary, setSummary] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void listCharacters().then(setExisting);
  }, []);

  const applyParsed = (next: ParsedImport, text?: string) => {
    setAttempted(true);
    setSummary("");
    setParsed(next);
    if (text != null) {
      setRaw(text);
      sessionStorage.setItem("bash-creator-import", text);
    }
  };

  const readPaste = (text: string) => {
    applyParsed(importText(text, rules), text);
  };

  const readFiles = async (fileList: FileList | null) => {
    const files = fileList ? [...fileList] : [];
    if (files.length === 0) return;
    const texts = await Promise.all(files.map(async (file) => ({ name: file.name, text: await file.text() })));
    if (texts.length === 1) {
      applyParsed(importTexts(texts, rules), texts[0]?.text ?? "");
      return;
    }
    applyParsed(importTexts(texts, rules));
  };

  const incoming = parsed.results.map((result) => result.character);
  const matches = matchingCount(incoming, existing);
  const single = parsed.results.length === 1 && parsed.failures.length === 0 ? parsed.results[0] : null;

  const saveAll = async () => {
    if (parsed.results.length === 0) return;
    setSaving(true);
    try {
      const roster = await listCharacters();
      const plans = planImports(incoming, roster, mode);
      for (const plan of plans) await saveCharacter(plan.character);
      sessionStorage.removeItem("bash-creator-import");
      const nextSummary = summarizeApply(plans, parsed.failures.length);
      if (single && plans.length === 1 && parsed.failures.length === 0) {
        go(`/c/${plans[0]?.character.id}/edit/review`);
        return;
      }
      setExisting(await listCharacters());
      setSummary(formatImportSummary(nextSummary, parsed.failures));
      setParsed(emptyParse());
      setRaw("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="screen">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => go("/")}>
          List
        </button>
        <div className="brand">
          <span className="kicker">{single?.label ?? (parsed.results.length > 1 ? "Party" : "JSON")}</span>
          <h1 className="top-title">Import</h1>
        </div>
        <ThemeButton />
      </header>
      <main className="main stack">
        <p className="muted small">
          Choose one or more .json files from this phone, or paste JSON. A file can be one character, a bashcreator.net
          export, or a Party Bundle. Nothing is downloaded.
        </p>
        <label className="field">
          JSON
          <textarea value={raw} onChange={(event) => setRaw(event.target.value)} placeholder='{"name":"…"}' />
        </label>
        <button type="button" className="primary" onClick={() => readPaste(raw)}>
          Read this JSON
        </button>
        <label className="ghost text-btn" style={{ display: "grid", placeItems: "center" }}>
          Choose .json files
          <input
            type="file"
            accept=".json,.txt,application/json,text/plain"
            multiple
            hidden
            onChange={(event) => {
              void readFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        {summary ? (
          <article className="card stack">
            <h2>Import summary</h2>
            <p>{summary}</p>
            <button type="button" className="primary" onClick={() => go("/")}>
              Back to list
            </button>
          </article>
        ) : null}
        {attempted && parsed.failures.length > 0
          ? parsed.failures.map((failure) => (
              <p key={`${failure.source}-${failure.error}`} className="issue">
                {failure.source}: {failure.error}
              </p>
            ))
          : null}
        {parsed.results.length > 0 ? (
          <ReviewBatch
            results={parsed.results}
            failures={parsed.failures}
            matches={matches}
            mode={mode}
            saving={saving}
            onMode={setMode}
            onSave={() => void saveAll()}
          />
        ) : null}
      </main>
    </div>
  );
}

function ReviewBatch({
  results,
  failures,
  matches,
  mode,
  saving,
  onMode,
  onSave,
}: {
  results: ImportResult[];
  failures: ImportFailure[];
  matches: number;
  mode: DuplicateMode;
  saving: boolean;
  onMode: (mode: DuplicateMode) => void;
  onSave: () => void;
}) {
  const single = results.length === 1 ? results[0] : null;
  return (
    <div className="stack">
      {results.length > 1 ? (
        <p className="small">
          {results.length} characters ready
          {failures.length ? ` · ${failures.length} file${failures.length === 1 ? "" : "s"} could not be read` : ""}
        </p>
      ) : null}
      {results.map((result) => (
        <article key={`${result.character.id}-${result.character.name}`} className="card stack">
          <h2>{result.character.name || "Unnamed import"}</h2>
          <p className="small muted">{result.character.concept}</p>
          <p className="small">
            {result.label} · {result.character.powers.length} powers · {result.character.advantages.length} advantages ·{" "}
            {result.character.disadvantages.length} disadvantages
          </p>
          {single
            ? result.warnings.map((warning) => (
                <p key={warning} className="issue">
                  {warning}
                </p>
              ))
            : null}
        </article>
      ))}
      {single ? (
        single.unmapped.length ? (
          <article className="card stack">
            <h3>Not mapped</h3>
            {single.unmapped.map((item) => (
              <p key={item} className="small">
                {item}
              </p>
            ))}
          </article>
        ) : (
          <p className="muted">Every recognized field landed on the character.</p>
        )
      ) : null}
      {matches > 0 ? (
        <fieldset className="card stack choice-set">
          <legend>Already on this phone</legend>
          <p className="small muted">
            {matches} incoming character{matches === 1 ? "" : "s"} match a saved sheet by id or name.
          </p>
          <label className="check-row">
            <input type="radio" name="duplicate-mode" checked={mode === "update"} onChange={() => onMode("update")} />
            <span>
              <strong>Update existing</strong>
              <span className="small muted"> Replace the saved sheet so a re-import does not make a duplicate.</span>
            </span>
          </label>
          <label className="check-row">
            <input type="radio" name="duplicate-mode" checked={mode === "copy"} onChange={() => onMode("copy")} />
            <span>
              <strong>Keep as new copies</strong>
              <span className="small muted"> Save another character and leave the current sheet as it is.</span>
            </span>
          </label>
        </fieldset>
      ) : null}
      <button type="button" className="primary" disabled={saving} onClick={onSave}>
        {results.length === 1 ? "Save character" : `Save ${results.length} characters`}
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
