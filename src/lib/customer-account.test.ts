import { describe, expect, it, vi } from "vitest";

import {
  CustomerAccountError,
  createCustomerAddress,
  deleteCustomerAddress,
  fetchCustomerAddresses,
  fetchCustomerProfile,
  setDefaultCustomerAddress,
  updateCustomerAddress,
  updateCustomerProfile,
  type CustomerAccountConfig,
} from "@/lib/customer-account";

const USER_ID = "f2900000-0000-4000-8000-000000000001";
const ADDRESS_ID = "f2910000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "authenticated" }))}.signature`;
const CONFIG: CustomerAccountConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};
const ADDRESS_INPUT = {
  label: "home" as const,
  recipient_name: "Customer A",
  phone: "0599000000",
  city: "Gaza",
  address_line: "Nuseirat - Main Street",
  details: "Near the market",
};
const ADDRESS = {
  ...ADDRESS_INPUT,
  id: ADDRESS_ID,
  user_id: USER_ID,
  is_default: false,
  created_at: "2026-12-20T00:00:00Z",
  updated_at: "2026-12-20T00:00:00Z",
};
const PROFILE = {
  user_id: USER_ID,
  display_name: "Customer A",
  preferred_locale: "ar" as const,
  created_at: "2026-12-20T00:00:00Z",
  updated_at: "2026-12-20T00:00:00Z",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("customer profile and address API", () => {
  it("rejects unsafe Supabase origins and tokens before sending private customer data", async () => {
    const serviceToken = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "service_role" }))}.signature`;
    const mismatchedToken = `header.${btoa(JSON.stringify({ sub: ADDRESS_ID, role: "authenticated" }))}.signature`;
    const fetcher = vi.fn<typeof fetch>();

    for (const config of [
      { ...CONFIG, url: "https://attacker.example" },
      { ...CONFIG, url: "https://user:password@example.supabase.co" },
      { ...CONFIG, url: "https://example.supabase.co/rest/v1" },
      { ...CONFIG, publishableKey: "sb_secret_test_key" },
      { ...CONFIG, accessToken: serviceToken },
      { ...CONFIG, accessToken: mismatchedToken },
    ]) {
      await expect(fetchCustomerProfile(config, fetcher)).rejects.toMatchObject({
        code: "configuration",
      });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fetches only the signed-in customer's profile using the access token", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([PROFILE]));
    await expect(fetchCustomerProfile(CONFIG, fetcher)).resolves.toEqual(PROFILE);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain("/rest/v1/profiles?");
    expect(String(url)).toContain(`user_id=eq.${USER_ID}`);
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${CONFIG.accessToken}`,
    });
  });

  it("updates only the permitted profile fields", async () => {
    const updated = {
      ...PROFILE,
      display_name: "Updated Customer",
      preferred_locale: "en" as const,
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([updated]));
    await expect(
      updateCustomerProfile(
        CONFIG,
        { display_name: " Updated Customer ", preferred_locale: "en" },
        fetcher,
      ),
    ).resolves.toEqual(updated);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain(`user_id=eq.${USER_ID}`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({
      display_name: "Updated Customer",
      preferred_locale: "en",
    });
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("user_id");
  });

  it("rejects invalid profile changes before sending a request", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      updateCustomerProfile(CONFIG, { display_name: " ", preferred_locale: "ar" }, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      updateCustomerProfile(CONFIG, { display_name: "A", preferred_locale: "fr" as "ar" }, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fetches customer addresses in default-first, most-recent order", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([ADDRESS]));
    await expect(fetchCustomerAddresses(CONFIG, fetcher)).resolves.toEqual([ADDRESS]);
    const [url] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain("/rest/v1/customer_addresses?");
    expect(String(url)).toContain(`user_id=eq.${USER_ID}`);
    expect(String(url)).toContain("order=is_default.desc,created_at.desc,id.asc");
  });

  it("creates an address only for the current user and never lets the browser choose default", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([ADDRESS], 201));
    await expect(createCustomerAddress(CONFIG, ADDRESS_INPUT, fetcher)).resolves.toEqual(ADDRESS);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "https://example.supabase.co/rest/v1/customer_addresses?select=id,user_id,label,recipient_name,phone,city,address_line,details,is_default,created_at,updated_at",
    );
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ Prefer: "return=representation" });
    expect(JSON.parse(String(init?.body))).toEqual({
      ...ADDRESS_INPUT,
      user_id: USER_ID,
      is_default: false,
    });
  });

  it("rejects invalid address input without contacting Supabase", async () => {
    const fetcher = vi.fn<typeof fetch>();
    for (const input of [
      { ...ADDRESS_INPUT, label: "billing" as "home" },
      { ...ADDRESS_INPUT, recipient_name: " " },
      { ...ADDRESS_INPUT, phone: "abc" },
      { ...ADDRESS_INPUT, city: " " },
      { ...ADDRESS_INPUT, address_line: "x" },
      { ...ADDRESS_INPUT, details: "d".repeat(501) },
    ]) {
      await expect(createCustomerAddress(CONFIG, input, fetcher)).rejects.toBeInstanceOf(
        CustomerAccountError,
      );
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("updates only the selected address owned by the active user", async () => {
    const updated = { ...ADDRESS, address_line: "Updated street" };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([updated]));
    await expect(
      updateCustomerAddress(
        CONFIG,
        ADDRESS_ID,
        { ...ADDRESS_INPUT, address_line: "Updated street" },
        fetcher,
      ),
    ).resolves.toEqual(updated);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain(`id=eq.${ADDRESS_ID}`);
    expect(String(url)).toContain(`user_id=eq.${USER_ID}`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("user_id");
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("is_default");
  });

  it("deletes only an address owned by the active user and requires one returned row", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([{ id: ADDRESS_ID }]));
    await expect(deleteCustomerAddress(CONFIG, ADDRESS_ID, fetcher)).resolves.toBeUndefined();
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain(`id=eq.${ADDRESS_ID}`);
    expect(String(url)).toContain(`user_id=eq.${USER_ID}`);
    expect(init?.method).toBe("DELETE");
    expect(init?.headers).toMatchObject({ Prefer: "return=representation" });
  });

  it("uses the atomic RPC to set or clear the default address", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(ADDRESS_ID))
      .mockResolvedValueOnce(jsonResponse(null));
    await expect(setDefaultCustomerAddress(CONFIG, ADDRESS_ID, fetcher)).resolves.toBe(ADDRESS_ID);
    await expect(setDefaultCustomerAddress(CONFIG, null, fetcher)).resolves.toBeNull();
    const [firstUrl, firstInit] = fetcher.mock.calls[0] ?? [];
    const [secondUrl, secondInit] = fetcher.mock.calls[1] ?? [];
    expect(String(firstUrl)).toContain("/rest/v1/rpc/set_default_customer_address");
    expect(JSON.parse(String(firstInit?.body))).toEqual({ p_address_id: ADDRESS_ID });
    expect(String(secondUrl)).toContain("/rest/v1/rpc/set_default_customer_address");
    expect(JSON.parse(String(secondInit?.body))).toEqual({ p_address_id: null });
  });

  it("maps permission, missing-row, and network failures without exposing response content", async () => {
    const forbidden = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ message: "secret detail" }, 403));
    await expect(fetchCustomerAddresses(CONFIG, forbidden)).rejects.toMatchObject({ code: "auth" });

    const absent = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([], 200));
    await expect(deleteCustomerAddress(CONFIG, ADDRESS_ID, absent)).rejects.toMatchObject({
      code: "server",
    });

    const offline = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    await expect(fetchCustomerAddresses(CONFIG, offline)).rejects.toMatchObject({
      code: "network",
    });
  });
});
