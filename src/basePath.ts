/** Vite `base`. Local builds and the Android shell stay at `/`. */
export function normalizeBase(raw: string | undefined): string {
  const value = raw?.trim() || "/";
  if (value === "/") return "/";
  const lead = value.startsWith("/") ? value : `/${value}`;
  return lead.endsWith("/") ? lead : `${lead}/`;
}

export function passwordGateEnabled(flag: string | undefined): boolean {
  return flag === "true";
}
