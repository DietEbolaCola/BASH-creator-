/**
 * Compare a typed password with the server secret.
 * The secret stays in the server process. It is never written into the app.
 */
export function passwordsMatch(submitted: string, expected: string): boolean {
  if (expected.length === 0) return false;
  const length = Math.max(submitted.length, expected.length);
  let mismatch = submitted.length === expected.length ? 0 : 1;
  for (let index = 0; index < length; index += 1) {
    const left = submitted.charCodeAt(index) || 0;
    const right = expected.charCodeAt(index) || 0;
    mismatch |= left ^ right;
  }
  return mismatch === 0;
}

export function unlockStatus(submitted: string, expected: string | undefined): 200 | 401 | 503 {
  if (!expected) return 503;
  return passwordsMatch(submitted, expected) ? 200 : 401;
}

export function interpretUnlockResponse(status: number, body: unknown): "ok" | "denied" | "unconfigured" | "offline" {
  if (status === 200 && !!body && typeof body === "object" && (body as { ok?: unknown }).ok === true) return "ok";
  if (status === 401) return "denied";
  if (status === 503) return "unconfigured";
  return "offline";
}
