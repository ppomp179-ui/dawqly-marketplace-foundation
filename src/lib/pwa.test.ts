import { afterEach, describe, expect, it, vi } from "vitest";

import { registerPwaServiceWorker } from "@/lib/pwa";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PWA service worker registration", () => {
  it("registers the root-scoped worker in a supported browser context", () => {
    const register = vi.fn().mockResolvedValue({});
    vi.stubGlobal("navigator", { serviceWorker: { register } });

    registerPwaServiceWorker();

    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
  });

  it("does not register on an insecure non-local origin", () => {
    const register = vi.fn().mockResolvedValue({});
    vi.stubGlobal("navigator", { serviceWorker: { register } });
    vi.stubGlobal("window", { location: { protocol: "http:", hostname: "example.com" } });

    registerPwaServiceWorker();

    expect(register).not.toHaveBeenCalled();
  });

  it("does not throw when service workers are unavailable", () => {
    vi.stubGlobal("navigator", {});

    expect(() => registerPwaServiceWorker()).not.toThrow();
  });
});
