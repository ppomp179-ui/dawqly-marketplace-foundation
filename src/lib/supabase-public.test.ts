import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PublicCatalogError,
  fetchPublishedRestaurantBySlug,
  fetchPublishedRestaurantCatalog,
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
  cover_image_path: null,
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
        "id,slug,name_ar,name_en,description_ar,description_en,currency_code,cover_image_path,is_published",
      );
      expect(url.searchParams.get("is_published")).toBe("eq.true");
      expect(url.searchParams.get("order")).toBe("name_ar.asc,id.asc");
      expect(url.searchParams.get("limit")).toBe("20");
      expect(requestInit?.method).toBe("GET");
      expect(requestInit?.headers).toMatchObject({
        apikey: BASE_ENV.VITE_SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${BASE_ENV.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        Accept: "application/json",
        Range: "0-19",
      });
    });

    it("filters restaurant discovery through published branches in the selected service area", async () => {
      fetchMock.mockResolvedValue(jsonResponse([VALID_RECORD]));
      await fetchPublishedRestaurants({ serviceArea: "north-gaza" });
      const url = fetchMock.mock.calls[0]?.[0] as URL;
      expect(url.searchParams.get("select")).toContain("branches!inner(service_area)");
      expect(url.searchParams.get("branches.is_published")).toBe("eq.true");
      expect(url.searchParams.get("branches.service_area")).toBe("eq.north-gaza");
    });

    it("removes trailing slashes from the project URL", async () => {
      vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co///");
      fetchMock.mockResolvedValue(jsonResponse([]));

      await fetchPublishedRestaurants();

      const url = fetchMock.mock.calls[0]?.[0] as URL;
      expect(url.toString()).toBe(
        "https://example.supabase.co/rest/v1/restaurants?select=id%2Cslug%2Cname_ar%2Cname_en%2Cdescription_ar%2Cdescription_en%2Ccurrency_code%2Ccover_image_path%2Cis_published&is_published=eq.true&order=name_ar.asc%2Cid.asc&limit=20",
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

  describe("published restaurant catalog", () => {
    const restaurantId = "10000000-0000-4000-8000-000000000001";
    const rowsByPath: Record<string, unknown[]> = {
      "/rest/v1/currencies": [{ code: "ILS", minor_units: 2 }],
      "/rest/v1/branches": [
        {
          id: "20000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          name_ar: "الفرع الرئيسي",
          name_en: "Main branch",
          public_address_ar: "وسط المدينة",
          public_address_en: "City centre",
          timezone: "Asia/Gaza",
          service_area: "gaza",
          is_published: true,
          accepts_dine_in: true,
        },
      ],
      "/rest/v1/business_hours": [
        {
          id: "80000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          branch_id: "20000000-0000-4000-8000-000000000001",
          weekday: 0,
          opens_at: "09:00:00",
          closes_at: "17:00:00",
          closes_next_day: false,
          is_published: true,
        },
        {
          id: "80000000-0000-4000-8000-000000000004",
          restaurant_id: restaurantId,
          branch_id: "20000000-0000-4000-8000-000000000001",
          weekday: 5,
          opens_at: "22:00:00",
          closes_at: "02:00:00",
          closes_next_day: true,
          is_published: true,
        },
      ],
      "/rest/v1/delivery_zones": [
        {
          id: "90000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          branch_id: "20000000-0000-4000-8000-000000000001",
          name_ar: "وسط المدينة",
          name_en: "City centre",
          delivery_fee: "5.00",
          minimum_order: "20.00",
          is_published: true,
        },
      ],
      "/rest/v1/categories": [
        {
          id: "30000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          name_ar: "بيتزا",
          name_en: "Pizza",
          sort_order: 1,
          is_published: true,
        },
      ],
      "/rest/v1/menu_items": [
        {
          id: "40000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          category_id: "30000000-0000-4000-8000-000000000001",
          name_ar: "بيتزا الخضار",
          name_en: "Garden pizza",
          description_ar: "خضار وجبنة",
          description_en: "Vegetables and cheese",
          price: "38.5000",
          image_path: null,
          is_available: false,
          sort_order: 1,
          is_published: true,
        },
        {
          id: "40000000-0000-4000-8000-000000000002",
          restaurant_id: restaurantId,
          category_id: "30000000-0000-4000-8000-000000000099",
          name_ar: "صنف بلا تصنيف منشور",
          name_en: "Uncategorized item",
          description_ar: "",
          description_en: "",
          price: "10",
          image_path: null,
          is_available: true,
          sort_order: 2,
          is_published: true,
        },
      ],
      "/rest/v1/menu_item_modifier_groups": [
        {
          id: "50000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          menu_item_id: "40000000-0000-4000-8000-000000000001",
          modifier_group_id: "60000000-0000-4000-8000-000000000001",
          sort_order: 0,
          is_published: true,
        },
      ],
      "/rest/v1/modifier_groups": [
        {
          id: "60000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          name_ar: "الإضافات",
          name_en: "Add-ons",
          min_selections: 1,
          max_selections: 2,
          is_published: true,
        },
      ],
      "/rest/v1/modifier_options": [
        {
          id: "70000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          modifier_group_id: "60000000-0000-4000-8000-000000000001",
          name_ar: "جبنة إضافية",
          name_en: "Extra cheese",
          price_delta: "2.2500",
          is_available: false,
          is_published: true,
        },
      ],
      "/rest/v1/ingredients": [
        {
          id: "71000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          name_ar: "طماطم",
          name_en: "Tomato",
          allergen_code: null,
          is_published: true,
        },
      ],
      "/rest/v1/menu_item_ingredients": [
        {
          id: "72000000-0000-4000-8000-000000000001",
          restaurant_id: restaurantId,
          menu_item_id: "40000000-0000-4000-8000-000000000001",
          ingredient_id: "71000000-0000-4000-8000-000000000001",
          is_removable: true,
          is_published: true,
        },
      ],
    };

    function mockCatalogRows(rows: Record<string, unknown> = rowsByPath) {
      fetchMock.mockImplementation(async (input) => {
        const url = input instanceof URL ? input : new URL(String(input));
        const response = rows[url.pathname];
        return response instanceof Response ? response : jsonResponse(response ?? []);
      });
    }

    it("loads public branches, categories, menu items and nested modifier groups", async () => {
      mockCatalogRows();

      const catalog = await fetchPublishedRestaurantCatalog(restaurantId, "ILS");

      expect(fetchMock).toHaveBeenCalledTimes(11);
      expect(catalog.currency).toEqual({ code: "ILS", minor_units: 2 });
      expect(catalog.businessHours).toHaveLength(2);
      expect(catalog.businessHours[0]).toMatchObject({
        weekday: 0,
        opens_at: "09:00:00",
        closes_at: "17:00:00",
        closes_next_day: false,
      });
      expect(catalog.businessHours[1]).toMatchObject({
        weekday: 5,
        opens_at: "22:00:00",
        closes_at: "02:00:00",
        closes_next_day: true,
      });
      expect(catalog.deliveryZones).toHaveLength(1);
      expect(catalog.deliveryZones[0]).toMatchObject({
        name_en: "City centre",
        delivery_fee: "5.00",
        minimum_order: "20.00",
      });
      expect(catalog.branches).toHaveLength(1);
      expect(catalog.branches[0]?.service_area).toBe("gaza");
      expect(catalog.branches[0]?.accepts_dine_in).toBe(true);
      expect(catalog.categories[0]?.name_ar).toBe("بيتزا");
      expect(catalog.menuItems).toHaveLength(1);
      expect(catalog.menuItems[0]).toMatchObject({
        name_en: "Garden pizza",
        price: "38.5000",
        is_available: false,
      });
      expect(catalog.menuItems[0]?.ingredients).toMatchObject([
        {
          id: "72000000-0000-4000-8000-000000000001",
          is_removable: true,
          ingredient: { name_en: "Tomato", is_published: true },
        },
      ]);
      expect(catalog.menuItems[0]?.modifier_groups).toHaveLength(1);
      expect(catalog.menuItems[0]?.modifier_groups[0]?.group).toMatchObject({
        name_en: "Add-ons",
        min_selections: 1,
        max_selections: 2,
      });
      expect(catalog.menuItems[0]?.modifier_groups[0]?.group.options).toEqual([
        expect.objectContaining({
          name_en: "Extra cheese",
          price_delta: "2.2500",
          is_available: false,
        }),
      ]);

      const expectedOrders: Record<string, string> = {
        "/rest/v1/branches": "name_ar.asc,id.asc",
        "/rest/v1/business_hours": "branch_id.asc,weekday.asc,opens_at.asc,id.asc",
        "/rest/v1/delivery_zones": "branch_id.asc,name_ar.asc,id.asc",
        "/rest/v1/categories": "sort_order.asc,name_ar.asc,id.asc",
        "/rest/v1/menu_items": "sort_order.asc,name_ar.asc,id.asc",
        "/rest/v1/menu_item_modifier_groups": "sort_order.asc,id.asc",
        "/rest/v1/modifier_groups": "name_ar.asc,id.asc",
        "/rest/v1/modifier_options": "name_ar.asc,id.asc",
        "/rest/v1/ingredients": "name_ar.asc,id.asc",
        "/rest/v1/menu_item_ingredients": "menu_item_id.asc,id.asc",
      };
      let sawMenuPriceCast = false;
      let sawModifierPriceCast = false;
      for (const [input, init] of fetchMock.mock.calls) {
        const url = input instanceof URL ? input : new URL(String(input));
        if (url.pathname === "/rest/v1/currencies") {
          expect(url.searchParams.get("code")).toBe("eq.ILS");
          expect(url.searchParams.get("select")).toBe("code,minor_units");
        } else {
          expect(url.searchParams.get("restaurant_id")).toBe(`eq.${restaurantId}`);
          expect(url.searchParams.get("is_published")).toBe("eq.true");
          expect(url.searchParams.get("order")).toBe(expectedOrders[url.pathname]);
        }
        if (url.pathname === "/rest/v1/menu_items") {
          sawMenuPriceCast = url.searchParams.get("select")?.includes("price::text") ?? false;
        }
        if (url.pathname === "/rest/v1/modifier_options") {
          sawModifierPriceCast =
            url.searchParams.get("select")?.includes("price_delta::text") ?? false;
        }
        expect(init?.method).toBe("GET");
        expect(init?.headers).toMatchObject({
          apikey: BASE_ENV.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${BASE_ENV.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        });
      }
      expect(sawMenuPriceCast).toBe(true);
      expect(sawModifierPriceCast).toBe(true);
    });

    it("loads the exact cart menu items and their related records by ID", async () => {
      mockCatalogRows();

      const menuItemId = "40000000-0000-4000-8000-000000000001";
      const catalog = await fetchPublishedRestaurantCatalog(restaurantId, "ILS", {
        page: 0,
        pageSize: 200,
        menuItemIds: [menuItemId],
      });

      expect(catalog.menuItems).toHaveLength(1);
      expect(catalog.menuItems[0]?.name_en).toBe("Garden pizza");
      expect(catalog.menuItems[0]?.modifier_groups).toHaveLength(1);
      expect(catalog.menuItems[0]?.ingredients).toHaveLength(1);

      const filterByPath = new Map<string, string | null>();
      for (const [input] of fetchMock.mock.calls) {
        const url = input instanceof URL ? input : new URL(String(input));
        const filterColumn =
          url.pathname === "/rest/v1/menu_items"
            ? "id"
            : url.pathname === "/rest/v1/menu_item_modifier_groups" ||
                url.pathname === "/rest/v1/menu_item_ingredients"
              ? "menu_item_id"
              : url.pathname === "/rest/v1/modifier_options"
                ? "modifier_group_id"
                : "id";
        filterByPath.set(url.pathname, url.searchParams.get(filterColumn));
      }

      expect(filterByPath.get("/rest/v1/menu_items")).toBe(`in.(${menuItemId})`);
      expect(filterByPath.get("/rest/v1/menu_item_modifier_groups")).toBe(`in.(${menuItemId})`);
      expect(filterByPath.get("/rest/v1/menu_item_ingredients")).toBe(`in.(${menuItemId})`);
      expect(filterByPath.get("/rest/v1/categories")).toBe(
        "in.(30000000-0000-4000-8000-000000000001,30000000-0000-4000-8000-000000000099)",
      );
      expect(filterByPath.get("/rest/v1/modifier_groups")).toBe(
        "in.(60000000-0000-4000-8000-000000000001)",
      );
      expect(filterByPath.get("/rest/v1/modifier_options")).toBe(
        "in.(60000000-0000-4000-8000-000000000001)",
      );
      expect(filterByPath.get("/rest/v1/ingredients")).toBe(
        "in.(71000000-0000-4000-8000-000000000001)",
      );
    });

    it("rejects empty, malformed or oversized cart item filters before network access", async () => {
      await expect(
        fetchPublishedRestaurantCatalog(restaurantId, "ILS", { menuItemIds: [] }),
      ).rejects.toMatchObject({ name: "PublicCatalogError" });
      await expect(
        fetchPublishedRestaurantCatalog(restaurantId, "ILS", { menuItemIds: ["not-a-uuid"] }),
      ).rejects.toMatchObject({ name: "PublicCatalogError" });
      await expect(
        fetchPublishedRestaurantCatalog(restaurantId, "ILS", {
          menuItemIds: Array.from(
            { length: 51 },
            (_, index) => `40000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
          ),
        }),
      ).rejects.toMatchObject({ name: "PublicCatalogError" });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("filters branch details by the selected service area", async () => {
      mockCatalogRows();
      await fetchPublishedRestaurantCatalog(restaurantId, "ILS", { serviceArea: "gaza" });
      const branchRequest = fetchMock.mock.calls
        .map(([input]) => (input instanceof URL ? input : new URL(String(input))))
        .find((url) => url.pathname === "/rest/v1/branches");
      expect(branchRequest?.searchParams.get("service_area")).toBe("eq.gaza");
    });

    it("rejects invalid restaurant identifiers before making network requests", async () => {
      await expect(fetchPublishedRestaurantCatalog("not-a-uuid", "ILS")).rejects.toMatchObject({
        name: "PublicCatalogError",
        message: "A valid restaurant ID is required to read its catalog.",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("forwards pagination and AbortSignal consistently to every catalog request", async () => {
      mockCatalogRows(
        Object.fromEntries(
          [
            "currencies",
            "branches",
            "categories",
            "menu_items",
            "menu_item_modifier_groups",
            "modifier_groups",
            "modifier_options",
            "business_hours",
            "delivery_zones",
            "ingredients",
            "menu_item_ingredients",
          ].map((table) => [
            `/rest/v1/${table}`,
            table === "currencies" ? [{ code: "ILS", minor_units: 2 }] : [],
          ]),
        ),
      );
      const controller = new AbortController();

      await fetchPublishedRestaurantCatalog(restaurantId, "ILS", {
        page: 2,
        pageSize: 10,
        signal: controller.signal,
      });

      expect(fetchMock).toHaveBeenCalledTimes(11);
      for (const [input, init] of fetchMock.mock.calls) {
        const url = input instanceof URL ? input : new URL(String(input));
        expect(init?.signal).toBe(controller.signal);
        expect(init?.headers).toMatchObject({
          Range: url.pathname.endsWith("/menu_items")
            ? "20-29"
            : url.pathname.endsWith("/currencies")
              ? "0-0"
              : "0-199",
        });
      }
    });

    it("requires currency metadata before returning menu prices", async () => {
      mockCatalogRows({ ...rowsByPath, "/rest/v1/currencies": [] });

      await expect(fetchPublishedRestaurantCatalog(restaurantId, "ILS")).rejects.toMatchObject({
        name: "PublicCatalogError",
        message: "Currency metadata for ILS is not available.",
      });
      expect(fetchMock).toHaveBeenCalledTimes(11);
    });

    it("rejects malformed currency codes before making network requests", async () => {
      await expect(fetchPublishedRestaurantCatalog(restaurantId, "ILS/JPY")).rejects.toMatchObject({
        name: "PublicCatalogError",
        message: "A valid ISO currency code is required to read the catalog.",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("fails the whole catalog read when any required public table request fails", async () => {
      mockCatalogRows(
        Object.fromEntries(
          [
            "currencies",
            "branches",
            "categories",
            "menu_items",
            "menu_item_modifier_groups",
            "modifier_groups",
            "modifier_options",
          ].map((table) => [
            `/rest/v1/${table}`,
            table === "currencies"
              ? [{ code: "ILS", minor_units: 2 }]
              : table === "modifier_options"
                ? new Response("unavailable", { status: 503 })
                : [],
          ]),
        ),
      );

      await expect(fetchPublishedRestaurantCatalog(restaurantId, "ILS")).rejects.toMatchObject({
        name: "PublicCatalogError",
        status: 503,
      });
      expect(fetchMock).toHaveBeenCalledTimes(11);
    });

    it("ignores service records outside this published branch and currency precision", async () => {
      const invalidRows = {
        ...rowsByPath,
        "/rest/v1/business_hours": [
          ...(rowsByPath["/rest/v1/business_hours"] ?? []),
          {
            id: "80000000-0000-4000-8000-000000000002",
            restaurant_id: restaurantId,
            branch_id: "20000000-0000-4000-8000-000000000099",
            weekday: 1,
            opens_at: "09:00:00",
            closes_at: "17:00:00",
            closes_next_day: false,
            is_published: true,
          },
          {
            id: "80000000-0000-4000-8000-000000000003",
            restaurant_id: "10000000-0000-4000-8000-000000000099",
            branch_id: "20000000-0000-4000-8000-000000000001",
            weekday: 1,
            opens_at: "09:00:00",
            closes_at: "17:00:00",
            closes_next_day: false,
            is_published: true,
          },
          {
            id: "80000000-0000-4000-8000-000000000005",
            restaurant_id: restaurantId,
            branch_id: "20000000-0000-4000-8000-000000000001",
            weekday: 7,
            opens_at: "09:00:00",
            closes_at: "17:00:00",
            closes_next_day: false,
            is_published: true,
          },
          {
            id: "80000000-0000-4000-8000-000000000006",
            restaurant_id: restaurantId,
            branch_id: "20000000-0000-4000-8000-000000000001",
            weekday: 1,
            opens_at: "25:00:00",
            closes_at: "27:00:00",
            closes_next_day: false,
            is_published: true,
          },
        ],
        "/rest/v1/delivery_zones": [
          ...(rowsByPath["/rest/v1/delivery_zones"] ?? []),
          {
            id: "90000000-0000-4000-8000-000000000002",
            restaurant_id: restaurantId,
            branch_id: "20000000-0000-4000-8000-000000000099",
            name_ar: "منطقة أخرى",
            name_en: "Another area",
            delivery_fee: "2.00",
            minimum_order: "10.00",
            is_published: true,
          },
          {
            id: "90000000-0000-4000-8000-000000000003",
            restaurant_id: restaurantId,
            branch_id: "20000000-0000-4000-8000-000000000001",
            name_ar: "دقة غير صالحة",
            name_en: "Invalid precision",
            delivery_fee: "1.005",
            minimum_order: "10.00",
            is_published: true,
          },
        ],
      };
      mockCatalogRows(invalidRows);

      const catalog = await fetchPublishedRestaurantCatalog(restaurantId, "ILS");

      expect(catalog.businessHours.map((hour) => hour.id)).toEqual([
        "80000000-0000-4000-8000-000000000001",
        "80000000-0000-4000-8000-000000000004",
      ]);
      expect(catalog.deliveryZones.map((zone) => zone.id)).toEqual([
        "90000000-0000-4000-8000-000000000001",
      ]);
    });
  });
  describe("published restaurant lookup by slug", () => {
    it("returns a published restaurant by a validated slug", async () => {
      fetchMock.mockResolvedValue(jsonResponse([VALID_RECORD]));
      await expect(fetchPublishedRestaurantBySlug("Demo-Restaurant")).resolves.toEqual(
        VALID_RECORD,
      );
      const url = fetchMock.mock.calls[0]?.[0] as URL;
      expect(url.searchParams.get("select")).toBe(
        "id,slug,name_ar,name_en,description_ar,description_en,currency_code,cover_image_path,is_published",
      );
      expect(url.searchParams.get("slug")).toBe("eq.demo-restaurant");
      expect(url.searchParams.get("is_published")).toBe("eq.true");
      expect(url.searchParams.get("limit")).toBe("1");
      expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ Range: "0-0" });
    });

    it("returns null when no published branch serves the selected service area", async () => {
      fetchMock.mockResolvedValue(jsonResponse([]));

      await expect(
        fetchPublishedRestaurantBySlug("demo-restaurant", { serviceArea: "north-gaza" }),
      ).resolves.toBeNull();

      const url = fetchMock.mock.calls[0]?.[0] as URL;
      expect(url.searchParams.get("select")).toContain("branches!inner(service_area)");
      expect(url.searchParams.get("branches.is_published")).toBe("eq.true");
      expect(url.searchParams.get("branches.service_area")).toBe("eq.north-gaza");
    });

    it("returns null when the slug is not publicly visible", async () => {
      fetchMock.mockResolvedValue(jsonResponse([]));
      await expect(fetchPublishedRestaurantBySlug("not-published")).resolves.toBeNull();
    });

    it("rejects malformed slugs before making a request", async () => {
      await expect(fetchPublishedRestaurantBySlug("../private")).rejects.toMatchObject({
        name: "PublicCatalogError",
        message: "A valid restaurant slug is required.",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
