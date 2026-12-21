import { describe, expect, it } from "vitest";

import {
  addLiveCartItem,
  getLiveCartLineKey,
  parseLiveCart,
  readLiveCart,
  removeLiveCartItem,
  setLiveCartQuantity,
  LIVE_CART_STORAGE_KEY,
  type LiveCartDraft,
} from "@/lib/live-cart";

const RESTAURANT_ID = "a1000000-0000-4000-8000-000000000001";
const OTHER_RESTAURANT_ID = "a1000000-0000-4000-8000-000000000002";
const ITEM_ID = "a2000000-0000-4000-8000-000000000001";
const OTHER_ITEM_ID = "a2000000-0000-4000-8000-000000000002";
const OPTION_ID = "a3000000-0000-4000-8000-000000000001";
const INGREDIENT_ID = "a4000000-0000-4000-8000-000000000001";

const cart: LiveCartDraft = {
  restaurantId: RESTAURANT_ID,
  restaurantSlug: "demo-restaurant",
  lines: [
    {
      menuItemId: ITEM_ID,
      quantity: 1,
      selectedOptionIds: [OPTION_ID],
      removedIngredientIds: [],
    },
  ],
};

describe("identifier-only live cart", () => {
  it("parses a valid draft without accepting price or total fields", () => {
    expect(parseLiveCart({ ...cart, total: "0.01", lines: cart.lines })).toEqual(cart);
  });

  it("normalizes older cart lines without removed ingredient selections", () => {
    const legacy = {
      ...cart,
      lines: [{ menuItemId: ITEM_ID, quantity: 1, selectedOptionIds: [OPTION_ID] }],
    };
    expect(parseLiveCart(legacy)?.lines[0]?.removedIngredientIds).toEqual([]);
  });

  it("rejects malformed identifiers, quantities, duplicate options and oversized carts", () => {
    expect(parseLiveCart({ ...cart, restaurantId: "not-a-uuid" })).toBeNull();
    expect(parseLiveCart({ ...cart, lines: [{ ...cart.lines[0], quantity: 0 }] })).toBeNull();
    expect(
      parseLiveCart({
        ...cart,
        lines: [{ ...cart.lines[0], selectedOptionIds: [OPTION_ID, OPTION_ID] }],
      }),
    ).toBeNull();
    expect(
      parseLiveCart({
        ...cart,
        lines: Array.from({ length: 51 }, (_, index) => ({
          menuItemId: index % 2 ? ITEM_ID : OTHER_ITEM_ID,
          quantity: 1,
          selectedOptionIds: [],
        })),
      }),
    ).toBeNull();
  });

  it("merges the same item and option combination and keeps different options separate", () => {
    const first = addLiveCartItem(null, RESTAURANT_ID, "demo-restaurant", ITEM_ID, [OPTION_ID]);
    expect(first).not.toBeNull();
    const second = addLiveCartItem(first, RESTAURANT_ID, "demo-restaurant", ITEM_ID, [OPTION_ID]);
    expect(second?.lines).toHaveLength(1);
    expect(second?.lines[0]?.quantity).toBe(2);

    const third = addLiveCartItem(second, RESTAURANT_ID, "demo-restaurant", ITEM_ID, []);
    expect(third?.lines).toHaveLength(2);

    const withRemoval = addLiveCartItem(
      third,
      RESTAURANT_ID,
      "demo-restaurant",
      ITEM_ID,
      [OPTION_ID],
      [INGREDIENT_ID],
    );
    expect(withRemoval?.lines).toHaveLength(3);
    expect(withRemoval?.lines[2]?.removedIngredientIds).toEqual([INGREDIENT_ID]);
  });

  it("rejects malformed ingredient identifiers and duplicate removals", () => {
    expect(
      addLiveCartItem(null, RESTAURANT_ID, "demo-restaurant", ITEM_ID, [], ["bad-id"]),
    ).toBeNull();
    expect(
      addLiveCartItem(
        null,
        RESTAURANT_ID,
        "demo-restaurant",
        ITEM_ID,
        [],
        [INGREDIENT_ID, INGREDIENT_ID],
      ),
    ).toBeNull();
    expect(
      parseLiveCart({
        ...cart,
        lines: [{ ...cart.lines[0], removedIngredientIds: [INGREDIENT_ID, INGREDIENT_ID] }],
      }),
    ).toBeNull();
  });

  it("refuses mixed restaurants and invalid incoming option identifiers", () => {
    expect(
      addLiveCartItem(cart, OTHER_RESTAURANT_ID, "other-restaurant", OTHER_ITEM_ID, []),
    ).toBeNull();
    expect(
      addLiveCartItem(null, RESTAURANT_ID, "demo-restaurant", ITEM_ID, ["invalid"]),
    ).toBeNull();
  });

  it("does not exceed the server quantity cap and supports removal", () => {
    const atLimit = { ...cart, lines: [{ ...cart.lines[0]!, quantity: 50 }] };
    const capped = addLiveCartItem(atLimit, RESTAURANT_ID, "demo-restaurant", ITEM_ID, [OPTION_ID]);
    expect(capped?.lines[0]?.quantity).toBe(50);

    const removed = setLiveCartQuantity(atLimit, getLiveCartLineKey(atLimit.lines[0]!), 0);
    expect(removed).toBeNull();
    expect(removeLiveCartItem(cart, "unknown-line")).toEqual(cart);
  });

  it("removes invalid persisted drafts instead of trusting stale browser data", () => {
    const values = new Map<string, string>([
      [
        LIVE_CART_STORAGE_KEY,
        JSON.stringify({ ...cart, lines: [{ ...cart.lines[0], quantity: 999 }] }),
      ],
    ]);
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
    };
    expect(readLiveCart(storage)).toBeNull();
    expect(values.has(LIVE_CART_STORAGE_KEY)).toBe(false);
  });
});
