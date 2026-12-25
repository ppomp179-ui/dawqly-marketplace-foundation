import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CheckoutError } from "@/lib/checkout-rpc";
import { CHECKOUT_IDEMPOTENCY_STORAGE_PREFIX } from "@/lib/checkout-idempotency";

const mocks = vi.hoisted(() => ({
  fetchCustomerAddresses: vi.fn(),
  fetchPublishedRestaurantBySlug: vi.fn(),
  fetchPublishedRestaurantCatalog: vi.fn(),
  isLiveCatalogEnabled: vi.fn(() => true),
  isLiveCheckoutEnabled: vi.fn(() => true),
  submitCheckout: vi.fn(),
  signInAnonymously: vi.fn(),
  useAuth: vi.fn(),
  useLocale: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({ useAuth: mocks.useAuth }));
vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/catalog-mode", () => ({ isLiveCatalogEnabled: mocks.isLiveCatalogEnabled }));
vi.mock("@/lib/checkout-rpc", () => ({
  CheckoutError: class CheckoutError extends Error {
    code: string;
    constructor(message: string, code: string) {
      super(message);
      this.code = code;
    }
  },
  isLiveCheckoutEnabled: mocks.isLiveCheckoutEnabled,
  submitCheckout: mocks.submitCheckout,
}));
vi.mock("@/lib/customer-account", () => ({
  fetchCustomerAddresses: mocks.fetchCustomerAddresses,
}));
vi.mock("@/lib/supabase-public", () => ({
  fetchPublishedRestaurantBySlug: mocks.fetchPublishedRestaurantBySlug,
  fetchPublishedRestaurantCatalog: mocks.fetchPublishedRestaurantCatalog,
}));
vi.mock("@/components/auth/turnstile-captcha", () => ({
  TurnstileCaptcha: ({
    onTokenChange,
  }: {
    siteKey: string;
    onTokenChange: (token: string | null) => void;
  }) => (
    <button type="button" onClick={() => onTokenChange("turnstile-test-token")}>
      Mock CAPTCHA success
    </button>
  ),
}));
vi.mock("@/components/auth/account-dialog", () => ({
  AccountDialog: () => <button type="button">Account</button>,
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    asChild,
    size: _size,
    variant: _variant,
    ...props
  }: {
    children: ReactNode;
    asChild?: boolean;
    size?: string;
    variant?: string;
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    onClick?: () => void;
    className?: string;
    "aria-label"?: string;
  }) => (asChild ? <>{children}</> : <button {...props}>{children}</button>),
}));

const restaurantId = "a1000000-0000-4000-8000-000000000001";
const branchId = "a2000000-0000-4000-8000-000000000001";
const zoneId = "a3000000-0000-4000-8000-000000000001";
const itemId = "a4000000-0000-4000-8000-000000000001";
const ingredientId = "a9000000-0000-4000-8000-000000000001";
const ingredientAssignmentId = "a9100000-0000-4000-8000-000000000001";
const orderId = "a5000000-0000-4000-8000-000000000001";
const userId = "a6000000-0000-4000-8000-000000000001";
const addressId = "a7000000-0000-4000-8000-000000000001";

const restaurant = {
  id: restaurantId,
  slug: "demo-restaurant",
  name_ar: "مطعم تجريبي",
  name_en: "Demo Restaurant",
  description_ar: "",
  description_en: "",
  currency_code: "ILS",
  is_published: true as const,
};

const catalog = {
  currency: { code: "ILS", minor_units: 2 },
  branches: [
    {
      id: branchId,
      restaurant_id: restaurantId,
      name_ar: "الفرع الرئيسي",
      name_en: "Main branch",
      public_address_ar: "غزة",
      public_address_en: "Gaza",
      timezone: "Asia/Gaza",
      is_published: true as const,
      accepts_dine_in: true,
    },
  ],
  businessHours: [],
  deliveryZones: [
    {
      id: zoneId,
      restaurant_id: restaurantId,
      branch_id: branchId,
      name_ar: "النصيرات",
      name_en: "Nuseirat",
      delivery_fee: "5.00",
      minimum_order: "20.00",
      is_published: true as const,
    },
  ],
  categories: [],
  menuItems: [
    {
      id: itemId,
      restaurant_id: restaurantId,
      category_id: "a8000000-0000-4000-8000-000000000001",
      name_ar: "وجبة تجريبية",
      name_en: "Sample meal",
      description_ar: "",
      description_en: "",
      price: "25.00",
      is_available: true,
      sort_order: 0,
      is_published: true as const,
      modifier_groups: [],
      ingredients: [
        {
          id: ingredientAssignmentId,
          is_removable: true,
          ingredient: {
            id: ingredientId,
            restaurant_id: restaurantId,
            name_ar: "طماطم",
            name_en: "Tomato",
            allergen_code: null,
            is_published: true as const,
          },
        },
      ],
    },
  ],
};

const address = {
  id: addressId,
  user_id: userId,
  label: "home" as const,
  recipient_name: "Test Customer",
  phone: "+970599000000",
  city: "Nuseirat",
  address_line: "Main Street",
  details: "Near the square",
  is_default: true,
  created_at: "2026-12-20T10:00:00Z",
  updated_at: "2026-12-20T10:00:00Z",
};

let LiveCartCheckout: typeof import("@/components/marketplace/live-cart-checkout").LiveCartCheckout;

beforeAll(async () => {
  vi.stubEnv("VITE_DAWQLY_AUTH_MODE", "live");
  vi.stubEnv("VITE_DAWQLY_GUEST_CHECKOUT", "true");
  vi.stubEnv("VITE_DAWQLY_TURNSTILE_SITE_KEY", "0x4AAAAAAATestSiteKey1234");
  ({ LiveCartCheckout } = await import("@/components/marketplace/live-cart-checkout"));
});

beforeEach(() => {
  mocks.useLocale.mockReturnValue({ locale: "en", locationId: "gaza" });
  mocks.useAuth.mockReturnValue({
    status: "signed-in",
    user: { id: userId, email: "customer@example.test" },
    signInAnonymously: mocks.signInAnonymously,
    authConfig: {
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_test",
    },
    accessToken: "a".repeat(40),
  });
  mocks.fetchCustomerAddresses.mockReset().mockResolvedValue([address]);
  mocks.fetchPublishedRestaurantBySlug.mockReset().mockResolvedValue(restaurant);
  mocks.fetchPublishedRestaurantCatalog.mockReset().mockResolvedValue(catalog);
  mocks.submitCheckout.mockReset().mockResolvedValue({ orderId, confirmed: true });
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.localStorage.setItem(
    "dawqly-live-cart-v1",
    JSON.stringify({
      restaurantId,
      restaurantSlug: "demo-restaurant",
      lines: [
        {
          menuItemId: itemId,
          quantity: 2,
          selectedOptionIds: [],
          removedIngredientIds: [],
        },
      ],
    }),
  );
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.clearAllMocks();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe("LiveCartCheckout", () => {
  it("submits only restaurant, branch, zone and catalogue identifiers plus quantities", async () => {
    render(<LiveCartCheckout />);

    const submit = await screen.findByRole("button", { name: "Submit order" });
    expect(mocks.fetchPublishedRestaurantBySlug).toHaveBeenCalledWith(
      "demo-restaurant",
      expect.objectContaining({ serviceArea: "gaza" }),
    );
    expect(mocks.fetchPublishedRestaurantCatalog).toHaveBeenCalledWith(
      restaurantId,
      "ILS",
      expect.objectContaining({ serviceArea: "gaza" }),
    );
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);

    await waitFor(() => expect(mocks.submitCheckout).toHaveBeenCalledTimes(1));
    const [config, payload] = (
      mocks.submitCheckout.mock.calls as unknown as Array<
        [Record<string, unknown>, Record<string, unknown>]
      >
    )[0]!;

    expect(config).toMatchObject({
      supabaseUrl: "https://example.supabase.co",
      anonKey: "sb_publishable_test",
      liveEnabled: true,
    });
    expect(payload).toMatchObject({
      p_restaurant_id: restaurantId,
      p_branch_id: branchId,
      p_delivery_zone_id: zoneId,
      p_fulfillment_type: "delivery",
      p_customer_name: address.recipient_name,
      p_customer_phone: address.phone,
      p_delivery_address: "Nuseirat، Main Street، Near the square",
      p_items: [
        {
          menu_item_id: itemId,
          quantity: 2,
          selected_option_ids: [],
          removed_ingredient_ids: [],
        },
      ],
    });
    expect(payload).toHaveProperty("p_request_key");
    expect(payload).not.toHaveProperty("p_total");
    expect(payload).not.toHaveProperty("p_delivery_fee");
    expect(payload).not.toHaveProperty("p_unit_price");

    expect(await screen.findByText(orderId)).toBeInTheDocument();
    expect(window.localStorage.getItem("dawqly-live-cart-v1")).toBeNull();
  });

  it("loads a cart item from a later menu page by its selected item ID", async () => {
    const secondPageItemId = "a4000000-0000-4000-8000-000000000002";
    const secondPageItem = {
      ...catalog.menuItems[0]!,
      id: secondPageItemId,
      name_ar: "صنف من الصفحة التالية",
      name_en: "Page two meal",
    };

    mocks.fetchPublishedRestaurantCatalog.mockImplementation(
      async (_restaurantId, _currencyCode, options) => ({
        ...catalog,
        menuItems: options?.menuItemIds?.includes(secondPageItemId) ? [secondPageItem] : [],
      }),
    );
    window.localStorage.setItem(
      "dawqly-live-cart-v1",
      JSON.stringify({
        restaurantId,
        restaurantSlug: "demo-restaurant",
        lines: [
          {
            menuItemId: secondPageItemId,
            quantity: 1,
            selectedOptionIds: [],
            removedIngredientIds: [],
          },
        ],
      }),
    );

    render(<LiveCartCheckout />);

    expect(await screen.findByText("Page two meal")).toBeInTheDocument();
    const submit = await screen.findByRole("button", { name: "Submit order" });
    await waitFor(() => expect(submit).toBeEnabled());
    expect(mocks.fetchPublishedRestaurantCatalog).toHaveBeenCalledWith(
      restaurantId,
      "ILS",
      expect.objectContaining({
        page: 0,
        pageSize: 200,
        menuItemIds: [secondPageItemId],
      }),
    );
  });

  it("accepts international phone numbers containing spaces", async () => {
    const addressWithSpacedPhone = { ...address, phone: "+970 59 900 0000" };
    mocks.fetchCustomerAddresses.mockResolvedValue([addressWithSpacedPhone]);

    render(<LiveCartCheckout />);

    const submit = await screen.findByRole("button", { name: "Submit order" });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);

    await waitFor(() => expect(mocks.submitCheckout).toHaveBeenCalledTimes(1));
    const [, payload] = (
      mocks.submitCheckout.mock.calls as unknown as Array<
        [Record<string, unknown>, Record<string, unknown>]
      >
    )[0]!;
    expect(payload["p_customer_phone"]).toBe("+970 59 900 0000");
  });

  it("shows ingredient exclusions and sends their IDs to the secure checkout RPC", async () => {
    window.localStorage.setItem(
      "dawqly-live-cart-v1",
      JSON.stringify({
        restaurantId,
        restaurantSlug: "demo-restaurant",
        lines: [
          {
            menuItemId: itemId,
            quantity: 1,
            selectedOptionIds: [],
            removedIngredientIds: [ingredientId],
          },
        ],
      }),
    );

    render(<LiveCartCheckout />);

    expect(await screen.findByText("Without: Tomato")).toBeInTheDocument();
    const submit = await screen.findByRole("button", { name: "Submit order" });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);

    await waitFor(() => expect(mocks.submitCheckout).toHaveBeenCalledTimes(1));
    const [, payload] = (
      mocks.submitCheckout.mock.calls as unknown as Array<
        [Record<string, unknown>, Record<string, unknown>]
      >
    )[0]!;
    expect(payload["p_items"]).toEqual([
      {
        menu_item_id: itemId,
        quantity: 1,
        selected_option_ids: [],
        removed_ingredient_ids: [ingredientId],
      },
    ]);
  });

  it("reuses the idempotency key after network failures and a page remount", async () => {
    mocks.submitCheckout
      .mockRejectedValueOnce(new CheckoutError("temporary network error", "network"))
      .mockRejectedValueOnce(new CheckoutError("temporary network error", "network"))
      .mockResolvedValueOnce({ orderId, confirmed: true });

    const firstView = render(<LiveCartCheckout />);
    let submit = await screen.findByRole("button", { name: "Submit order" });
    await waitFor(() => expect(submit).toBeEnabled());

    fireEvent.click(submit);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("safe retries reuse"));
    expect(window.localStorage.getItem("dawqly-live-cart-v1")).not.toBeNull();

    fireEvent.click(submit);
    await waitFor(() => expect(mocks.submitCheckout).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("safe retries reuse"));

    const callsBeforeReload = mocks.submitCheckout.mock.calls as unknown as Array<
      [Record<string, unknown>, Record<string, unknown>]
    >;
    const firstRequestKey = callsBeforeReload[0]![1]["p_request_key"];
    expect(callsBeforeReload[1]![1]["p_request_key"]).toBe(firstRequestKey);

    firstView.unmount();
    render(<LiveCartCheckout />);
    submit = await screen.findByRole("button", { name: "Submit order" });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    await waitFor(() => expect(mocks.submitCheckout).toHaveBeenCalledTimes(3));

    const calls = mocks.submitCheckout.mock.calls as unknown as Array<
      [Record<string, unknown>, Record<string, unknown>]
    >;
    expect(calls[2]![1]["p_request_key"]).toBe(firstRequestKey);
    expect(await screen.findByText(orderId)).toBeInTheDocument();
    expect(
      window.sessionStorage.getItem(`${CHECKOUT_IDEMPOTENCY_STORAGE_PREFIX}:${userId}`),
    ).toBeNull();
  });

  it("requires a Turnstile token before creating a guest session", async () => {
    const signInGuest = vi.fn().mockResolvedValue(undefined);
    mocks.useAuth.mockReturnValue({
      status: "signed-out",
      user: null,
      authConfig: {
        url: "https://example.supabase.co",
        publishableKey: "sb_publishable_test",
      },
      accessToken: null,
      signInAnonymously: signInGuest,
    });

    render(<LiveCartCheckout />);
    const continueButton = await screen.findByRole("button", { name: "Continue as guest" });
    expect(continueButton).toBeDisabled();
    expect(signInGuest).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Mock CAPTCHA success" }));
    await waitFor(() => expect(continueButton).toBeEnabled());
    fireEvent.click(continueButton);

    await waitFor(() => expect(signInGuest).toHaveBeenCalledWith("turnstile-test-token"));
    expect(mocks.submitCheckout).not.toHaveBeenCalled();
  });

  it("keeps saved-address and manual-address controls uniquely labelled", async () => {
    render(<LiveCartCheckout />);

    const savedAddressSelect = await screen.findByLabelText("Use a saved address");
    expect(savedAddressSelect.tagName).toBe("SELECT");
    expect(savedAddressSelect).toHaveAttribute("id", "live-checkout-saved-address");

    const manualAddressInput = await screen.findByLabelText("Full delivery address");
    expect(manualAddressInput.tagName).toBe("INPUT");
    expect(manualAddressInput).toHaveAttribute("id", "live-checkout-address");

    const ids = [...document.querySelectorAll<HTMLElement>("[id]")].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("submits a dine-in order without requiring a delivery zone or address", async () => {
    render(<LiveCartCheckout />);

    const dineInChoice = await screen.findByLabelText("Dine in at the restaurant");
    fireEvent.click(dineInChoice);

    const submit = await screen.findByRole("button", { name: "Submit order" });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);

    await waitFor(() => expect(mocks.submitCheckout).toHaveBeenCalledTimes(1));
    const [, payload] = (
      mocks.submitCheckout.mock.calls as unknown as Array<
        [Record<string, unknown>, Record<string, unknown>]
      >
    )[0]!;
    expect(payload).toMatchObject({
      p_restaurant_id: restaurantId,
      p_branch_id: branchId,
      p_fulfillment_type: "dine_in",
      p_delivery_zone_id: null,
      p_delivery_address: "",
      p_customer_name: address.recipient_name,
      p_customer_phone: address.phone,
      p_items: [{ menu_item_id: itemId, quantity: 2, selected_option_ids: [] }],
    });
    expect(payload).not.toHaveProperty("p_total");
    expect(payload).not.toHaveProperty("p_delivery_fee");
    expect(await screen.findByText(orderId)).toBeInTheDocument();
  });
});
