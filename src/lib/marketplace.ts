import type { CategoryId, Restaurant } from "@/data/restaurants";
import { locations, type LocationId } from "@/lib/i18n";

export type RestaurantFilters = {
  query?: string | undefined;
  category?: CategoryId | undefined;
  serviceArea?: LocationId | undefined;
};

/**
 * Normalize Arabic and Latin search text without changing the text shown to users.
 * Ignore optional tashkeel/tatweel and common hamza/alef variants so Arabic
 * queries are not rejected because of keyboard or spelling variation.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .trim();
}

export function filterRestaurants(
  restaurants: Restaurant[],
  filters: RestaurantFilters,
): Restaurant[] {
  const query = normalizeSearchText(filters.query ?? "");

  return restaurants.filter((restaurant) => {
    if (filters.category && restaurant.category !== filters.category) return false;
    if (filters.serviceArea && restaurant.serviceArea !== filters.serviceArea) return false;
    if (!query) return true;

    const searchable = normalizeSearchText(
      [
        restaurant.name.ar,
        restaurant.name.en,
        restaurant.cuisine.ar,
        restaurant.cuisine.en,
        restaurant.description.ar,
        restaurant.description.en,
        ...restaurant.menu.flatMap((item) => [
          item.name.ar,
          item.name.en,
          item.description.ar,
          item.description.en,
          ...item.modifiers.flatMap((modifier) => [modifier.ar, modifier.en]),
        ]),
      ].join(" "),
    );

    return searchable.includes(query);
  });
}

/**
 * When the selected governorate has no matches, tell the visitor which other
 * governorates do, so a search is not mistaken for a broken filter.
 */
export function findOtherServiceAreasWithMatches(
  restaurants: Restaurant[],
  filters: Pick<RestaurantFilters, "query" | "category">,
  currentArea: LocationId,
): { locationId: LocationId; count: number }[] {
  return locations
    .filter((location) => location.id !== currentArea)
    .map((location) => ({
      locationId: location.id,
      count: filterRestaurants(restaurants, { ...filters, serviceArea: location.id }).length,
    }))
    .filter((entry) => entry.count > 0);
}

export function toggleSelection(current: ReadonlySet<number>, index: number): Set<number> {
  const next = new Set(current);
  if (next.has(index)) next.delete(index);
  else next.add(index);
  return next;
}
