import type { CategoryId, Restaurant } from "@/data/restaurants";

export type RestaurantFilters = {
  query?: string | undefined;
  category?: CategoryId | undefined;
};

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function filterRestaurants(
  restaurants: Restaurant[],
  filters: RestaurantFilters,
): Restaurant[] {
  const query = normalize(filters.query ?? "");

  return restaurants.filter((restaurant) => {
    if (filters.category && restaurant.category !== filters.category) return false;
    if (!query) return true;

    const searchable = [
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
    ]
      .join(" ")
      .toLocaleLowerCase();

    return searchable.includes(query);
  });
}

export function toggleSelection(current: ReadonlySet<number>, index: number): Set<number> {
  const next = new Set(current);
  if (next.has(index)) next.delete(index);
  else next.add(index);
  return next;
}
