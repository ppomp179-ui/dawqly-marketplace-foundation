import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchRestaurantOrders: vi.fn(),
  fetchRestaurantOrderAuditEvents: vi.fn(),
  isRestaurantOrdersEnabled: vi.fn(() => true),
  transitionRestaurantOrder: vi.fn(),
  useAuth: vi.fn(),
  useLocale: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({ useAuth: mocks.useAuth }));
vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/restaurant-orders", () => ({
  fetchRestaurantOrders: mocks.fetchRestaurantOrders,
  isRestaurantOrdersEnabled: mocks.isRestaurantOrdersEnabled,
  transitionRestaurantOrder: mocks.transitionRestaurantOrder,
}));
vi.mock("@/lib/restaurant-order-audit", () => ({
  fetchRestaurantOrderAuditEvents: mocks.fetchRestaurantOrderAuditEvents,
}));

const USER_ID = "ab100000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "ab100000-0000-4000-8000-000000000002";
const ORDER_ID = "ab100000-0000-4000-8000-000000000003";
const ACTOR_ID = "ab100000-0000-4000-8000-000000000004";

const RESTAURANT = {
  id: RESTAURANT_ID,
  slug: "audit-demo",
  name_ar: "مطعم تجريبي",
  name_en: "Audit Demo",
  description_ar: "",
  description_en: "",
  cover_image_path: null,
  currency_code: "ILS",
  currency_minor_units: 2,
  is_published: true,
  role: "owner" as const,
  branches: [],
  businessHours: [],
  deliveryZones: [],
  categories: [],
  ingredients: [],
  menuItems: [],
};

const EVENT = {
  id: "1",
  restaurant_id: RESTAURANT_ID,
  actor_user_id: ACTOR_ID,
  entity_id: ORDER_ID,
  previous_status: "ready" as const,
  new_status: "out_for_delivery" as const,
  actor_role: "authenticated",
  occurred_at: "2026-12-20T19:30:00.000Z",
};

let RestaurantOrderQueue: typeof import("@/components/restaurant/restaurant-order-queue").RestaurantOrderQueue;

beforeAll(async () => {
  vi.stubEnv("VITE_DAWQLY_RESTAURANT_ORDERS_MODE", "live");
  ({ RestaurantOrderQueue } = await import("@/components/restaurant/restaurant-order-queue"));
});

beforeEach(() => {
  mocks.useLocale.mockReturnValue({ locale: "en" });
  mocks.useAuth.mockReturnValue({
    status: "signed-in",
    user: { id: USER_ID, email: "restaurant@example.test" },
    authConfig: {
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_test_key",
    },
    accessToken: "signed-in-access-token",
  });
  mocks.fetchRestaurantOrders.mockReset().mockResolvedValue([]);
  mocks.fetchRestaurantOrderAuditEvents.mockReset().mockResolvedValue([EVENT]);
  mocks.transitionRestaurantOrder.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe("RestaurantOrderQueue audit visibility", () => {
  it("loads and renders status audit history for a restaurant owner", async () => {
    render(<RestaurantOrderQueue restaurant={RESTAURANT} />);

    expect(await screen.findByText("Order status audit history")).toBeInTheDocument();
    expect(await screen.findByText("Out for delivery")).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.fetchRestaurantOrderAuditEvents).toHaveBeenCalledWith(
        expect.objectContaining({ userId: USER_ID }),
        RESTAURANT_ID,
        expect.objectContaining({ limit: 50 }),
      ),
    );
  });

  it("loads and renders status audit history for a restaurant manager", async () => {
    render(<RestaurantOrderQueue restaurant={{ ...RESTAURANT, role: "manager" }} />);

    expect(await screen.findByText("Order status audit history")).toBeInTheDocument();
    expect(mocks.fetchRestaurantOrderAuditEvents).toHaveBeenCalledTimes(1);
  });

  it("does not load or render owner/manager audit history for an editor", async () => {
    render(<RestaurantOrderQueue restaurant={{ ...RESTAURANT, role: "editor" }} />);

    expect(
      await screen.findByText(
        "Only owners and managers can change order status. Editors can review orders.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Order status audit history")).not.toBeInTheDocument();
    expect(mocks.fetchRestaurantOrderAuditEvents).not.toHaveBeenCalled();
  });
});
