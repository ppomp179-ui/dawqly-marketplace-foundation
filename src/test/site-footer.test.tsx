import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    hash,
    children,
    className,
  }: {
    to: string;
    hash?: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={hash ? `${to}#${hash}` : to} className={className}>
      {children}
    </a>
  ),
}));

import { SiteFooter } from "@/components/layout/site-footer";
import { LocaleProvider } from "@/contexts/locale-context";

describe("SiteFooter navigation targets", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("links to existing public pages and real sections on how-it-works", () => {
    render(
      <LocaleProvider>
        <SiteFooter />
      </LocaleProvider>,
    );

    expect(screen.getByRole("link", { name: "المطاعم" })).toHaveAttribute("href", "/restaurants");
    expect(screen.getByRole("link", { name: "كيف يعمل ذوقلي؟" })).toHaveAttribute(
      "href",
      "/how-it-works",
    );
    expect(screen.getByRole("link", { name: "ما الذي سيأتي لاحقاً؟" })).toHaveAttribute(
      "href",
      "/how-it-works#future",
    );
    expect(screen.getByRole("link", { name: "للمطاعم" })).toHaveAttribute(
      "href",
      "/how-it-works#partner",
    );
  });

  it("discloses that official contact details are not configured instead of rendering a dead contact link", () => {
    render(
      <LocaleProvider>
        <SiteFooter />
      </LocaleProvider>,
    );

    expect(screen.getByText("تُضاف بيانات التواصل الرسمية بعد اعتمادها.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /تواصل|contact/i })).not.toBeInTheDocument();
  });
});
