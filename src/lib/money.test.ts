import { describe, expect, it } from "vitest";

import { formatCurrencyAmount } from "@/lib/money";

describe("formatCurrencyAmount", () => {
  it("keeps two-decimal currencies exact and groups large amounts", () => {
    expect(formatCurrencyAmount("1234.5000", "ILS", 2, "en")).toContain("1,234.50");
  });

  it("formats zero-decimal currencies without a fractional part", () => {
    const formatted = formatCurrencyAmount("1234.0000", "JPY", 0, "en");
    expect(formatted).toContain("1,234");
    expect(formatted).not.toMatch(/[.,]\\d/);
  });

  it("preserves three- and four-decimal currencies", () => {
    expect(formatCurrencyAmount("12.3450", "JOD", 3, "en")).toContain("12.345");
    expect(formatCurrencyAmount("12.3456", "CLF", 4, "en")).toContain("12.3456");
  });

  it("does not round or truncate significant digits beyond the currency scale", () => {
    expect(formatCurrencyAmount("5.1234", "ILS", 2, "en")).toBe("5.1234 ILS");
  });

  it("rejects malformed amounts, currency codes and minor-unit values", () => {
    expect(() => formatCurrencyAmount("1e3", "ILS", 2, "en")).toThrow(TypeError);
    expect(() => formatCurrencyAmount("-1.00", "ILS", 2, "en")).toThrow(TypeError);
    expect(() => formatCurrencyAmount("1.00", "US", 2, "en")).toThrow(TypeError);
    expect(() => formatCurrencyAmount("1.00", "ILS", 5, "en")).toThrow(RangeError);
  });
});
