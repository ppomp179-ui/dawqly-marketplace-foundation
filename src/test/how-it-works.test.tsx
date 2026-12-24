import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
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
  };
});

import { HowItWorksPage } from "@/routes/how-it-works";
import { LocaleProvider } from "@/contexts/locale-context";

describe("How it works partner onboarding state", () => {
  afterEach(() => cleanup());

  it("announces that partner onboarding is unavailable without rendering a disabled button", () => {
    render(
      <LocaleProvider>
        <HowItWorksPage />
      </LocaleProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "نموذج الانضمام غير متاح في النموذج التجريبي",
    );
    expect(
      screen.queryByRole("button", { name: "نموذج الانضمام غير متاح في النموذج التجريبي" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the real exploration navigation action available", () => {
    render(
      <LocaleProvider>
        <HowItWorksPage />
      </LocaleProvider>,
    );

    expect(screen.getByRole("link", { name: "ابدأ الاستكشاف" })).toHaveAttribute(
      "href",
      "/restaurants",
    );
  });
});
