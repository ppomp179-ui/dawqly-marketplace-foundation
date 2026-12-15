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
    ["/how-it-works", "/how-it-works"],
  ])("matches %s to a real page", (path, expectedRoute) => {
    expect(leafRoute(path)).toBe(expectedRoute);
    expect(leafRoute(path)).not.toBe(rootRouteId);
  });
});
