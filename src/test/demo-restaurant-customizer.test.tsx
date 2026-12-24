import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/contexts/locale-context";
import { restaurants } from "@/data/restaurants";
import { getTranslation } from "@/lib/i18n";
import type { CartDraft } from "@/lib/cart";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
  Link: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

import { DemoRestaurantDetailPage } from "@/routes/restaurants.$slug";

const restaurant = restaurants.find((entry) => entry.slug === "ajeena")!;
const menuItem = restaurant.menu.find((entry) => entry.id === "garden-pizza")!;
const modifier = menuItem.modifiers.find((entry) => entry.en === "Spicy")!;
const t = getTranslation("ar");

describe("DemoRestaurantDetailPage customization flow", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    document.body.style.overflow = "";
    vi.restoreAllMocks();
  });

  it("opens the customizer, toggles a modifier and saves the selection to the local cart draft", async () => {
    render(
      <LocaleProvider>
        <DemoRestaurantDetailPage slug="ajeena" />
      </LocaleProvider>,
    );

    const customizeButtons = screen.getAllByRole("button", { name: t.customize });
    expect(customizeButtons.length).toBeGreaterThan(0);
    fireEvent.click(customizeButtons[0]!);

    const dialog = screen.getByRole("dialog");
    const modifierButton = within(dialog).getByRole("button", { name: modifier.ar });
    expect(modifierButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(modifierButton);
    expect(modifierButton).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(within(dialog).getByRole("button", { name: t.doneDemo }));

    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(window.localStorage.getItem("dawqly-cart-draft")).not.toBeNull();
    });

    const saved = JSON.parse(window.localStorage.getItem("dawqly-cart-draft")!) as CartDraft;
    expect(saved.lines).toEqual([
      {
        restaurantSlug: restaurant.slug,
        itemId: menuItem.id,
        quantity: 1,
        selectedModifiers: [modifier.en],
      },
    ]);
  });
});
