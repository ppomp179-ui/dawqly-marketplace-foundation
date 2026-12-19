import { describe, expect, it } from "vitest";

import { restaurants, type Restaurant } from "@/data/restaurants";
import type { CurrencyCode } from "@/lib/i18n";
import {
  addToCart,
  emptyCart,
  type CartDraft,
  getCartLineKey,
  getValidCartLines,
  localizeSelectedModifiers,
  MAX_CART_QUANTITY,
  removeFromCart,
  setCartQuantity,
  summarizeCart,
} from "@/lib/cart";

describe("client cart draft domain", () => {
  it("adds lines and merges the same item plus modifier selection", () => {
    const first = addToCart(emptyCart(), "ajeena", "garden-pizza", ["Spicy"]);
    const next = addToCart(first, "ajeena", "garden-pizza", ["Spicy"], 2);
    expect(next.lines).toHaveLength(1);
    expect(next.lines[0]?.quantity).toBe(3);
    expect(first.lines[0]?.quantity).toBe(1);
  });

  it("does not collide when modifier labels contain key separators", () => {
    const first = addToCart(emptyCart(), "demo-restaurant", "demo-item", ["a|b", "c"]);
    const next = addToCart(first, "demo-restaurant", "demo-item", ["a", "b|c"]);

    expect(next.lines).toHaveLength(2);
    expect(getCartLineKey(next.lines[0]!)).not.toBe(getCartLineKey(next.lines[1]!));
  });

  it("keeps different customization choices as separate cart lines", () => {
    const first = addToCart(emptyCart(), "ajeena", "garden-pizza", ["Spicy"]);
    const next = addToCart(first, "ajeena", "garden-pizza", ["Extra cheese"]);
    expect(next.lines).toHaveLength(2);
  });

  it("rejects zero, fractional, and excessive additions", () => {
    const cart = emptyCart();
    expect(addToCart(cart, "ajeena", "garden-pizza", [], 0)).toBe(cart);
    expect(addToCart(cart, "ajeena", "garden-pizza", [], 1.5)).toBe(cart);
    expect(addToCart(cart, "ajeena", "garden-pizza", [], 100)).toBe(cart);
  });

  it("uses the same maximum quantity as the secure submit_order RPC (50)", () => {
    expect(MAX_CART_QUANTITY).toBe(50);
    const cart = addToCart(emptyCart(), "ajeena", "garden-pizza", [], 50);
    expect(cart.lines[0]?.quantity).toBe(50);
    expect(addToCart(emptyCart(), "ajeena", "garden-pizza", [], 51).lines).toHaveLength(0);
    const key = getCartLineKey(cart.lines[0]!);
    expect(setCartQuantity(cart, key, 51)).toBe(cart);
    expect(
      getValidCartLines({ lines: [{ ...cart.lines[0]!, quantity: 51 }] }, restaurants),
    ).toHaveLength(0);
  });

  it("normalizes stored modifier selections by removing duplicates and sorting", () => {
    const valid = getValidCartLines(
      {
        lines: [
          {
            restaurantSlug: "ajeena",
            itemId: "garden-pizza",
            quantity: 1,
            selectedModifiers: ["Spicy", "Extra cheese", "Spicy"],
          },
        ],
      },
      restaurants,
    );
    expect(valid[0]?.selectedModifiers).toEqual(["Extra cheese", "Spicy"]);
  });

  it("calculates item count and subtotal from the catalog, not client line prices", () => {
    const cart = addToCart(emptyCart(), "ajeena", "garden-pizza", [], 2);
    const summary = summarizeCart(cart, restaurants);
    expect(summary.itemCount).toBe(2);
    expect(summary.totals).toEqual([{ currency: "ILS", subtotal: 76 }]);
    expect(summary.hasMixedCurrencies).toBe(false);
    expect(summary.restaurantCount).toBe(1);
  });

  it("keeps a separate subtotal for each currency instead of adding mixed currencies", () => {
    const usdRestaurant: Restaurant = {
      ...restaurants.find((entry) => entry.slug === "ajeena")!,
      slug: "usd-pizza",
      currency: "USD",
    };
    const mixedCatalog = [...restaurants, usdRestaurant];
    let cart = addToCart(emptyCart(), "sofrat-al-balad", "mixed-grill", [], 1);
    cart = addToCart(cart, "usd-pizza", "garden-pizza", [], 2);
    const summary = summarizeCart(cart, mixedCatalog);

    expect(summary.itemCount).toBe(3);
    expect(summary.restaurantCount).toBe(2);
    expect(summary.hasMixedCurrencies).toBe(true);
    expect(summary.totals).toEqual([
      { currency: "ILS", subtotal: 68 },
      { currency: "USD", subtotal: 76 },
    ]);
    expect(JSON.stringify(summary)).not.toContain("144");
  });

  it("merges subtotals when different restaurants use the same currency", () => {
    const secondIlsRestaurant: Restaurant = {
      ...restaurants.find((entry) => entry.slug === "ajeena")!,
      slug: "ajeena-branch",
    };
    const catalog = [...restaurants, secondIlsRestaurant];
    let cart = addToCart(emptyCart(), "sofrat-al-balad", "mixed-grill", [], 1);
    cart = addToCart(cart, "ajeena-branch", "garden-pizza", [], 1);
    const summary = summarizeCart(cart, catalog);

    expect(summary.hasMixedCurrencies).toBe(false);
    expect(summary.totals).toEqual([{ currency: "ILS", subtotal: 106 }]);
  });

  it("does not mix unknown lines into currency totals and rounds fractional sums", () => {
    const tinyRestaurant: Restaurant = {
      ...restaurants[0]!,
      slug: "tiny-price",
      currency: "EUR" as CurrencyCode,
      menu: [{ ...restaurants[0]!.menu[0]!, id: "tiny-item", price: 0.1 }],
    };
    let cart = addToCart(emptyCart(), "tiny-price", "tiny-item", [], 3);
    cart = addToCart(cart, "missing-slug", "missing-item", [], 1);
    const summary = summarizeCart(cart, [...restaurants, tinyRestaurant]);

    expect(summary.totals).toEqual([{ currency: "EUR", subtotal: 0.3 }]);
    expect(summary.hasMixedCurrencies).toBe(false);
    expect(summary.itemCount).toBe(4);
  });

  it("rounds each cart subtotal to its currency's database minor-unit precision", () => {
    const jodRestaurant: Restaurant = {
      ...restaurants[0]!,
      slug: "jod-demo",
      currency: "JOD",
      menu: [{ ...restaurants[0]!.menu[0]!, id: "jod-item", price: 0.001 }],
    };
    const clfRestaurant: Restaurant = {
      ...restaurants[0]!,
      slug: "clf-demo",
      currency: "CLF",
      menu: [{ ...restaurants[0]!.menu[0]!, id: "clf-item", price: 0.0001 }],
    };

    let cart = addToCart(emptyCart(), "jod-demo", "jod-item", [], 3);
    cart = addToCart(cart, "clf-demo", "clf-item", [], 3);
    const summary = summarizeCart(cart, [jodRestaurant, clfRestaurant]);

    expect(summary.totals).toEqual([
      { currency: "CLF", subtotal: 0.0003 },
      { currency: "JOD", subtotal: 0.003 },
    ]);
  });

  it("supports quantity updates and removing a line", () => {
    const cart = addToCart(emptyCart(), "ajeena", "garden-pizza");
    const key = getCartLineKey(cart.lines[0]!);
    expect(setCartQuantity(cart, key, 4).lines[0]?.quantity).toBe(4);
    expect(setCartQuantity(cart, key, 0).lines).toHaveLength(0);
    expect(removeFromCart(cart, key).lines).toHaveLength(0);
  });

  it("filters unknown modifier selections and malformed modifier arrays", () => {
    const valid = addToCart(emptyCart(), "ajeena", "garden-pizza", ["Spicy"]);
    const invalid: unknown = {
      lines: [
        ...valid.lines,
        {
          restaurantSlug: "ajeena",
          itemId: "garden-pizza",
          quantity: 1,
          selectedModifiers: ["Fake option"],
        },
        {
          restaurantSlug: "ajeena",
          itemId: "garden-pizza",
          quantity: 1,
          selectedModifiers: "Spicy",
        },
      ],
    };
    expect(getValidCartLines(invalid as CartDraft, restaurants)).toHaveLength(1);
  });

  it("safely ignores malformed runtime cart lines", () => {
    const malformed: unknown = {
      lines: [
        null,
        12,
        "invalid",
        { restaurantSlug: 3, itemId: "x", quantity: 1, selectedModifiers: [] },
      ],
    };
    expect(getValidCartLines(malformed as CartDraft, restaurants)).toHaveLength(0);
    expect(
      getValidCartLines({ lines: "invalid" } as unknown as CartDraft, restaurants),
    ).toHaveLength(0);
  });

  it("shows stored modifier keys in the active locale without changing draft keys", () => {
    const item = restaurants.find((entry) => entry.slug === "dukan-burger")!.menu[0]!;
    const stored = ["Extra cheese", "No onion"];
    expect(localizeSelectedModifiers(item, stored, "en")).toEqual(["Extra cheese", "No onion"]);
    const arabic = localizeSelectedModifiers(item, stored, "ar");
    expect(arabic).toEqual(["جبنة إضافية", "بدون بصل"]);
    expect(stored).toEqual(["Extra cheese", "No onion"]);
  });

  it("falls back to the stored key when a modifier label is not found", () => {
    const item = restaurants.find((entry) => entry.slug === "dukan-burger")!.menu[0]!;
    expect(localizeSelectedModifiers(item, ["Future option"], "ar")).toEqual(["Future option"]);
  });

  it("filters cart lines whose restaurant or menu item is missing", () => {
    const valid = addToCart(emptyCart(), "ajeena", "garden-pizza");
    const invalid = {
      lines: [
        ...valid.lines,
        { restaurantSlug: "fake", itemId: "fake", quantity: 1, selectedModifiers: [] },
      ],
    };
    expect(getValidCartLines(invalid, restaurants)).toHaveLength(1);
  });
});
