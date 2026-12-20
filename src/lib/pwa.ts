/**
 * Register the PWA worker only in supported browser contexts.
 * Cache only static shell assets; API and catalogue data stay network-only.
 */
export function registerPwaServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (window.location.protocol !== "https:" && window.location.hostname !== "localhost") return;

  void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error: unknown) => {
    if (import.meta.env.DEV) console.warn("DAWQLY PWA service worker registration failed", error);
  });
}
