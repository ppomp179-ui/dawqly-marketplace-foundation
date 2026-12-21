/**
 * Live catalogue cart draft. It stores identifiers and quantities only.
 * It never stores trusted prices, delivery fees, totals, or display labels.
 */
export type LiveCartLine = {
  menuItemId: string;
  quantity: number;
  selectedOptionIds: string[];
  removedIngredientIds: string[];
};

export type LiveCartDraft = {
  restaurantId: string;
  restaurantSlug: string;
  lines: LiveCartLine[];
};

export const LIVE_CART_STORAGE_KEY = "dawqly-live-cart-v1";
export const MAX_LIVE_CART_LINES = 50;
export const MAX_LIVE_CART_QUANTITY = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function emptyLiveCart(): LiveCartDraft | null {
  return null;
}

export function parseLiveCart(value: unknown): LiveCartDraft | null {
  if (
    !isRecord(value) ||
    typeof value["restaurantId"] !== "string" ||
    !UUID.test(value["restaurantId"]) ||
    typeof value["restaurantSlug"] !== "string" ||
    !/^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(value["restaurantSlug"]) ||
    !Array.isArray(value["lines"]) ||
    value["lines"].length < 1 ||
    value["lines"].length > MAX_LIVE_CART_LINES
  ) {
    return null;
  }

  const lines: LiveCartLine[] = [];
  const seen = new Set<string>();
  for (const rawLine of value["lines"]) {
    if (
      !isRecord(rawLine) ||
      typeof rawLine["menuItemId"] !== "string" ||
      !UUID.test(rawLine["menuItemId"]) ||
      !Number.isInteger(rawLine["quantity"]) ||
      (rawLine["quantity"] as number) < 1 ||
      (rawLine["quantity"] as number) > MAX_LIVE_CART_QUANTITY ||
      !Array.isArray(rawLine["selectedOptionIds"]) ||
      rawLine["selectedOptionIds"].length > 40 ||
      rawLine["selectedOptionIds"].some((id) => typeof id !== "string" || !UUID.test(id)) ||
      (rawLine["removedIngredientIds"] !== undefined &&
        (!Array.isArray(rawLine["removedIngredientIds"]) ||
          rawLine["removedIngredientIds"].length > 40 ||
          rawLine["removedIngredientIds"].some(
            (id) => typeof id !== "string" || !UUID.test(id),
          )))
    ) {
      return null;
    }

    const optionIds = [...new Set(rawLine["selectedOptionIds"] as string[])].sort();
    if (optionIds.length !== rawLine["selectedOptionIds"].length) return null;
    const rawRemoved = Array.isArray(rawLine["removedIngredientIds"])
      ? (rawLine["removedIngredientIds"] as string[])
      : [];
    const removedIngredientIds = [...new Set(rawRemoved)].sort();
    if (removedIngredientIds.length !== rawRemoved.length) return null;
    const line: LiveCartLine = {
      menuItemId: rawLine["menuItemId"],
      quantity: rawLine["quantity"] as number,
      selectedOptionIds: optionIds,
      removedIngredientIds,
    };
    const key = getLiveCartLineKey(line);
    if (seen.has(key)) return null;
    seen.add(key);
    lines.push(line);
  }

  return {
    restaurantId: value["restaurantId"],
    restaurantSlug: value["restaurantSlug"],
    lines,
  };
}

export function getLiveCartLineKey(line: LiveCartLine): string {
  return JSON.stringify([
    line.menuItemId,
    [...line.selectedOptionIds].sort(),
    [...line.removedIngredientIds].sort(),
  ]);
}

/**
 * Returns null when the existing cart belongs to another restaurant or the
 * incoming identifiers/quantities are invalid. Mixed-restaurant checkout is
 * deliberately rejected here and must also be enforced by the server RPC.
 */
export function addLiveCartItem(
  cart: LiveCartDraft | null,
  restaurantId: string,
  restaurantSlug: string,
  menuItemId: string,
  selectedOptionIds: string[] = [],
  removedIngredientIds: string[] = [],
): LiveCartDraft | null {
  if (
    !UUID.test(restaurantId) ||
    !/^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(restaurantSlug) ||
    !UUID.test(menuItemId) ||
    !Array.isArray(selectedOptionIds) ||
    selectedOptionIds.length > 40 ||
    selectedOptionIds.some((id) => typeof id !== "string" || !UUID.test(id)) ||
    new Set(selectedOptionIds).size !== selectedOptionIds.length ||
    !Array.isArray(removedIngredientIds) ||
    removedIngredientIds.length > 40 ||
    removedIngredientIds.some((id) => typeof id !== "string" || !UUID.test(id)) ||
    new Set(removedIngredientIds).size !== removedIngredientIds.length
  ) {
    return null;
  }
  if (cart && (cart.restaurantId !== restaurantId || cart.restaurantSlug !== restaurantSlug)) {
    return null;
  }

  const incoming: LiveCartLine = {
    menuItemId,
    quantity: 1,
    selectedOptionIds: [...selectedOptionIds].sort(),
    removedIngredientIds: [...removedIngredientIds].sort(),
  };
  const key = getLiveCartLineKey(incoming);
  const lines = cart?.lines ?? [];
  const existing = lines.find((line) => getLiveCartLineKey(line) === key);

  if (existing) {
    return {
      restaurantId,
      restaurantSlug,
      lines: lines.map((line) =>
        getLiveCartLineKey(line) === key
          ? { ...line, quantity: Math.min(MAX_LIVE_CART_QUANTITY, line.quantity + 1) }
          : line,
      ),
    };
  }

  if (lines.length >= MAX_LIVE_CART_LINES) return null;
  return { restaurantId, restaurantSlug, lines: [...lines, incoming] };
}

export function setLiveCartQuantity(
  cart: LiveCartDraft,
  key: string,
  quantity: number,
): LiveCartDraft | null {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_LIVE_CART_QUANTITY) {
    return cart;
  }
  const lines = cart.lines.flatMap((line) => {
    if (getLiveCartLineKey(line) !== key) return [line];
    return quantity === 0 ? [] : [{ ...line, quantity }];
  });
  return lines.length === 0 ? null : { ...cart, lines };
}

export function removeLiveCartItem(cart: LiveCartDraft, key: string): LiveCartDraft | null {
  return setLiveCartQuantity(cart, key, 0);
}

export function readLiveCart(
  storage: Pick<Storage, "getItem" | "removeItem"> | null,
): LiveCartDraft | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LIVE_CART_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const cart = parseLiveCart(parsed);
    if (!cart) storage.removeItem(LIVE_CART_STORAGE_KEY);
    return cart;
  } catch {
    try {
      storage.removeItem(LIVE_CART_STORAGE_KEY);
    } catch {
      // Storage may be disabled; the cart remains unavailable for this session.
    }
    return null;
  }
}
