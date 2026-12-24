import { QueryClient } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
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
    cleanup();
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

    render(<RouterProvider router={router} />);

    expect(await screen.findByRole("main")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBeGreaterThan(0);
  });
});
