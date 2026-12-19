import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PublicCatalogError,
  fetchPublishedRestaurants,
  isPublicCatalogConfigured,
} from "@/lib/supabase-public";

const BASE_ENV = {
  VITE_SUPABASE_URL: "https://example.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key",
};

const VALID_RECORD = {
  id: "10000000-0000-4000-8000-000000000001",
  slug: "demo-restaurant",
  name_ar: "مطعم تجريبي",
  name_en: "Demo Restaurant",
  description_ar: "",
  description_en: "",
  currency_code: "ILS",
  is_published: true,
};

function encodeBase64Url(value: unknown): string {
  return globalThis
    .btoa(JSON.stringify(value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function makeJwt(payload: Record<string, unknown>): string {
  return `${encodeBase64Url({ alg: "HS256", typ: "JWT" })}.${encodeBase64Url(payload)}.signature`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("public catalog client", () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    vi.stubEnv("VITE_SUPABASE_URL", BASE_ENV.VITE_SUPABASE_URL);
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", BASE_ENV.VITE_SUPABASE_PUBLISHABLE_KEY);
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("configuration", () => {
    it("reports missing configuration when URL or key is absent", async () => {
      vi.stubEnv("VITE_SUPABASE_URL", "");
      vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");

      expect(isPublicCatalogConfigured()).toBe(false);
      await expect(fetchPublishedRestaurants()).rejects.toBeInstanceOf(PublicCatalogError);
      await expect(fetchPublishedRestaurants()).rejects.toThrow(/not configured/i);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("treats an incomplete configuration as missing", () => {
      vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "   ");
      expect(isPublicCatalogConfigured()).toBe(false);

      vi.stubEnv("VITE_SUPABASE_URL", "   ");
      vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key");
      expect(isPublicCatalogConfigured()).toBe(false);
    });

    it("rejects a service_role JWT in the browser key variable", async () => {
      vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", makeJwt({ role: "service_role" }));

      expect(isPublicCatalogConfigured()).toBe(false);
      await expect(fetchPublishedRestaurants()).rejects.toMatchObject({
        name: "PublicCatalogError",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejects a Supabase secret key even when it is not a JWT", async () => {
      vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_secret_test_key");

      expect(isPublicCatalogConfigured()).toBe(false);
      await expect(fetchPublishedRestaurants()).rejects.toMatchObject({
        name: "PublicCatalogError",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("accepts an anon-role JWT as a legacy publishable key", () => {
      const anonKey = makeJwt({ role: "anon" });
      vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", anonKey);

      expect(isPublicCatalogConfigured()).toBe(true);
    });

    it("rejects insecure remote HTTP URLs but allows local development endpoints", async () => {
      vi.stubEnv("VITE_SUPABASE_URL", "http://api.example.com");
      expect(isPublicCatalogConfigured()).toBe(false);
      await expect(fetchPublishedRestaurants()).rejects.toBeInstanceOf(PublicCatalogError);
      expect(fetchMock).not.toHaveBeenCalled();

      vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:54321");
      expect(isPublicCatalogConfigured()).toBe(true);

      vi.stubEnv("VITE_SUPABASE_URL", "http://localhost:54321");
      expect(isPublicCatalogConfigured()).toBe(true);
    });

    it("rejects malformed or unsupported URLs", async () => {
      vi.stubEnv("VITE_SUPABASE_URL", "not a url");
      expect(isPublicCatalogConfigured()).toBe(false);
      await expect(fetchPublishedRestaurants()).rejects.toBeInstanceOf(PublicCatalogError);

      vi.stubEnv("VITE_SUPABASE_URL", "ftp://example.supabase.co");
      expect(isPublicCatalogConfigured()).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("URL and request handling", () => {
    it("builds the REST endpoint, headers and bounded query parameters", async () => {
      fetchMock.mockResolvedValue(jsonResponse([VALID_RECORD]));

      const rows = await fetchPublishedRestaurants();
      expect(rows).toEqual([VALID_RECORD]);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [requestUrl, requestInit] = fetchMock.mock.calls[0] ?? [];
      expect(requestUrl).toBeInstanceOf(URL);

      const url = requestUrl as URL;
      expect(url.origin).toBe("https://example.supabase.co");
      expect(url.pathname).toBe("/rest/v1/restaurants");
      expect(url.searchParams.get("select")).toBe(
        "id,slug,name_ar,name_en,description_ar,description_en,currency_code,is_published",
      );
      expect(url.searchParams.get("is_published")).toBe("eq.true");
      expect(url.searchParams.get("order")).toBe("name_ar.asc");
      expect(url.searchParams.get("limit")).toBe("20");
      expect(requestInit?.method).toBe("GET");
      expect(requestInit?.headers).toMatchObject({
        apikey: BASE_ENV.VITE_SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${BASE_ENV.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        Accept: "application/json",
        Range: "0-19",
      });
    });

    it("removes trailing slashes from the project URL", async () => {
      vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co///");
      fetchMock.mockResolvedValue(jsonResponse([]));

      await fetchPublishedRestaurants();

      const url = fetchMock.mock.calls[0]?.[0] as URL;
      expect(url.toString()).toBe(
        "https://example.supabase.co/rest/v1/restaurants?select=id%2Cslug%2Cname_ar%2Cname_en%2Cdescription_ar%2Cdescription_en%2Ccurrency_code%2Cis_published&is_published=eq.true&order=name_ar.asc&limit=20",
      );
    });

    it("forwards an abort signal and resolves it to null when absent", async () => {
      fetchMock.mockImplementation(() => Promise.resolve(jsonResponse([])));
      const controller = new AbortController();

      await fetchPublishedRestaurants({ signal: controller.signal });
      expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal);

      await fetchPublishedRestaurants();
      expect(fetchMock.mock.calls[1]?.[1]?.signal).toBeNull();
    });
  });

  describe("pagination limits", () => {
    it("clamps page size between 1 and 50 and computes the Range header", async () => {
      fetchMock.mockImplementation(() => Promise.resolve(jsonResponse([])));

      await fetchPublishedRestaurants({ page: 0, pageSize: 0 });
      let url = fetchMock.mock.calls[0]?.[0] as URL;
      expect(url.searchParams.get("limit")).toBe("1");
      expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ Range: "0-0" });

      await fetchPublishedRestaurants({ page: 0, pageSize: 999 });
      url = fetchMock.mock.calls[1]?.[0] as URL;
      expect(url.searchParams.get("limit")).toBe("50");
      expect(fetchMock.mock.calls[1]?.[1]?.headers).toMatchObject({ Range: "0-49" });

      await fetchPublishedRestaurants({ page: 2, pageSize: 25 });
      url = fetchMock.mock.calls[2]?.[0] as URL;
      expect(url.searchParams.get("limit")).toBe("25");
      expect(fetchMock.mock.calls[2]?.[1]?.headers).toMatchObject({ Range: "50-74" });
    });

    it("never allows a negative page or fractional values", async () => {
      fetchMock.mockImplementation(() => Promise.resolve(jsonResponse([])));

      await fetchPublishedRestaurants({ page: -5, pageSize: 2.9 });
      const url = fetchMock.mock.calls[0]?.[0] as URL;
      expect(url.searchParams.get("limit")).toBe("2");
      expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ Range: "0-1" });

      await fetchPublishedRestaurants({ page: 1.9, pageSize: 10 });
      expect(fetchMock.mock.calls[1]?.[0] instanceof URL).toBe(true);
      expect(fetchMock.mock.calls[1]?.[1]?.headers).toMatchObject({ Range: "10-19" });
    });
  });

  describe("HTTP errors", () => {
    it("throws a typed error with the status for non-2xx responses", async () => {
      fetchMock.mockResolvedValue(new Response("upstream error", { status: 503 }));

      const promise = fetchPublishedRestaurants();
      await expect(promise).rejects.toBeInstanceOf(PublicCatalogError);
      await expect(promise).rejects.toMatchObject({
        name: "PublicCatalogError",
        status: 503,
        message: "Supabase public catalog request failed (HTTP 503).",
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("reports 401 and 429 responses without retrying silently", async () => {
      fetchMock
        .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }))
        .mockResolvedValueOnce(new Response("slow down", { status: 429 }));

      await expect(fetchPublishedRestaurants()).rejects.toMatchObject({ status: 401 });
      await expect(fetchPublishedRestaurants()).rejects.toMatchObject({ status: 429 });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe("malformed responses", () => {
    it("rejects a response that is not a JSON array", async () => {
      fetchMock.mockResolvedValue(jsonResponse({ error: "unexpected shape" }));

      await expect(fetchPublishedRestaurants()).rejects.toMatchObject({
        name: "PublicCatalogError",
        message: "Supabase returned an unexpected catalog response.",
      });
    });

    it("rejects invalid JSON as a malformed response", async () => {
      fetchMock.mockResolvedValue(
        new Response("{not-json", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await expect(fetchPublishedRestaurants()).rejects.toBeInstanceOf(SyntaxError);
    });

    it("filters out malformed rows and unpublished rows", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse([
          VALID_RECORD,
          null,
          "not-an-object",
          { ...VALID_RECORD, id: 42 },
          { ...VALID_RECORD, slug: undefined },
          { ...VALID_RECORD, name_ar: null },
          { ...VALID_RECORD, currency_code: 7 },
          { ...VALID_RECORD, is_published: false },
          { ...VALID_RECORD, is_published: "true" },
          { ...VALID_RECORD, id: "10000000-0000-4000-8000-000000000002" },
        ]),
      );

      await expect(fetchPublishedRestaurants()).resolves.toEqual([
        VALID_RECORD,
        { ...VALID_RECORD, id: "10000000-0000-4000-8000-000000000002" },
      ]);
    });
  });
});
