import { describe, expect, it } from "vitest";

import { restaurants } from "@/data/restaurants";
import { locations } from "@/lib/i18n";
import { filterRestaurants, findOtherServiceAreasWithMatches } from "@/lib/marketplace";

describe("restaurant service-area filtering", () => {
  it("returns only demo restaurants assigned to each selected Gaza area", () => {
    expect(
      filterRestaurants(restaurants, { serviceArea: "gaza" }).map((item) => item.slug),
    ).toEqual(["sofrat-al-balad", "sugar-and-sesame"]);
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

describe("Gaza governorate service-area registry", () => {
  it("contains all five official Gaza Strip governorates in north-to-south order", () => {
    expect(locations.map((location) => location.id)).toEqual([
      "north-gaza",
      "gaza",
      "deir-al-balah",
      "khan-yunis",
      "rafah",
    ]);
    expect(locations.map((location) => location.label.ar)).toEqual([
      "شمال غزة",
      "غزة",
      "دير البلح",
      "خان يونس",
      "رفح",
    ]);
  });

  it("keeps new governorates selectable without inventing demo restaurants", () => {
    expect(filterRestaurants(restaurants, { serviceArea: "khan-yunis" })).toEqual([]);
    expect(filterRestaurants(restaurants, { serviceArea: "rafah" })).toEqual([]);
  });
});

describe("other service areas with matches", () => {
  it("points a search that matches nothing locally to governorates that have matches", () => {
    expect(findOtherServiceAreasWithMatches(restaurants, { query: "برجر" }, "gaza")).toEqual([
      { locationId: "deir-al-balah", count: 1 },
    ]);
  });

  it("lists every other governorate with demo restaurants when a filter is empty", () => {
    expect(findOtherServiceAreasWithMatches(restaurants, {}, "rafah")).toEqual([
      { locationId: "north-gaza", count: 2 },
      { locationId: "gaza", count: 2 },
      { locationId: "deir-al-balah", count: 2 },
    ]);
  });

  it("omits governorates with zero matches for the same filter", () => {
    expect(
      findOtherServiceAreasWithMatches(restaurants, { category: "burgers" }, "deir-al-balah"),
    ).toEqual([]);
  });
});
