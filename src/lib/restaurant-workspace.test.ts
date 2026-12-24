import { describe, expect, it, vi } from "vitest";

import {
  RestaurantWorkspaceError,
  createWorkspaceBranch,
  createWorkspaceBusinessHour,
  createWorkspaceCategory,
  createWorkspaceDeliveryZone,
  createWorkspaceMenuItem,
  createWorkspaceRestaurant,
  deleteWorkspaceBusinessHour,
  deleteWorkspaceDeliveryZone,
  fetchRestaurantWorkspace,
  fetchWorkspaceCurrencies,
  isRestaurantAuthEnabled,
  isRestaurantOnboardingEnabled,
  updateWorkspaceBranch,
  updateWorkspaceBusinessHour,
  updateWorkspaceDeliveryZone,
  updateWorkspaceMenuItem,
  updateWorkspaceRestaurantCoverImage,
  type RestaurantWorkspaceConfig,
  type WorkspaceBranch,
  type WorkspaceBusinessHour,
  type WorkspaceDeliveryZone,
} from "@/lib/restaurant-workspace";

const USER_ID = "a1000000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "a1000000-0000-4000-8000-000000000002";
const CATEGORY_ID = "a1000000-0000-4000-8000-000000000003";
const ITEM_ID = "a1000000-0000-4000-8000-000000000004";

const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "authenticated" }))}.signature`;
const CONFIG: RestaurantWorkspaceConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};

const RESTAURANT = {
  id: RESTAURANT_ID,
  slug: "demo-restaurant",
  name_ar: "مطعم تجريبي",
  name_en: "Demo Restaurant",
  description_ar: "",
  description_en: "",
  currency_code: "ILS",
  cover_image_path: null,
  is_published: true,
};

const CATEGORY = {
  id: CATEGORY_ID,
  restaurant_id: RESTAURANT_ID,
  name_ar: "المشروبات",
  name_en: "Drinks",
  sort_order: 0,
  is_published: true,
};

const ITEM = {
  id: ITEM_ID,
  restaurant_id: RESTAURANT_ID,
  category_id: CATEGORY_ID,
  name_ar: "عصير",
  name_en: "Juice",
  description_ar: "",
  description_en: "",
  image_path: null,
  price: "12.50",
  sort_order: 0,
  is_available: true,
  is_published: true,
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("restaurant workspace feature gate and data adapter", () => {
  it("keeps restaurant onboarding disabled unless explicitly enabled", () => {
    expect(isRestaurantOnboardingEnabled({})).toBe(false);
    expect(isRestaurantOnboardingEnabled({ VITE_DAWQLY_RESTAURANT_ONBOARDING_MODE: "demo" })).toBe(
      false,
    );
    expect(
      isRestaurantOnboardingEnabled({ VITE_DAWQLY_RESTAURANT_ONBOARDING_MODE: " LIVE " }),
    ).toBe(true);
  });

  it("loads and validates the supported currency options", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse([
        { code: "ILS", minor_units: 2 },
        { code: "JOD", minor_units: 3 },
      ]),
    );
    await expect(fetchWorkspaceCurrencies(CONFIG, {}, fetcher)).resolves.toEqual([
      { code: "ILS", minor_units: 2 },
      { code: "JOD", minor_units: 3 },
    ]);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain("/rest/v1/currencies?");
    expect(init?.method).toBe("GET");

    const invalid = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse([{ code: "ils", minor_units: 8 }]));
    await expect(fetchWorkspaceCurrencies(CONFIG, {}, invalid)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("creates a restaurant through the protected RPC and sends no caller identity", async () => {
    const restaurantId = "a9000000-0000-4000-8000-000000000001";
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(restaurantId));
    await expect(
      createWorkspaceRestaurant(
        CONFIG,
        {
          slug: "  My New Restaurant  ",
          name_ar: " مطعم جديد ",
          name_en: " My New Restaurant ",
          currency_code: "ils",
        },
        fetcher,
      ),
    ).resolves.toBe(restaurantId);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://example.supabase.co/rest/v1/rpc/create_restaurant");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${ACCESS_TOKEN}`,
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      p_slug: "my-new-restaurant",
      p_name_ar: "مطعم جديد",
      p_name_en: "My New Restaurant",
      p_currency_code: "ILS",
    });
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("user_id");
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("owner_id");
  });

  it("rejects invalid restaurant onboarding fields before contacting Supabase", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const valid = {
      slug: "new-restaurant",
      name_ar: "مطعم جديد",
      name_en: "New Restaurant",
      currency_code: "ILS",
    };
    for (const input of [
      { ...valid, slug: "Bad Slug!" },
      { ...valid, slug: "-leading-hyphen" },
      { ...valid, name_ar: " " },
      { ...valid, name_en: "N".repeat(161) },
      { ...valid, currency_code: "IL" },
    ]) {
      await expect(createWorkspaceRestaurant(CONFIG, input, fetcher)).rejects.toMatchObject({
        code: "invalid",
      });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps the restaurant portal hidden unless Auth is explicitly enabled", () => {
    expect(isRestaurantAuthEnabled({})).toBe(false);
    expect(isRestaurantAuthEnabled({ VITE_DAWQLY_AUTH_MODE: "demo" })).toBe(false);
    expect(isRestaurantAuthEnabled({ VITE_DAWQLY_AUTH_MODE: " LIVE " })).toBe(true);
  });

  it("loads only the signed-in user's restaurant memberships and tenant-owned records", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ restaurant_id: RESTAURANT_ID, user_id: USER_ID, role: "editor" }]),
      )
      .mockResolvedValueOnce(jsonResponse([RESTAURANT]))
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([CATEGORY]))
      .mockResolvedValueOnce(jsonResponse([ITEM]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: "a1000000-0000-4000-8000-000000000008",
            restaurant_id: RESTAURANT_ID,
            name_ar: "الإضافات",
            name_en: "Add-ons",
            min_selections: 0,
            max_selections: 2,
            is_published: false,
          },
        ]),
      )
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: "a1000000-0000-4000-8000-000000000009",
            restaurant_id: RESTAURANT_ID,
            modifier_group_id: "a1000000-0000-4000-8000-000000000008",
            name_ar: "جبنة إضافية",
            name_en: "Extra cheese",
            price_delta: "2.50",
            is_available: true,
            is_published: false,
          },
        ]),
      )
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: "a1000000-0000-4000-8000-000000000010",
            restaurant_id: RESTAURANT_ID,
            menu_item_id: ITEM_ID,
            modifier_group_id: "a1000000-0000-4000-8000-000000000008",
            sort_order: 0,
            is_published: false,
          },
        ]),
      )
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: "a1000000-0000-4000-8000-000000000011",
            restaurant_id: RESTAURANT_ID,
            name_ar: "طماطم",
            name_en: "Tomato",
            allergen_code: null,
            is_published: true,
          },
        ]),
      )
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: "a1000000-0000-4000-8000-000000000012",
            restaurant_id: RESTAURANT_ID,
            menu_item_id: ITEM_ID,
            ingredient_id: "a1000000-0000-4000-8000-000000000011",
            is_removable: true,
            is_published: true,
          },
        ]),
      );

    const result = await fetchRestaurantWorkspace(CONFIG, {}, fetcher);

    expect(result.restaurants).toHaveLength(1);
    expect(result.restaurants[0]).toMatchObject({
      id: RESTAURANT_ID,
      role: "editor",
      currency_minor_units: 2,
      categories: [CATEGORY],
      menuItems: [expect.objectContaining(ITEM)],
      businessHours: [],
      deliveryZones: [],
      ingredients: [
        {
          id: "a1000000-0000-4000-8000-000000000011",
          restaurant_id: RESTAURANT_ID,
          name_ar: "طماطم",
          name_en: "Tomato",
          allergen_code: null,
          is_published: true,
        },
      ],
    });
    expect(result.restaurants[0]?.menuItems[0]?.ingredients).toMatchObject([
      {
        id: "a1000000-0000-4000-8000-000000000012",
        is_removable: true,
        ingredient: { name_en: "Tomato", allergen_code: null },
      },
    ]);
    expect(result.restaurants[0]?.menuItems[0]?.modifier_groups).toMatchObject([
      {
        id: "a1000000-0000-4000-8000-000000000010",
        modifier_group_id: "a1000000-0000-4000-8000-000000000008",
        group: {
          name_en: "Add-ons",
          min_selections: 0,
          max_selections: 2,
          options: [{ name_en: "Extra cheese", price_delta: "2.50" }],
        },
      },
    ]);
    expect(fetcher).toHaveBeenCalledTimes(13);

    const [membershipUrl, membershipInit] = fetcher.mock.calls[0] ?? [];
    expect(String(membershipUrl)).toContain("/rest/v1/restaurant_memberships?");
    expect(String(membershipUrl)).toContain(`user_id=eq.${USER_ID}`);
    expect(membershipInit?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${CONFIG.accessToken}`,
    });
    expect(membershipInit?.cache).toBe("no-store");

    const [restaurantUrl] = fetcher.mock.calls[1] ?? [];
    expect(new URL(String(restaurantUrl)).searchParams.get("id")).toBe(`in.(${RESTAURANT_ID})`);

    const [menuUrl] = fetcher.mock.calls[5] ?? [];
    expect(String(menuUrl)).toContain(`restaurant_id=eq.${RESTAURANT_ID}`);
    expect(String(menuUrl)).toContain("price%3A%3Atext");
    expect(new URL(String(fetcher.mock.calls[8]?.[0])).pathname).toBe("/rest/v1/modifier_groups");
    expect(new URL(String(fetcher.mock.calls[9]?.[0])).pathname).toBe("/rest/v1/modifier_options");
    expect(new URL(String(fetcher.mock.calls[10]?.[0])).pathname).toBe(
      "/rest/v1/menu_item_modifier_groups",
    );
    expect(new URL(String(fetcher.mock.calls[11]?.[0])).pathname).toBe("/rest/v1/ingredients");
    expect(new URL(String(fetcher.mock.calls[12]?.[0])).pathname).toBe(
      "/rest/v1/menu_item_ingredients",
    );
  });

  it("returns an empty workspace without querying public or tenant tables", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([]));

    await expect(fetchRestaurantWorkspace(CONFIG, {}, fetcher)).resolves.toEqual({
      restaurants: [],
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects membership rows that claim another user or an invalid role", async () => {
    const wrongOwner = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse([
        {
          restaurant_id: RESTAURANT_ID,
          user_id: "a1990000-0000-4000-8000-000000000099",
          role: "owner",
        },
      ]),
    );
    await expect(fetchRestaurantWorkspace(CONFIG, {}, wrongOwner)).rejects.toBeInstanceOf(
      RestaurantWorkspaceError,
    );
    expect(wrongOwner).toHaveBeenCalledTimes(1);

    const invalidRole = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ restaurant_id: RESTAURANT_ID, user_id: USER_ID, role: "admin" }]),
      );
    await expect(fetchRestaurantWorkspace(CONFIG, {}, invalidRole)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("rejects cross-tenant menu data even if a mocked API returns it", async () => {
    const otherRestaurantItem = { ...ITEM, restaurant_id: "a1990000-0000-4000-8000-000000000099" };
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ restaurant_id: RESTAURANT_ID, user_id: USER_ID, role: "owner" }]),
      )
      .mockResolvedValueOnce(jsonResponse([RESTAURANT]))
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([CATEGORY]))
      .mockResolvedValueOnce(jsonResponse([otherRestaurantItem]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]));

    await expect(fetchRestaurantWorkspace(CONFIG, {}, fetcher)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("rejects business hours or delivery zones that reference a branch outside the tenant workspace", async () => {
    const branchId = "a1000000-0000-4000-8000-000000000005";
    const hour = {
      id: "a1000000-0000-4000-8000-000000000006",
      restaurant_id: RESTAURANT_ID,
      branch_id: "a1990000-0000-4000-8000-000000000099",
      weekday: 1,
      opens_at: "09:00:00",
      closes_at: "17:00:00",
      closes_next_day: false,
      is_published: false,
    };
    const invalidHourFetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ restaurant_id: RESTAURANT_ID, user_id: USER_ID, role: "owner" }]),
      )
      .mockResolvedValueOnce(jsonResponse([RESTAURANT]))
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]))
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: branchId,
            restaurant_id: RESTAURANT_ID,
            name_ar: "فرع",
            name_en: "Branch",
            public_address_ar: "",
            public_address_en: "",
            timezone: "Asia/Gaza",
            is_published: false,
            accepts_dine_in: true,
          },
        ]),
      )
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([hour]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]));

    await expect(fetchRestaurantWorkspace(CONFIG, {}, invalidHourFetcher)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("creates and updates branches with tenant-scoped writes and validated timezone", async () => {
    const branch: WorkspaceBranch = {
      id: "a1000000-0000-4000-8000-000000000005",
      restaurant_id: RESTAURANT_ID,
      name_ar: "فرع النصيرات",
      name_en: "Nuseirat branch",
      public_address_ar: "النصيرات",
      public_address_en: "Nuseirat",
      timezone: "Asia/Gaza",
      service_area: "deir-al-balah",
      is_published: false,
      accepts_dine_in: true,
    };
    const createFetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([branch]));
    const created = await createWorkspaceBranch(
      CONFIG,
      RESTAURANT_ID,
      {
        name_ar: " فرع النصيرات ",
        name_en: " Nuseirat branch ",
        public_address_ar: "النصيرات",
        public_address_en: "Nuseirat",
        service_area: "deir-al-balah",
        accepts_dine_in: true,
      },
      createFetcher,
    );
    expect(created).toEqual(branch);
    const [, createInit] = createFetcher.mock.calls[0] ?? [];
    expect(createInit?.method).toBe("POST");
    expect(JSON.parse(String(createInit?.body))).toMatchObject({
      restaurant_id: RESTAURANT_ID,
      name_ar: "فرع النصيرات",
      timezone: "Asia/Gaza",
      service_area: "deir-al-balah",
      is_published: false,
      accepts_dine_in: true,
    });

    const published = {
      ...branch,
      service_area: "gaza" as const,
      is_published: true,
      accepts_dine_in: false,
    };
    const updateFetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([published]));
    await expect(
      updateWorkspaceBranch(
        CONFIG,
        RESTAURANT_ID,
        branch.id,
        { service_area: "gaza", is_published: true, accepts_dine_in: false },
        updateFetcher,
      ),
    ).resolves.toEqual(published);
    const [url, updateInit] = updateFetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain(`id=eq.${branch.id}`);
    expect(String(url)).toContain(`restaurant_id=eq.${RESTAURANT_ID}`);
    expect(JSON.parse(String(updateInit?.body))).toEqual({
      service_area: "gaza",
      is_published: true,
      accepts_dine_in: false,
    });
    expect(updateInit?.method).toBe("PATCH");
  });

  it("rejects missing or unsupported service areas before branch creation", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      createWorkspaceBranch(CONFIG, RESTAURANT_ID, { name_ar: "فرع", name_en: "Branch" }, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      createWorkspaceBranch(
        CONFIG,
        RESTAURANT_ID,
        { name_ar: "فرع", name_en: "Branch", service_area: "unknown" as never },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each(["khan-yunis", "rafah"] as const)(
    "accepts the %s governorate in authenticated branch creation",
    async (serviceArea) => {
      const branch: WorkspaceBranch = {
        id: "a1000000-0000-4000-8000-000000000099",
        restaurant_id: RESTAURANT_ID,
        name_ar: "فرع تجريبي",
        name_en: "Test branch",
        public_address_ar: "",
        public_address_en: "",
        timezone: "Asia/Gaza",
        service_area: serviceArea,
        is_published: false,
        accepts_dine_in: false,
      };
      const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([branch]));

      await expect(
        createWorkspaceBranch(
          CONFIG,
          RESTAURANT_ID,
          { name_ar: "فرع تجريبي", name_en: "Test branch", service_area: serviceArea },
          fetcher,
        ),
      ).resolves.toEqual(branch);
      expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toMatchObject({
        restaurant_id: RESTAURANT_ID,
        service_area: serviceArea,
      });
    },
  );

  it("rejects invalid branch timezone and oversized address before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      createWorkspaceBranch(
        CONFIG,
        RESTAURANT_ID,
        {
          name_ar: "فرع",
          name_en: "Branch",
          timezone: "Not/A_Real_Zone",
        },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      createWorkspaceBranch(
        CONFIG,
        RESTAURANT_ID,
        {
          name_ar: "فرع",
          name_en: "Branch",
          public_address_ar: "أ".repeat(501),
        },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("creates, updates and deletes tenant-scoped business hours", async () => {
    const hour: WorkspaceBusinessHour = {
      id: "a1000000-0000-4000-8000-000000000006",
      restaurant_id: RESTAURANT_ID,
      branch_id: "a1000000-0000-4000-8000-000000000005",
      weekday: 0,
      opens_at: "09:00:00",
      closes_at: "17:00:00",
      closes_next_day: false,
      is_published: false,
    };
    const createFetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([hour]));
    const created = await createWorkspaceBusinessHour(
      CONFIG,
      RESTAURANT_ID,
      {
        branch_id: hour.branch_id,
        weekday: 0,
        opens_at: "09:00",
        closes_at: "17:00",
        closes_next_day: false,
      },
      createFetcher,
    );
    expect(created).toEqual(hour);
    const [, createInit] = createFetcher.mock.calls[0] ?? [];
    expect(createInit?.method).toBe("POST");
    expect(JSON.parse(String(createInit?.body))).toMatchObject({
      restaurant_id: RESTAURANT_ID,
      branch_id: hour.branch_id,
      opens_at: "09:00:00",
      closes_at: "17:00:00",
      is_published: false,
    });

    const updatedHour = { ...hour, closes_at: "18:00:00", is_published: true };
    const updateFetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([updatedHour]));
    await expect(
      updateWorkspaceBusinessHour(
        CONFIG,
        RESTAURANT_ID,
        hour.id,
        {
          branch_id: hour.branch_id,
          weekday: 0,
          opens_at: "09:00",
          closes_at: "18:00",
          closes_next_day: false,
          is_published: true,
        },
        updateFetcher,
      ),
    ).resolves.toEqual(updatedHour);
    const mismatchedHourFetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ ...updatedHour, id: "a1990000-0000-4000-8000-000000000099" }]),
      );
    await expect(
      updateWorkspaceBusinessHour(
        CONFIG,
        RESTAURANT_ID,
        hour.id,
        {
          branch_id: hour.branch_id,
          weekday: 0,
          opens_at: "09:00",
          closes_at: "18:00",
          closes_next_day: false,
          is_published: true,
        },
        mismatchedHourFetcher,
      ),
    ).rejects.toMatchObject({ code: "server" });
    const [updateUrl, updateInit] = updateFetcher.mock.calls[0] ?? [];
    expect(new URL(String(updateUrl)).searchParams.get("id")).toBe(`eq.${hour.id}`);
    expect(new URL(String(updateUrl)).searchParams.get("restaurant_id")).toBe(
      `eq.${RESTAURANT_ID}`,
    );
    expect(JSON.parse(String(updateInit?.body))).toMatchObject({
      closes_at: "18:00:00",
      is_published: true,
    });

    const deleteFetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(
      deleteWorkspaceBusinessHour(CONFIG, RESTAURANT_ID, hour.id, deleteFetcher),
    ).resolves.toBeUndefined();
    const [deleteUrl, deleteInit] = deleteFetcher.mock.calls[0] ?? [];
    expect(deleteInit?.method).toBe("DELETE");
    expect(new URL(String(deleteUrl)).searchParams.get("restaurant_id")).toBe(
      `eq.${RESTAURANT_ID}`,
    );
  });

  it("validates business-hour ranges and rejects invalid branch/day values before a request", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      createWorkspaceBusinessHour(
        CONFIG,
        RESTAURANT_ID,
        {
          branch_id: "a1000000-0000-4000-8000-000000000005",
          weekday: 7,
          opens_at: "09:00",
          closes_at: "17:00",
          closes_next_day: false,
        },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      createWorkspaceBusinessHour(
        CONFIG,
        RESTAURANT_ID,
        {
          branch_id: "a1000000-0000-4000-8000-000000000005",
          weekday: 0,
          opens_at: "18:00",
          closes_at: "09:00",
          closes_next_day: false,
        },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      createWorkspaceBusinessHour(
        CONFIG,
        RESTAURANT_ID,
        {
          branch_id: "a1000000-0000-4000-8000-000000000005",
          weekday: 0,
          opens_at: "18:00",
          closes_at: "09:00",
          closes_next_day: true,
        },
        vi.fn<typeof fetch>().mockResolvedValueOnce(
          jsonResponse([
            {
              id: "a1000000-0000-4000-8000-000000000006",
              restaurant_id: RESTAURANT_ID,
              branch_id: "a1000000-0000-4000-8000-000000000005",
              weekday: 0,
              opens_at: "18:00:00",
              closes_at: "09:00:00",
              closes_next_day: true,
              is_published: false,
            },
          ]),
        ),
      ),
    ).resolves.toMatchObject({ closes_next_day: true });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("creates, updates and deletes delivery zones with currency precision", async () => {
    const zone: WorkspaceDeliveryZone = {
      id: "a1000000-0000-4000-8000-000000000007",
      restaurant_id: RESTAURANT_ID,
      branch_id: "a1000000-0000-4000-8000-000000000005",
      name_ar: "النصيرات",
      name_en: "Nuseirat",
      delivery_fee: "5.00",
      minimum_order: "20.00",
      is_published: false,
    };
    const createFetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([zone]));
    await expect(
      createWorkspaceDeliveryZone(
        CONFIG,
        RESTAURANT_ID,
        2,
        {
          branch_id: zone.branch_id,
          name_ar: " النصيرات ",
          name_en: " Nuseirat ",
          delivery_fee: "5.00",
          minimum_order: "20.00",
        },
        createFetcher,
      ),
    ).resolves.toEqual(zone);
    const [, createInit] = createFetcher.mock.calls[0] ?? [];
    expect(JSON.parse(String(createInit?.body))).toMatchObject({
      restaurant_id: RESTAURANT_ID,
      branch_id: zone.branch_id,
      delivery_fee: "5.00",
      minimum_order: "20.00",
      is_published: false,
    });

    const updatedZone = { ...zone, delivery_fee: "6.50", is_published: true };
    const updateFetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([updatedZone]));
    await expect(
      updateWorkspaceDeliveryZone(
        CONFIG,
        RESTAURANT_ID,
        zone.id,
        2,
        {
          branch_id: zone.branch_id,
          name_ar: zone.name_ar,
          name_en: zone.name_en,
          delivery_fee: "6.50",
          minimum_order: "20.00",
          is_published: true,
        },
        updateFetcher,
      ),
    ).resolves.toEqual(updatedZone);
    const [updateUrl, updateInit] = updateFetcher.mock.calls[0] ?? [];
    expect(new URL(String(updateUrl)).searchParams.get("id")).toBe(`eq.${zone.id}`);
    expect(new URL(String(updateUrl)).searchParams.get("restaurant_id")).toBe(
      `eq.${RESTAURANT_ID}`,
    );
    expect(JSON.parse(String(updateInit?.body))).toMatchObject({
      delivery_fee: "6.50",
      is_published: true,
    });

    const deleteFetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(
      deleteWorkspaceDeliveryZone(CONFIG, RESTAURANT_ID, zone.id, deleteFetcher),
    ).resolves.toBeUndefined();
    const [deleteUrl, deleteInit] = deleteFetcher.mock.calls[0] ?? [];
    expect(deleteInit?.method).toBe("DELETE");
    expect(new URL(String(deleteUrl)).searchParams.get("id")).toBe(`eq.${zone.id}`);
  });

  it("rejects delivery prices that exceed currency precision before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      createWorkspaceDeliveryZone(
        CONFIG,
        RESTAURANT_ID,
        2,
        {
          branch_id: "a1000000-0000-4000-8000-000000000005",
          name_ar: "المنطقة",
          name_en: "Zone",
          delivery_fee: "1.005",
          minimum_order: "10.00",
        },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("creates a category only with valid bilingual names and validates the returned tenant", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([CATEGORY]));
    const created = await createWorkspaceCategory(
      CONFIG,
      RESTAURANT_ID,
      { name_ar: " المشروبات ", name_en: " Drinks ", sort_order: 0 },
      fetcher,
    );
    expect(created).toEqual(CATEGORY);
    const [, init] = fetcher.mock.calls[0] ?? [];
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      restaurant_id: RESTAURANT_ID,
      name_ar: "المشروبات",
      name_en: "Drinks",
      is_published: false,
    });
  });

  it("creates menu items with exact decimal strings and does not use floating-point values", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([ITEM]));
    const created = await createWorkspaceMenuItem(
      CONFIG,
      RESTAURANT_ID,
      2,
      {
        category_id: CATEGORY_ID,
        name_ar: "عصير",
        name_en: "Juice",
        price: "12.50",
      },
      fetcher,
    );
    expect(created.price).toBe("12.50");
    const [, init] = fetcher.mock.calls[0] ?? [];
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      restaurant_id: RESTAURANT_ID,
      category_id: CATEGORY_ID,
      price: "12.50",
      is_available: true,
      is_published: false,
    });

    const invalid = vi.fn<typeof fetch>();
    await expect(
      createWorkspaceMenuItem(
        CONFIG,
        RESTAURANT_ID,
        2,
        { category_id: CATEGORY_ID, name_ar: "عصير", name_en: "Juice", price: "12.505" },
        invalid,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(invalid).not.toHaveBeenCalled();
  });

  it("updates only explicit menu fields and scopes the mutation to the restaurant", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ ...ITEM, is_available: false }]));
    const updated = await updateWorkspaceMenuItem(
      CONFIG,
      RESTAURANT_ID,
      ITEM_ID,
      { is_available: false },
      2,
      fetcher,
    );
    expect(updated.is_available).toBe(false);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain(`id=eq.${ITEM_ID}`);
    expect(String(url)).toContain(`restaurant_id=eq.${RESTAURANT_ID}`);
    expect(JSON.parse(String(init?.body))).toEqual({ is_available: false });
    expect(init?.method).toBe("PATCH");
  });

  it("saves a tenant-owned menu image path and rejects cross-tenant paths", async () => {
    const imagePath = `${RESTAURANT_ID}/menu-items/a1000000-0000-4000-8000-000000000009.webp`;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ ...ITEM, image_path: imagePath }]));
    const updated = await updateWorkspaceMenuItem(
      CONFIG,
      RESTAURANT_ID,
      ITEM_ID,
      { image_path: imagePath },
      2,
      fetcher,
    );
    expect(updated.image_path).toBe(imagePath);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain(`restaurant_id=eq.${RESTAURANT_ID}`);
    expect(JSON.parse(String(init?.body))).toEqual({ image_path: imagePath });

    const invalid = vi.fn<typeof fetch>();
    await expect(
      updateWorkspaceMenuItem(
        CONFIG,
        RESTAURANT_ID,
        ITEM_ID,
        {
          image_path:
            "a1990000-0000-4000-8000-000000000099/menu-items/a1000000-0000-4000-8000-000000000009.webp",
        },
        2,
        invalid,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(invalid).not.toHaveBeenCalled();
  });

  it("updates only the current restaurant cover reference and rejects another tenant path", async () => {
    const imagePath = `${RESTAURANT_ID}/restaurants/a1000000-0000-4000-8000-000000000009.webp`;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ id: RESTAURANT_ID, cover_image_path: imagePath }]));
    await expect(
      updateWorkspaceRestaurantCoverImage(CONFIG, RESTAURANT_ID, imagePath, fetcher),
    ).resolves.toBe(imagePath);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain(`id=eq.${RESTAURANT_ID}`);
    expect(JSON.parse(String(init?.body))).toEqual({ cover_image_path: imagePath });

    const invalid = vi.fn<typeof fetch>();
    await expect(
      updateWorkspaceRestaurantCoverImage(
        CONFIG,
        RESTAURANT_ID,
        "a1990000-0000-4000-8000-000000000099/restaurants/a1000000-0000-4000-8000-000000000009.webp",
        invalid,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(invalid).not.toHaveBeenCalled();
  });

  it("rejects privileged keys, mismatched JWTs and unsafe origins before making a request", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const serviceToken = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "service_role" }))}.signature`;
    const mismatchedToken = `header.${btoa(JSON.stringify({ sub: RESTAURANT_ID, role: "authenticated" }))}.signature`;

    for (const config of [
      { ...CONFIG, publishableKey: "sb_secret_not-for-browser" },
      { ...CONFIG, accessToken: serviceToken },
      { ...CONFIG, accessToken: mismatchedToken },
      { ...CONFIG, url: "https://attacker.example" },
      { ...CONFIG, url: "https://example.supabase.co:8443" },
      { ...CONFIG, url: "https://example.supabase.co?next=https://attacker.example" },
    ]) {
      await expect(fetchRestaurantWorkspace(config, {}, fetcher)).rejects.toMatchObject({
        code: "configuration",
      });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
});
