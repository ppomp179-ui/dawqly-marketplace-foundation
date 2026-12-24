import { QueryClient } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
  rootRouteId,
} from "@tanstack/react-router";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { routeTree } from "@/routeTree.gen";

const pagePaths = [
  "/",
  "/restaurants",
  "/restaurants/ajeena",
  "/cart",
  "/orders",
  "/restaurant-dashboard",
  "/platform-admin",
  "/how-it-works",
] as const;

describe("DAWQLY route render smoke tests", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllEnvs();
  });

  it.each(pagePaths)("renders %s through the real root route and layout", async (path) => {
    vi.stubEnv("VITE_DAWQLY_CATALOG_MODE", "demo");
    vi.stubEnv("VITE_DAWQLY_ORDER_HISTORY_MODE", "off");

    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: [path] }),
      context: {
        queryClient: new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        }),
      },
    });

    await router.load();
    const markup = renderToStaticMarkup(<RouterProvider router={router} />);

    expect(markup).toContain("<main");
    expect(markup).toMatch(/<h1\b/);
    expect(markup).toContain("DAWQLY");

    const renderedDocument = new DOMParser().parseFromString(markup, "text/html");
    const links = [...renderedDocument.querySelectorAll("a")];
    expect(links.length).toBeGreaterThan(0);

    for (const link of links) {
      const href = link.getAttribute("href");
      expect(
        href?.trim(),
        `Link must have a usable href: ${link.textContent?.trim()}`,
      ).toBeTruthy();

      if (href?.startsWith("/")) {
        const pathname = new URL(href, "https://dawqly.test").pathname;
        const matchedRoute = router.matchRoutes(pathname).at(-1)?.routeId;
        expect(
          matchedRoute,
          `Internal link ${href} from ${path} must resolve to a declared route`,
        ).not.toBe(rootRouteId);
      }
    }

    const buttons = [...renderedDocument.querySelectorAll("button")];
    for (const button of buttons) {
      const accessibleName =
        button.getAttribute("aria-label")?.trim() || button.textContent?.trim();
      expect(accessibleName, "Every rendered button must have an accessible name").toBeTruthy();
    }

    const disabledButtons = buttons
      .filter((button) => button.disabled)
      .map(
        (button) => button.getAttribute("aria-label") || button.textContent?.trim() || "<unnamed>",
      );
    expect(
      disabledButtons,
      `Initial route render must not expose inactive buttons on ${path}`,
    ).toEqual([]);
  });
});
