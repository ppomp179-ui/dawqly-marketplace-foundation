import type { MenuItem, Restaurant } from "@/data/restaurants";
import { getCurrencyMinorUnits, type CurrencyCode, type Locale } from "@/lib/i18n";

/**
 * A client-side order draft only. It is not a submitted order and must never
 * be treated as trusted checkout data by a server.
 */
export type CartLine = {
  restaurantSlug: string;
  itemId: string;
  quantity: number;
  selectedModifiers: string[];
};

export type CartDraft = {
  lines: CartLine[];
};

export type CartCurrencyTotal = {
  currency: CurrencyCode;
  subtotal: number;
};

export type CartSummary = {
  itemCount: number;
  // One subtotal per currency. Amounts in different currencies are never added together.
  totals: CartCurrencyTotal[];
  hasMixedCurrencies: boolean;
  restaurantCount: number;
};

// Must match the secure submit_order RPC limit so a draft can never exceed what checkout accepts.
export const MAX_CART_QUANTITY = 50;

function lineKey(line: Pick<CartLine, "restaurantSlug" | "itemId" | "selectedModifiers">) {
  return [line.restaurantSlug, line.itemId, [...line.selectedModifiers].sort().join("|")].join(
    "::",
  );
}

export function emptyCart(): CartDraft {
  return { lines: [] };
}

export function addToCart(
  cart: CartDraft,
  restaurantSlug: string,
  itemId: string,
  selectedModifiers: string[] = [],
  quantity = 1,
): CartDraft {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_CART_QUANTITY) return cart;

  const incoming: CartLine = {
    restaurantSlug,
    itemId,
    quantity,
    selectedModifiers: [...new Set(selectedModifiers)].sort(),
  };
  const key = lineKey(incoming);
  const existing = cart.lines.find((line) => lineKey(line) === key);

  if (!existing) return { lines: [...cart.lines, incoming] };

  return {
    lines: cart.lines.map((line) =>
      lineKey(line) === key
        ? { ...line, quantity: Math.min(MAX_CART_QUANTITY, line.quantity + quantity) }
        : line,
    ),
  };
}

export function setCartQuantity(cart: CartDraft, key: string, quantity: number): CartDraft {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_CART_QUANTITY) return cart;

  return {
    lines: cart.lines.flatMap((line) => {
      if (lineKey(line) !== key) return [line];
      return quantity === 0 ? [] : [{ ...line, quantity }];
    }),
  };
}

export function removeFromCart(cart: CartDraft, key: string): CartDraft {
  return { lines: cart.lines.filter((line) => lineKey(line) !== key) };
}

export function getCartLineKey(line: CartLine): string {
  return lineKey(line);
}

/**
 * Cart lines store the stable English modifier key so the same draft merges across
 * languages. Convert that key to the active locale only for display.
 */
export function localizeSelectedModifiers(
  item: Pick<MenuItem, "modifiers">,
  selectedModifiers: string[],
  locale: Locale,
): string[] {
  return selectedModifiers.map(
    (selected) => item.modifiers.find((modifier) => modifier.en === selected)?.[locale] ?? selected,
  );
}

function roundMoney(value: number, currency: CurrencyCode): number {
  const scale = 10 ** getCurrencyMinorUnits(currency);
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

export function summarizeCart(cart: CartDraft, restaurants: Restaurant[]): CartSummary {
  const itemCount = cart.lines.reduce((total, line) => total + line.quantity, 0);
  const restaurantCount = new Set(cart.lines.map((line) => line.restaurantSlug)).size;
  const subtotalByCurrency = new Map<CurrencyCode, number>();

  for (const line of cart.lines) {
    const restaurant = restaurants.find((entry) => entry.slug === line.restaurantSlug);
    const item = restaurant?.menu.find((entry) => entry.id === line.itemId);
    if (!restaurant || !item) continue;
    const current = subtotalByCurrency.get(restaurant.currency) ?? 0;
    subtotalByCurrency.set(restaurant.currency, current + item.price * line.quantity);
  }

  const totals = [...subtotalByCurrency.entries()]
    .map(([currency, subtotal]) => ({ currency, subtotal: roundMoney(subtotal, currency) }))
    .sort((left, right) => left.currency.localeCompare(right.currency));

  return {
    itemCount,
    totals,
    hasMixedCurrencies: totals.length > 1,
    restaurantCount,
  };
}

/** Revalidates draft line references against the current catalog before use. */
export function getValidCartLines(cart: CartDraft, restaurants: Restaurant[]): CartLine[] {
  if (!cart || !Array.isArray(cart.lines)) return [];

  return cart.lines.flatMap((line) => {
    if (
      !line ||
      typeof line !== "object" ||
      typeof line.restaurantSlug !== "string" ||
      typeof line.itemId !== "string"
    ) {
      return [];
    }

    const restaurant = restaurants.find((entry) => entry.slug === line.restaurantSlug);
    const item: MenuItem | undefined = restaurant?.menu.find((entry) => entry.id === line.itemId);
    if (
      !item ||
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > MAX_CART_QUANTITY ||
      !Array.isArray(line.selectedModifiers)
    ) {
      return [];
    }

    const allowedModifiers = new Set(item.modifiers.map((modifier) => modifier.en));
    if (
      !line.selectedModifiers.every(
        (modifier) => typeof modifier === "string" && allowedModifiers.has(modifier),
      )
    ) {
      return [];
    }

    return [
      {
        restaurantSlug: line.restaurantSlug,
        itemId: line.itemId,
        quantity: line.quantity,
        selectedModifiers: [...new Set(line.selectedModifiers)].sort(),
      },
    ];
  });
}
