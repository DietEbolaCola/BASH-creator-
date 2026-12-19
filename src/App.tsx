import { Capacitor } from "@capacitor/core";
import { lazy, Suspense, useState } from "react";
import { passwordGateEnabled } from "./basePath";
import { browserStorage, readUnlocked, shouldShowPasswordGate, writeUnlocked } from "./auth/gate";
import { PasswordGate } from "./ui/passwordGate";
import { ThemeProvider } from "./ui/theme";

const Creator = lazy(() => import("./creator"));

export function App() {
  const native = Capacitor.isNativePlatform();
  const gateEnabled = passwordGateEnabled(import.meta.env.VITE_PASSWORD_GATE);
  const [open, setOpen] = useState(
    () => !shouldShowPasswordGate({ native, unlocked: readUnlocked(browserStorage()), gateEnabled }),
  );

  if (!open) {
    return (
      <ThemeProvider>
        <div className="app-frame">
          <PasswordGate
            onUnlocked={() => {
              writeUnlocked(browserStorage());
              setOpen(true);
            }}
          />
        </div>
      </ThemeProvider>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="app-frame">
          <main className="main">
            <p className="muted">Opening the sheet…</p>
          </main>
        </div>
      }
    >
      <Creator />
    </Suspense>
  );
}
