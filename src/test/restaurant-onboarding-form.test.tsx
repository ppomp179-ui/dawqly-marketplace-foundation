import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createWorkspaceRestaurant: vi.fn(),
  fetchWorkspaceCurrencies: vi.fn(),
  onCreated: vi.fn(),
  useAuth: vi.fn(),
  useLocale: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({ useAuth: mocks.useAuth }));
vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/restaurant-workspace", () => ({
  createWorkspaceRestaurant: mocks.createWorkspaceRestaurant,
  fetchWorkspaceCurrencies: mocks.fetchWorkspaceCurrencies,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    ...props
  }: {
    children: ReactNode;
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    onClick?: () => void;
  }) => <button {...props}>{children}</button>,
}));

import { RestaurantOnboardingForm } from "@/components/restaurant/restaurant-onboarding-form";

const USER_ID = "a1000000-0000-4000-8000-000000000001";
const CONFIG = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test",
  accessToken: "signed-in-token",
  userId: USER_ID,
};

describe("RestaurantOnboardingForm", () => {
  beforeEach(() => {
    mocks.useLocale.mockReturnValue({ locale: "en" });
    mocks.useAuth.mockReturnValue({
      user: { id: USER_ID },
      authConfig: { url: CONFIG.url, publishableKey: CONFIG.publishableKey },
      accessToken: CONFIG.accessToken,
    });
    mocks.fetchWorkspaceCurrencies.mockReset().mockResolvedValue([
      { code: "ILS", minor_units: 2 },
      { code: "JOD", minor_units: 3 },
    ]);
    mocks.createWorkspaceRestaurant
      .mockReset()
      .mockResolvedValue("a2000000-0000-4000-8000-000000000001");
    mocks.onCreated.mockReset();
  });

  afterEach(() => cleanup());

  it("loads supported currencies and creates a restaurant through the adapter", async () => {
    render(<RestaurantOnboardingForm onCreated={mocks.onCreated} />);

    expect(await screen.findByRole("option", { name: "ILS" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Restaurant name in Arabic"), {
      target: { value: "مطعم غزة" },
    });
    fireEvent.change(screen.getByLabelText("Restaurant name in English"), {
      target: { value: "Gaza Kitchen" },
    });
    fireEvent.change(screen.getByLabelText("Restaurant URL slug"), {
      target: { value: "gaza-kitchen" },
    });
    fireEvent.change(screen.getByLabelText("Restaurant currency"), {
      target: { value: "ILS" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create restaurant" }));
    await waitFor(() => expect(mocks.createWorkspaceRestaurant).toHaveBeenCalledTimes(1));
    expect(mocks.createWorkspaceRestaurant).toHaveBeenCalledWith(CONFIG, {
      slug: "gaza-kitchen",
      name_ar: "مطعم غزة",
      name_en: "Gaza Kitchen",
      currency_code: "ILS",
    });
    expect(mocks.onCreated).toHaveBeenCalledTimes(1);
  });

  it("retries currency loading and keeps creation disabled until options are available", async () => {
    mocks.fetchWorkspaceCurrencies
      .mockReset()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ code: "ILS", minor_units: 2 }]);
    render(<RestaurantOnboardingForm onCreated={mocks.onCreated} />);

    expect(
      await screen.findByText("Supported currencies could not be loaded. Retry."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create restaurant" })).toBeDisabled();
    expect(mocks.createWorkspaceRestaurant).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("option", { name: "ILS" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create restaurant" })).toBeEnabled();
    expect(mocks.fetchWorkspaceCurrencies).toHaveBeenCalledTimes(2);
  });

  it("shows a safe error and preserves the form when creation is rejected", async () => {
    mocks.createWorkspaceRestaurant.mockRejectedValue(new Error("Database internal details"));
    render(<RestaurantOnboardingForm onCreated={mocks.onCreated} />);
    await screen.findByRole("option", { name: "ILS" });
    fireEvent.change(screen.getByLabelText("Restaurant name in Arabic"), {
      target: { value: "مطعم غزة" },
    });
    fireEvent.change(screen.getByLabelText("Restaurant name in English"), {
      target: { value: "Gaza Kitchen" },
    });
    fireEvent.change(screen.getByLabelText("Restaurant URL slug"), {
      target: { value: "gaza-kitchen" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create restaurant" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not create the restaurant. Check the details and account permissions, then retry.",
    );
    expect(screen.queryByText("Database internal details")).not.toBeInTheDocument();
    expect(mocks.onCreated).not.toHaveBeenCalled();
  });
});
