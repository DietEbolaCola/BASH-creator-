import { useState, type FormEvent } from "react";
import { requestUnlock } from "../auth/unlock";

const MESSAGES = {
  denied: "That password is not right.",
  unconfigured: "This copy has no password set on the server yet.",
  offline: "The first unlock needs a connection. After that, this phone stays open offline.",
};

export function PasswordGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    const result = await requestUnlock(password);
    setPassword("");
    setBusy(false);
    if (result === "ok") {
      onUnlocked();
      return;
    }
    setMessage(MESSAGES[result]);
  };

  return (
    <main className="main stack gate">
      <p className="kicker">Group copy</p>
      <h1 className="top-title">BASH Creator</h1>
      <p className="muted">
        Enter the group password once. This phone remembers it, and the sheet works offline after that.
      </p>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <label className="field">
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Checking…" : "Unlock"}
        </button>
      </form>
      {message ? <p className="issue">{message}</p> : null}
    </main>
  );
}
