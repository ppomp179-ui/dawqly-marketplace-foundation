import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const publicRoot = path.join(projectRoot, "public");

function readShellAssets(source: string): string[] {
  const match = source.match(/const SHELL_ASSETS = (\[[\s\S]*?\]);/);
  const serializedAssets = match?.[1];
  if (!serializedAssets) {
    throw new Error("The service worker does not declare a readable SHELL_ASSETS list.");
  }

  return JSON.parse(serializedAssets) as string[];
}

function resolvePublicAsset(publicPath: string): string {
  const normalized = path.posix.normalize(publicPath);
  if (!normalized.startsWith("/") || normalized.startsWith("//")) {
    throw new Error(`Expected a root-relative public asset path: ${publicPath}`);
  }

  const relativePath = normalized.replace(/^\/+/, "");
  const absolutePath = path.resolve(publicRoot, relativePath);
  if (!absolutePath.startsWith(`${publicRoot}${path.sep}`)) {
    throw new Error(`Public asset path escapes the public directory: ${publicPath}`);
  }

  return absolutePath;
}

describe("PWA public asset integrity", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(publicRoot, "manifest.webmanifest"), "utf8"),
  ) as {
    id?: string;
    start_url?: string;
    scope?: string;
    display?: string;
    icons?: Array<{ src?: string; sizes?: string; type?: string }>;
  };

  const serviceWorker = readFileSync(path.join(publicRoot, "sw.js"), "utf8");
  const offlinePage = readFileSync(path.join(publicRoot, "offline.html"), "utf8");

  it("declares a standalone root-scoped application", () => {
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
  });

  it("points every manifest icon to an existing public asset", () => {
    expect(manifest.icons).toBeDefined();
    expect(manifest.icons!.length).toBeGreaterThan(0);

    for (const icon of manifest.icons!) {
      expect(icon.src).toBeTruthy();
      expect(icon.type).toBeTruthy();
      expect(existsSync(resolvePublicAsset(icon.src!))).toBe(true);
    }
  });

  it("pre-caches only existing shell assets", () => {
    const shellAssets = readShellAssets(serviceWorker);
    expect(shellAssets.length).toBeGreaterThan(0);
    expect(new Set(shellAssets).size).toBe(shellAssets.length);

    for (const asset of shellAssets) {
      expect(existsSync(resolvePublicAsset(asset))).toBe(true);
    }
  });

  it("keeps the offline fallback bilingual and explicit about uncached data", () => {
    expect(offlinePage).toContain("لا يوجد اتصال بالإنترنت");
    expect(offlinePage).toContain("You’re offline");
    expect(offlinePage).toContain("location.reload()");
    expect(offlinePage).toContain("does not cache restaurant or order data");
  });

  it("does not configure API or PostgREST endpoints as shell cache assets", () => {
    const shellAssets = readShellAssets(serviceWorker);

    expect(shellAssets.some((asset) => asset.startsWith("/api/"))).toBe(false);
    expect(shellAssets.some((asset) => asset.startsWith("/rest/"))).toBe(false);
    expect(serviceWorker).toContain('url.pathname.startsWith("/api/")');
    expect(serviceWorker).toContain('url.pathname.startsWith("/rest/")');
  });
});
