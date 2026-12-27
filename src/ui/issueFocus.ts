import { fallbackAnchors } from "./issueJump";

export const ISSUE_FOCUS_KEY = "bash-creator-issue-focus";

export function requestIssueFocus(anchor: string) {
  try {
    sessionStorage.setItem(ISSUE_FOCUS_KEY, anchor);
  } catch {
    /* private mode can block sessionStorage */
  }
}

export function takeIssueFocus(): string | null {
  try {
    const value = sessionStorage.getItem(ISSUE_FOCUS_KEY);
    if (value) sessionStorage.removeItem(ISSUE_FOCUS_KEY);
    return value;
  } catch {
    return null;
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function expandCollapsed(node: HTMLElement) {
  let parent: HTMLElement | null = node;
  while (parent) {
    if (parent instanceof HTMLDetailsElement) parent.open = true;
    if (parent.hidden) parent.hidden = false;
    parent = parent.parentElement;
  }
}

export function flashIssueAnchor(anchor: string): boolean {
  for (const candidate of fallbackAnchors(anchor)) {
    const node = document.querySelector(`[data-issue-anchor="${CSS.escape(candidate)}"]`);
    if (!(node instanceof HTMLElement)) continue;
    expandCollapsed(node);
    node.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    node.classList.remove("issue-flash");
    void node.offsetWidth;
    node.classList.add("issue-flash");
    if (!node.hasAttribute("tabindex")) node.tabIndex = -1;
    node.focus({ preventScroll: true });
    window.setTimeout(() => node.classList.remove("issue-flash"), 1600);
    return true;
  }
  return false;
}
