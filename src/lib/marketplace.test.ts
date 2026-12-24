import { describe, expect, it } from "vitest";

import { restaurants } from "@/data/restaurants";
import { filterRestaurants } from "@/lib/marketplace";

describe("restaurant service-area filtering", () => {
  it("returns only demo restaurants assigned to each selected Gaza area", () => {
    expect(filterRestaurants(restaurants, { serviceArea: "gaza" }).map((item) => item.slug)).toEqual([
      "sofrat-al-balad",
      "sugar-and-sesame",
    ]);
    expect(
      filterRestaurants(restaurants, { serviceArea: "north-gaza" }).map((item) => item.slug),
    ).toEqual(["ajeena", "raseef-seven"]);
    expect(
      filterRestaurants(restaurants, { serviceArea: "deir-al-balah" }).map((item) => item.slug),
    ).toEqual(["dukan-burger", "khudar-and-dar"]);
  });

  it("combines service area, category and normalized search", () => {
    expect(
      filterRestaurants(restaurants, {
        serviceArea: "deir-al-balah",
        category: "burgers",
        query: "Dukan",
      }).map((item) => item.slug),
    ).toEqual(["dukan-burger"]);
  });
});
