import { useEffect, type ReactNode } from "react";
import { warnings, type Evaluation, type Issue } from "../engine/evaluate";
import { issueJump } from "./issueJump";
import { go } from "./router";
import { useTheme } from "./theme";

export function PointsBar({ evaluation, onIssues }: { evaluation: Evaluation; onIssues: () => void }) {
  const { totals } = evaluation;
  const over = totals.setbacks > 0;
  const count = warnings(evaluation).length;
  return (
    <div className="stack">
      <div className="points">
        <div className="figure">
          <b>{totals.total}</b>
          <span className="subline">built</span>
        </div>
        <div className={`figure ${over ? "over" : "under"}`}>
          <b>{over ? totals.setbacks : totals.heroPoints}</b>
          <span className="subline">{over ? "setbacks" : "hero points"}</span>
        </div>
        <button type="button" className="check" onClick={onIssues}>
          {count === 0 ? "Checks" : `${count} warning${count === 1 ? "" : "s"}`}
        </button>
      </div>
      <p className="subline">
        Stats {totals.statPoints} · Powers {totals.powerPoints} · Weaknesses −{totals.weaknessRefund} · of {totals.campaign}
      </p>
    </div>
  );
}

export function IssueList({
  evaluation,
  onJump,
}: {
  evaluation: Evaluation;
  onJump?: (issue: Issue) => void;
}) {
  if (evaluation.issues.length === 0) return <p className="muted">Nothing to flag.</p>;
  return (
    <div className="stack">
      {evaluation.issues.map((item, index) => {
        const jump = onJump ? issueJump(item) : null;
        const className = item.severity === "info" ? "issue info" : "issue";
        if (!jump || !onJump) {
          return (
            <p key={`${item.code}-${index}`} className={className}>
              {item.message}
            </p>
          );
        }
        return (
          <button
            key={`${item.code}-${index}`}
            type="button"
            className={`${className} issue-jump`}
            onClick={() => onJump(item)}
          >
            <span className="issue-text">{item.message}</span>
            <span className="issue-chevron" aria-hidden="true">
              ›
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="overlay-bar">
        <h2>{title}</h2>
        <button type="button" className="ghost" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="overlay-body">{children}</div>
    </div>
  );
}

export function NumberStepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <span className="stat-value">{value}</span>
      <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}

export function ThemeButton() {
  const { theme, toggle } = useTheme();
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-pressed={theme === "light"}>
      {theme === "dark" ? "Light" : "Dark"}
    </button>
  );
}

export function SettingsButton() {
  return (
    <button type="button" className="icon-btn" onClick={() => go("/settings")}>
      Settings
    </button>
  );
}
