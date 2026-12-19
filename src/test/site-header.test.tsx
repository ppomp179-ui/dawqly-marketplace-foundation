import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SiteHeader } from "@/components/layout/site-header";
import { LocaleProvider } from "@/contexts/locale-context";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function renderHeader() {
  const rootRoute = createRootRoute({
    component: () => (
      <LocaleProvider>
        <SiteHeader />
      </LocaleProvider>
    ),
  });
  const routeTree = rootRoute.addChildren([
    createRoute({ getParentRoute: () => rootRoute, path: "/" }),
    createRoute({ getParentRoute: () => rootRoute, path: "/restaurants" }),
    createRoute({ getParentRoute: () => rootRoute, path: "/cart" }),
    createRoute({ getParentRoute: () => rootRoute, path: "/how-it-works" }),
  ]);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);
}

describe("SiteHeader responsive navigation", () => {
  it("shows one navigation control on tablet widths between md and lg", async () => {
    renderHeader();

    const menuButton = await screen.findByRole("button", { name: "فتح القائمة" });
    const mobileControls = menuButton.parentElement;
    const desktopNav = screen.getByRole("navigation", { name: "التنقل الرئيسي" });
    const mobilePanel = document.getElementById("mobile-navigation");

    // Below lg, desktop nav and desktop controls are hidden, so the mobile
    // menu toggle and its panel must remain visible from small through lg.
    expect(desktopNav.className).toContain("hidden");
    expect(desktopNav.className).toContain("lg:flex");
    expect(mobileControls?.className).toContain("lg:hidden");
    expect(mobileControls?.className).not.toContain("md:hidden");
    expect(mobilePanel?.className).toContain("lg:hidden");
    expect(mobilePanel?.className).not.toContain("md:hidden");
  });
});
