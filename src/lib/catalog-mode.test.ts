import { afterEach, describe, expect, it, vi } from "vitest";

import { isLiveCatalogEnabled } from "@/lib/catalog-mode";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("catalog mode", () => {
  it("keeps demo mode when the variable is missing", () => {
    vi.stubEnv("VITE_DAWQLY_CATALOG_MODE", "");
    expect(isLiveCatalogEnabled()).toBe(false);
  });

  it("enables live mode only for the explicit live value", () => {
    vi.stubEnv("VITE_DAWQLY_CATALOG_MODE", "live");
    expect(isLiveCatalogEnabled()).toBe(true);
    vi.stubEnv("VITE_DAWQLY_CATALOG_MODE", " LIVE ");
    expect(isLiveCatalogEnabled()).toBe(true);
  });

  it("rejects unknown values instead of enabling live mode", () => {
    for (const value of ["true", "production", "1", "demo", "enabled"]) {
      vi.stubEnv("VITE_DAWQLY_CATALOG_MODE", value);
      expect(isLiveCatalogEnabled()).toBe(false);
    }
  });
});
