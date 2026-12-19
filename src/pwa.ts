import { Capacitor } from "@capacitor/core";

/**
 * The service worker is for Safari and other browsers.
 * Capacitor's WebView must not register it: a worker there would cache the
 * packaged assets and could ask the network for updates. The Android app
 * already has every file inside the APK.
 */
export function shouldUseServiceWorker(input: {
  production: boolean;
  native: boolean;
  serviceWorker: boolean;
}): boolean {
  return input.production && !input.native && input.serviceWorker;
}

export function registerOfflineWorker(): void {
  const allowed = () =>
    shouldUseServiceWorker({
      production: import.meta.env.PROD,
      native: Capacitor.isNativePlatform(),
      serviceWorker: typeof navigator !== "undefined" && "serviceWorker" in navigator,
    });
  if (!allowed()) return;
  window.addEventListener("load", () => {
    if (!allowed()) return;
    const base = import.meta.env.BASE_URL;
    void navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => undefined);
  });
}
