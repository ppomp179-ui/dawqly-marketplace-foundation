import { describe, expect, it, vi } from "vitest";

import {
  RestaurantWorkspaceError,
  createWorkspaceMenuItemModifierGroup,
  createWorkspaceModifierGroup,
  createWorkspaceModifierOption,
  updateWorkspaceMenuItemModifierGroup,
  updateWorkspaceModifierGroup,
  updateWorkspaceModifierOption,
  type RestaurantWorkspaceConfig,
  type WorkspaceModifierGroup,
} from "@/lib/restaurant-workspace";

const USER_ID = "b1000000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "b1000000-0000-4000-8000-000000000002";
const ITEM_ID = "b1000000-0000-4000-8000-000000000003";
const GROUP_ID = "b1000000-0000-4000-8000-000000000004";
const OPTION_ID = "b1000000-0000-4000-8000-000000000005";
const ASSIGNMENT_ID = "b1000000-0000-4000-8000-000000000006";
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "authenticated" }))}.signature`;

const CONFIG: RestaurantWorkspaceConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};

const GROUP: WorkspaceModifierGroup = {
  id: GROUP_ID,
  restaurant_id: RESTAURANT_ID,
  name_ar: "الإضافات",
  name_en: "Add-ons",
  min_selections: 0,
  max_selections: 2,
  is_published: false,
  options: [],
};

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("restaurant modifier management adapter", () => {
  it("creates a bilingual modifier group with validated selection limits", async () => {
    const group = {
      id: GROUP_ID,
      restaurant_id: RESTAURANT_ID,
      name_ar: "الإضافات",
      name_en: "Add-ons",
      min_selections: 0,
      max_selections: 2,
      is_published: false,
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([group]));

    await expect(
      createWorkspaceModifierGroup(
        CONFIG,
        RESTAURANT_ID,
        {
          name_ar: " الإضافات ",
          name_en: " Add-ons ",
          min_selections: 0,
          max_selections: 2,
        },
        fetcher,
      ),
    ).resolves.toEqual({ ...group, options: [] });

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain("/rest/v1/modifier_groups?");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      restaurant_id: RESTAURANT_ID,
      name_ar: "الإضافات",
      name_en: "Add-ons",
      min_selections: 0,
      max_selections: 2,
      is_published: false,
    });
  });

  it("rejects invalid group limits before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      createWorkspaceModifierGroup(
        CONFIG,
        RESTAURANT_ID,
        {
          name_ar: "الإضافات",
          name_en: "Add-ons",
          min_selections: 3,
          max_selections: 2,
        },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("creates a modifier option using exact currency precision", async () => {
    const option = {
      id: OPTION_ID,
      restaurant_id: RESTAURANT_ID,
      modifier_group_id: GROUP_ID,
      name_ar: "جبنة إضافية",
      name_en: "Extra cheese",
      price_delta: "2.50",
      is_available: true,
      is_published: false,
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([option]));

    await expect(
      createWorkspaceModifierOption(
        CONFIG,
        RESTAURANT_ID,
        GROUP_ID,
        2,
        {
          name_ar: " جبنة إضافية ",
          name_en: " Extra cheese ",
          price_delta: "2.50",
        },
        fetcher,
      ),
    ).resolves.toEqual(option);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain("/rest/v1/modifier_options?");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      restaurant_id: RESTAURANT_ID,
      modifier_group_id: GROUP_ID,
      price_delta: "2.50",
      is_available: true,
      is_published: false,
    });
  });

  it("rejects modifier prices beyond currency precision before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      createWorkspaceModifierOption(
        CONFIG,
        RESTAURANT_ID,
        GROUP_ID,
        2,
        {
          name_ar: "جبنة",
          name_en: "Cheese",
          price_delta: "1.005",
        },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("updates group publication and selection rules with tenant-scoped filters", async () => {
    const updated = {
      id: GROUP_ID,
      restaurant_id: RESTAURANT_ID,
      name_ar: "الإضافات",
      name_en: "Add-ons",
      min_selections: 1,
      max_selections: 3,
      is_published: true,
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([updated]));

    await expect(
      updateWorkspaceModifierGroup(
        CONFIG,
        RESTAURANT_ID,
        GROUP_ID,
        {
          min_selections: 1,
          max_selections: 3,
          is_published: true,
        },
        fetcher,
      ),
    ).resolves.toEqual(updated);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).searchParams.get("id")).toBe(`eq.${GROUP_ID}`);
    expect(new URL(String(url)).searchParams.get("restaurant_id")).toBe(`eq.${RESTAURANT_ID}`);
    expect(JSON.parse(String(init?.body))).toEqual({
      min_selections: 1,
      max_selections: 3,
      is_published: true,
    });
  });

  it("updates option availability and publication without changing its parent group", async () => {
    const updated = {
      id: OPTION_ID,
      restaurant_id: RESTAURANT_ID,
      modifier_group_id: GROUP_ID,
      name_ar: "جبنة إضافية",
      name_en: "Extra cheese",
      price_delta: "2.50",
      is_available: false,
      is_published: true,
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([updated]));

    await expect(
      updateWorkspaceModifierOption(
        CONFIG,
        RESTAURANT_ID,
        GROUP_ID,
        OPTION_ID,
        2,
        { is_available: false, is_published: true },
        fetcher,
      ),
    ).resolves.toEqual(updated);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).searchParams.get("modifier_group_id")).toBe(`eq.${GROUP_ID}`);
    expect(JSON.parse(String(init?.body))).toEqual({
      is_available: false,
      is_published: true,
    });
  });

  it("links a modifier group to a menu item as an unpublished tenant-scoped assignment", async () => {
    const row = {
      id: ASSIGNMENT_ID,
      restaurant_id: RESTAURANT_ID,
      menu_item_id: ITEM_ID,
      modifier_group_id: GROUP_ID,
      sort_order: 2,
      is_published: false,
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([row]));

    await expect(
      createWorkspaceMenuItemModifierGroup(CONFIG, RESTAURANT_ID, ITEM_ID, GROUP, 2, fetcher),
    ).resolves.toMatchObject({ ...row, group: GROUP });

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain("/rest/v1/menu_item_modifier_groups?");
    expect(JSON.parse(String(init?.body))).toEqual({
      restaurant_id: RESTAURANT_ID,
      menu_item_id: ITEM_ID,
      modifier_group_id: GROUP_ID,
      sort_order: 2,
      is_published: false,
    });
  });

  it("publishes an assignment only within its item and restaurant scope", async () => {
    const assignment = {
      id: ASSIGNMENT_ID,
      restaurant_id: RESTAURANT_ID,
      menu_item_id: ITEM_ID,
      modifier_group_id: GROUP_ID,
      sort_order: 0,
      is_published: false,
      group: GROUP,
    };
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ ...assignment, group: undefined, is_published: true }]),
      );

    await expect(
      updateWorkspaceMenuItemModifierGroup(CONFIG, RESTAURANT_ID, assignment, true, fetcher),
    ).resolves.toMatchObject({ ...assignment, is_published: true });

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).searchParams.get("menu_item_id")).toBe(`eq.${ITEM_ID}`);
    expect(new URL(String(url)).searchParams.get("restaurant_id")).toBe(
      `eq.${RESTAURANT_ID}`,
    );
    expect(JSON.parse(String(init?.body))).toEqual({ is_published: true });
  });

  it("rejects modifier group records assigned to another restaurant", async () => {
    const invalid = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse([
        {
          id: GROUP_ID,
          restaurant_id: "b1990000-0000-4000-8000-000000000099",
          name_ar: "الإضافات",
          name_en: "Add-ons",
          min_selections: 0,
          max_selections: 2,
          is_published: false,
        },
      ]),
    );

    await expect(
      createWorkspaceModifierGroup(
        CONFIG,
        RESTAURANT_ID,
        {
          name_ar: "الإضافات",
          name_en: "Add-ons",
          min_selections: 0,
          max_selections: 2,
        },
        invalid,
      ),
    ).rejects.toBeInstanceOf(RestaurantWorkspaceError);
  });
});
