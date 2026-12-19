import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LocaleProvider, useLocale } from "@/contexts/locale-context";

function Probe() {
  const { locale, dir, locationId, toggleLocale, setLocationId } = useLocale();
  return (
    <div>
      <span data-testid="state">{`${locale}:${dir}:${locationId}`}</span>
      <button type="button" onClick={toggleLocale}>
        toggle
      </button>
      <button type="button" onClick={() => setLocationId("north-gaza")}>
        location
      </button>
    </div>
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("LocaleProvider", () => {
  it("defaults to Arabic RTL in Gaza and updates direction on toggle", () => {
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("state")).toHaveTextContent("ar:rtl:gaza");
    fireEvent.click(screen.getByText("toggle"));
    expect(screen.getByTestId("state")).toHaveTextContent("en:ltr:gaza");
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("restores a saved locale and location from storage", () => {
    window.localStorage.setItem("dawqly-locale", "en");
    window.localStorage.setItem("dawqly-location", "north-gaza");
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("state")).toHaveTextContent("en:ltr:north-gaza");
  });

  it("keeps working when browser storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("state")).toHaveTextContent("ar:rtl:gaza");
    fireEvent.click(screen.getByText("toggle"));
    expect(screen.getByTestId("state")).toHaveTextContent("en:ltr:gaza");
    fireEvent.click(screen.getByText("location"));
    expect(screen.getByTestId("state")).toHaveTextContent("en:ltr:north-gaza");
  });
});
