import { describe, expect, it } from "vitest";

import { categories, getRestaurant, restaurants } from "@/data/restaurants";
import { getTranslation } from "@/lib/i18n";

 describe("DAWQLY demo data", () => {
  it("provides exactly six fictional restaurants, one for each demo category", () => {
    expect(restaurants).toHaveLength(6);
    expect(new Set(restaurants.map((restaurant) => restaurant.category))).toEqual(new Set(categories.map((category) => category.id)));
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
});
