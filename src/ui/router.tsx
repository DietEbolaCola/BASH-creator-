import { useEffect, useState } from "react";
import { STEPS, type StepId } from "../model/character";
import { ContactScreen } from "./contact";
import { ImportScreen } from "./importScreen";
import { ListScreen } from "./listScreen";
import { OnboardingScreen } from "./onboarding";
import { SettingsScreen } from "./settings";
import { SheetScreen } from "./sheet";
import { Wizard } from "./wizard";

export type Route =
  | { name: "list" }
  | { name: "settings" }
  | { name: "contact" }
  | { name: "import" }
  | { name: "onboarding" }
  | { name: "wizard"; id: string; step: StepId }
  | { name: "sheet"; id: string };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, "") || "/";
  if (path === "/" || path === "") return { name: "list" };
  if (path === "/settings") return { name: "settings" };
  if (path === "/contact") return { name: "contact" };
  if (path === "/import") return { name: "import" };
  if (path === "/onboarding") return { name: "onboarding" };
  const wizard = path.match(/^\/c\/([^/]+)\/edit\/([^/]+)$/);
  if (wizard) {
    const step = wizard[2] === "artifacts" ? "equipment" : wizard[2];
    if (STEPS.some((item) => item.id === step)) {
      return { name: "wizard", id: decodeURIComponent(wizard[1]), step: step as StepId };
    }
  }
  const sheet = path.match(/^\/c\/([^/]+)\/sheet$/);
  if (sheet) return { name: "sheet", id: decodeURIComponent(sheet[1]) };
  const edit = path.match(/^\/c\/([^/]+)$/);
  if (edit) return { name: "wizard", id: decodeURIComponent(edit[1]), step: "concept" };
  return { name: "list" };
}

export function go(path: string) {
  const next = path.startsWith("#") ? path : `#${path}`;
  if (window.location.hash === next) return;
  window.location.hash = next;
}

export function Router() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const sync = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", sync);
    if (!window.location.hash) window.location.hash = "#/";
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  if (route.name === "settings") return <SettingsScreen />;
  if (route.name === "contact") return <ContactScreen />;
  if (route.name === "import") return <ImportScreen />;
  if (route.name === "onboarding") return <OnboardingScreen />;
  if (route.name === "wizard") return <Wizard id={route.id} step={route.step} />;
  if (route.name === "sheet") return <SheetScreen id={route.id} />;
  return <ListScreen />;
}
