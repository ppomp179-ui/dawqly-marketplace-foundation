import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/contexts/locale-context";
import { restaurants } from "@/data/restaurants";
import { addToCart, emptyCart, type CartDraft } from "@/lib/cart";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

import { DemoCartPage } from "@/routes/cart";

const restaurant = restaurants.find((entry) => entry.slug === "ajeena")!;
const item = restaurant.menu.find((entry) => entry.id === "garden-pizza")!;

function seedCart() {
  const cart = addToCart(emptyCart(), restaurant.slug, item.id);
  window.localStorage.setItem("dawqly-cart-draft", JSON.stringify(cart));
}

function readStoredCart(): CartDraft {
  return JSON.parse(window.localStorage.getItem("dawqly-cart-draft") ?? '{"lines":[]}') as CartDraft;
}

function renderCart() {
  return render(
    <LocaleProvider>
      <DemoCartPage />
    </LocaleProvider>,
  );
}

describe("DemoCartPage quantity and removal controls", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("persists quantity increases and decreases in the local cart draft", async () => {
    seedCart();
    renderCart();

    const article = screen.getByRole("heading", { name: item.name.ar }).closest("article");
    expect(article).not.toBeNull();
    const itemCard = within(article!);

    await waitFor(() => expect(itemCard.getByText("1")).toBeInTheDocument());

    fireEvent.click(
      itemCard.getByRole("button", { name: `زيادة كمية ${item.name.ar}` }),
    );
    await waitFor(() => {
      expect(itemCard.getByText("2")).toBeInTheDocument();
      expect(readStoredCart().lines[0]?.quantity).toBe(2);
    });

    fireEvent.click(
      itemCard.getByRole("button", { name: `تقليل كمية ${item.name.ar}` }),
    );
    await waitFor(() => {
      expect(itemCard.getByText("1")).toBeInTheDocument();
      expect(readStoredCart().lines[0]?.quantity).toBe(1);
    });
  });

  it("removes a cart line and clears the persisted draft", async () => {
    seedCart();
    renderCart();

    const article = screen.getByRole("heading", { name: item.name.ar }).closest("article");
    expect(article).not.toBeNull();

    fireEvent.click(
      within(article!).getByRole("button", { name: `حذف ${item.name.ar}` }),
    );

    expect(await screen.findByText("السلة فارغة")).toBeInTheDocument();
    await waitFor(() => expect(readStoredCart().lines).toHaveLength(0));
  });

  it("clears every line when the clear-cart button is activated", async () => {
    seedCart();
    renderCart();

    fireEvent.click(screen.getByRole("button", { name: "إفراغ السلة" }));

    expect(await screen.findByText("السلة فارغة")).toBeInTheDocument();
    await waitFor(() => expect(readStoredCart().lines).toHaveLength(0));
  });
});
