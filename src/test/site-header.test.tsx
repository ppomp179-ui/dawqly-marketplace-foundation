import type { MouseEventHandler, ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/contexts/auth-context";
import { LocaleProvider } from "@/contexts/locale-context";
import { SiteHeader } from "@/components/layout/site-header";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    className,
    onClick,
    "aria-label": ariaLabel,
  }: {
    to: string;
    children: ReactNode;
    className?: string;
    onClick?: MouseEventHandler<HTMLAnchorElement>;
    "aria-label"?: string;
  }) => (
    <a href={to} className={className} onClick={onClick} aria-label={ariaLabel}>
      {children}
    </a>
  ),
}));

function renderHeader() {
  return render(
    <LocaleProvider>
      <AuthProvider>
        <SiteHeader />
      </AuthProvider>
    </LocaleProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  window.localStorage.clear();
  document.documentElement.lang = "";
  document.documentElement.dir = "";
  vi.restoreAllMocks();
});

describe("SiteHeader mobile navigation and preferences", () => {
  it("opens the mobile menu, moves focus into it, and restores focus on Escape", async () => {
    renderHeader();

    const menuButton = screen.getByRole("button", { name: "فتح القائمة" });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(menuButton);

    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("navigation", { name: "التنقل على الهاتف" })).toBeInTheDocument();

    const firstMobileLink = document.querySelector("#mobile-navigation a");
    expect(firstMobileLink).not.toBeNull();
    await waitFor(() => expect(firstMobileLink).toHaveFocus());

    fireEvent.keyDown(document, { key: "Escape" });

    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(menuButton).toHaveFocus();
  });

  it("switches the document language and direction and persists the preference", async () => {
    renderHeader();

    const languageButtons = screen.getAllByRole("button", { name: "Switch to English" });
    fireEvent.click(languageButtons.at(-1)!);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("en");
      expect(document.documentElement.dir).toBe("ltr");
      expect(window.localStorage.getItem("dawqly-locale")).toBe("en");
    });
  });

  it("keeps tablet controls on the mobile layout until the large breakpoint", () => {
    renderHeader();

    const desktopNavigation = screen.getByRole("navigation", { name: "التنقل الرئيسي" });
    expect(desktopNavigation.className).toContain("lg:flex");

    const locationSelect = screen.getAllByRole("combobox", { name: "الموقع" })[0]!;
    const desktopControls = locationSelect.closest("label")?.parentElement;
    expect(desktopControls?.className).toContain("lg:flex");
    expect(desktopControls?.className).not.toContain("md:flex");

    const menuButton = screen.getByRole("button", { name: "فتح القائمة" });
    expect(menuButton.parentElement?.className).toContain("lg:hidden");
    expect(menuButton.parentElement?.className).not.toContain("md:hidden");

    const mobilePanel = document.getElementById("mobile-navigation");
    expect(mobilePanel?.className).toContain("lg:hidden");
    expect(mobilePanel?.className).not.toContain("md:hidden");
  });

  it("labels the cart as a live order cart when the public catalogue is enabled", () => {
    vi.stubEnv("VITE_DAWQLY_CATALOG_MODE", "live");

    renderHeader();

    expect(screen.getAllByRole("link", { name: "سلة الطلب" })).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "السلة التجريبية" })).not.toBeInTheDocument();
  });

  it("persists valid location changes and ignores unknown location ids", async () => {
    renderHeader();

    const locationSelects = screen.getAllByRole("combobox", { name: "الموقع" });
    fireEvent.change(locationSelects[0]!, { target: { value: "north-gaza" } });

    await waitFor(() => {
      expect(window.localStorage.getItem("dawqly-location")).toBe("north-gaza");
    });

    fireEvent.change(locationSelects[0]!, { target: { value: "not-a-location" } });

    expect(window.localStorage.getItem("dawqly-location")).toBe("north-gaza");
  });
});
