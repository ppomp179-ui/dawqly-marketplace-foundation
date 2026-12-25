import { describe, expect, it } from "vitest";

import { getRootStylesheetLink } from "./root-head-links";

describe("getRootStylesheetLink", () => {
  it.each(["", " ", "\n\t"])("omits a stylesheet link when href is blank: %j", (href) => {
    expect(getRootStylesheetLink(href)).toBeNull();
  });

  it("omits a stylesheet link when href is missing", () => {
    expect(getRootStylesheetLink(undefined)).toBeNull();
    expect(getRootStylesheetLink(null)).toBeNull();
  });

  it("preserves a valid stylesheet URL", () => {
    expect(getRootStylesheetLink("/assets/app.css")).toEqual({
      rel: "stylesheet",
      href: "/assets/app.css",
    });
  });

  it("trims surrounding whitespace from a valid stylesheet URL", () => {
    expect(getRootStylesheetLink("  /assets/app.css  ")).toEqual({
      rel: "stylesheet",
      href: "/assets/app.css",
    });
  });
});
