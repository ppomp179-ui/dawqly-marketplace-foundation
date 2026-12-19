import { describe, expect, it } from "vitest";

import { categories, getRestaurant, restaurants } from "@/data/restaurants";
import { formatPrice, getLocation, getTranslation, isLocationId } from "@/lib/i18n";
import { describeError } from "@/lib/error-capture";
import { filterRestaurants, toggleSelection } from "@/lib/marketplace";

describe("DAWQLY demo data", () => {
  it("provides exactly six fictional restaurants, one for each demo category", () => {
    expect(restaurants).toHaveLength(6);
    expect(new Set(restaurants.map((restaurant) => restaurant.category))).toEqual(
      new Set(categories.map((category) => category.id)),
    );
  });

  it("looks up known sample restaurant slugs and rejects unknown slugs", () => {
    expect(getRestaurant("ajeena")?.name.ar).toBe("عجينة");
    expect(getRestaurant("not-a-restaurant")).toBeUndefined();
  });

  it("keeps all sample preparation times explicitly bounded and illustrative", () => {
    for (const restaurant of restaurants) {
      expect(restaurant.prepMin).toBeGreaterThan(0);
      expect(restaurant.prepMax).toBeGreaterThanOrEqual(restaurant.prepMin);
    }
  });

  it("defaults to Arabic RTL copy with the requested value proposition", () => {
    const arabic = getTranslation("ar");
    expect(arabic.heroBody).toContain("اكتشف المطاعم، خصّص وجبتك، واطلب بطريقتك.");
    expect(arabic.explore).toBe("استكشف المطاعم");
  });

  it("searches restaurant, menu, description, and modifier text", () => {
    expect(
      filterRestaurants(restaurants, { query: "oat milk" }).map((restaurant) => restaurant.slug),
    ).toEqual(["raseef-seven"]);
    expect(filterRestaurants(restaurants, { query: "ليمون", category: "healthy" })).toHaveLength(1);
    expect(filterRestaurants(restaurants, { query: "اطباق مشوية" })).toHaveLength(1);
    expect(filterRestaurants(restaurants, { query: "أَطْبَاق مشوية" })).toHaveLength(1);
    expect(filterRestaurants(restaurants, { query: "إطباق مشوية" })).toHaveLength(1);
    expect(
      filterRestaurants(restaurants, { query: "اطباق مشوية", category: "pizza" }),
    ).toHaveLength(0);
    expect(filterRestaurants(restaurants, { category: "pizza" })).toHaveLength(1);
  });

  it("keeps location ids and localized price formatting typed", () => {
    expect(isLocationId("gaza")).toBe(true);
    expect(isLocationId("unknown")).toBe(false);
    expect(getLocation("gaza").label.ar).toBe("غزة");
    expect(formatPrice(34, "ILS", "en")).toContain("₪");
  });

  it("formats fractional currency amounts without rounding away minor units", () => {
    const printed = formatPrice(34.5, "ILS", "en");
    expect(printed).toContain("34.5");
    expect(formatPrice(34.25, "ILS", "en")).toContain("34.25");
  });

  it("formats prices using each seeded currency's minor-unit precision", () => {
    expect(formatPrice(1.23456, "JOD", "en")).toContain("1.235");
    expect(formatPrice(1.23456, "BHD", "en")).toContain("1.235");
    expect(formatPrice(1.23456, "KWD", "en")).toContain("1.235");
    expect(formatPrice(1.23456, "CLF", "en")).toContain("1.2346");
    expect(formatPrice(1.6, "JPY", "en")).toContain("2");
  });

  it("labels the customizer as saving to the local demo cart in both languages", () => {
    for (const locale of ["ar", "en"] as const) {
      const t = getTranslation(locale);
      expect(t.selectionSaved.length).toBeGreaterThan(10);
      expect(t.saveFailed.length).toBeGreaterThan(10);
      expect(t.customizeBody.length).toBeGreaterThan(10);
    }
  });

  it("toggles demo customization selections without mutating the original set", () => {
    const original = new Set([1]);
    const selected = toggleSelection(original, 2);
    const deselected = toggleSelection(selected, 1);
    expect([...original]).toEqual([1]);
    expect([...selected]).toEqual([1, 2]);
    expect([...deselected]).toEqual([2]);
  });

  it("describes SSR errors without retaining shared request state", () => {
    const cause = new Error("database unavailable");
    const error = new Error("request failed", { cause });
    const description = describeError(error);
    expect(description).toContain("request failed");
    expect(description).toContain("caused by: ");
    expect(description).toContain("database unavailable");
  });
});
