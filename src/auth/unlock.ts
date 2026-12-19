import { interpretUnlockResponse } from "./checkPassword";

export type UnlockResult = ReturnType<typeof interpretUnlockResponse>;

/**
 * The hosted site's one network call. The Android shell never reaches this:
 * the gate is not shown there, and the APK has no INTERNET permission.
 */
export async function requestUnlock(password: string): Promise<UnlockResult> {
  try {
    const response = await fetch("/api/unlock", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const body: unknown = await response.json().catch(() => null);
    return interpretUnlockResponse(response.status, body);
  } catch {
    return "offline";
  }
}
