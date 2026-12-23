import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

function leafRoute(path: string) {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
  return router.matchRoutes(path).at(-1)?.routeId;
}

describe("DAWQLY routing", () => {
  it.each([
    ["/", "/"],
    ["/restaurants", "/restaurants/"],
    ["/restaurants/ajeena", "/restaurants/$slug"],
    ["/cart", "/cart"],
    ["/orders", "/orders"],
    ["/restaurant-dashboard", "/restaurant-dashboard"],
    ["/platform-admin", "/platform-admin"],
    ["/how-it-works", "/how-it-works"],
  ])("matches %s to a real page", (path, expectedRoute) => {
    expect(leafRoute(path)).toBe(expectedRoute);
    expect(leafRoute(path)).not.toBe(rootRouteId);
  });

  it("keeps unknown URLs on the root 404 boundary instead of returning an empty match", () => {
    expect(leafRoute("/this-page-does-not-exist")).toBe(rootRouteId);
  });

  it("ignores an invalid category filter instead of breaking the restaurant list", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const match = router
      .matchRoutes("/restaurants", { category: "not-a-category", q: "pizza" })
      .at(-1);
    expect(match?.routeId).toBe("/restaurants/");
    expect(match?.search).toEqual({ q: "pizza" });
  });
});
