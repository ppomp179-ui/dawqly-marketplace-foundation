import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { RestaurantOrder } from "@/lib/restaurant-orders";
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

const DELIVERY_ORDER: RestaurantOrder = {
  id: ORDER_ID,
  restaurant_id: RESTAURANT_ID,
  branch_id: "ab100000-0000-4000-8000-000000000005",
  delivery_zone_id: "ab100000-0000-4000-8000-000000000006",
  fulfillment_type: "delivery",
  status: "pending",
  currency_code: "ILS",
  customer_name: "Test Customer",
  customer_phone: "+970599000000",
  delivery_address: "Gaza test address",
  customer_note: "",
  subtotal: "68.00",
  delivery_fee: "10.00",
  total: "78.00",
  created_at: "2026-12-24T10:00:00.000Z",
  updated_at: "2026-12-24T10:00:00.000Z",
  currency_minor_units: 2,
  items: [
    {
      id: "ab100000-0000-4000-8000-000000000007",
      order_id: ORDER_ID,
      menu_item_id: null,
      item_name_ar: "وجبة اختبار",
      item_name_en: "Test meal",
      unit_price: "68.00",
      quantity: 1,
      selected_options: [],
      removed_ingredients: [],
      line_total: "68.00",
    },
  ],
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

  it("accepts a delivery order, refreshes the queue and confirms the updated state", async () => {
    const acceptedOrder = { ...DELIVERY_ORDER, status: "accepted" as const };
    mocks.fetchRestaurantOrders
      .mockResolvedValueOnce([DELIVERY_ORDER])
      .mockResolvedValueOnce([acceptedOrder]);

    render(<RestaurantOrderQueue restaurant={RESTAURANT} />);

    expect(await screen.findByText("Pending review")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept order" }));

    await waitFor(() => {
      expect(mocks.transitionRestaurantOrder).toHaveBeenCalledWith(
        expect.objectContaining({ userId: USER_ID }),
        ORDER_ID,
        "pending",
        "accepted",
        undefined,
        "delivery",
      );
    });

    expect(await screen.findByText("Accepted")).toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent("Order status updated.");
    expect(mocks.fetchRestaurantOrders).toHaveBeenCalledTimes(2);
    expect(mocks.fetchRestaurantOrders).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: USER_ID }),
      RESTAURANT_ID,
      { limit: 50 },
    );
  });

  it("uses the dine-in served action instead of starting a delivery", async () => {
    const readyDineInOrder: RestaurantOrder = {
      ...DELIVERY_ORDER,
      fulfillment_type: "dine_in",
      delivery_zone_id: null,
      delivery_address: "",
      delivery_fee: "0.00",
      subtotal: "68.00",
      total: "68.00",
      status: "ready",
    };
    const servedOrder = { ...readyDineInOrder, status: "completed" as const };
    mocks.fetchRestaurantOrders
      .mockResolvedValueOnce([readyDineInOrder])
      .mockResolvedValueOnce([servedOrder]);

    render(<RestaurantOrderQueue restaurant={RESTAURANT} />);

    expect(await screen.findByText("Test Customer")).toBeInTheDocument();
    const orderCard = screen.getByText("Test Customer").closest("article");
    expect(orderCard).not.toBeNull();
    expect(within(orderCard!).getByText("Ready")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mark served" }));

    await waitFor(() => {
      expect(mocks.transitionRestaurantOrder).toHaveBeenCalledWith(
        expect.objectContaining({ userId: USER_ID }),
        ORDER_ID,
        "ready",
        "completed",
        undefined,
        "dine_in",
      );
    });

    expect(await screen.findByText("Served")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start delivery" })).not.toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent("Order status updated.");
  });

  it("shows a safe error and preserves the current status when a transition fails", async () => {
    mocks.fetchRestaurantOrders.mockResolvedValueOnce([DELIVERY_ORDER]);
    mocks.transitionRestaurantOrder.mockRejectedValueOnce(new Error("permission denied"));

    render(<RestaurantOrderQueue restaurant={RESTAURANT} />);

    expect(await screen.findByText("Pending review")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept order" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load orders or update their status. Check the session and permissions.",
    );
    expect(screen.getByText("Pending review")).toBeInTheDocument();
    expect(mocks.fetchRestaurantOrders).toHaveBeenCalledTimes(1);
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
