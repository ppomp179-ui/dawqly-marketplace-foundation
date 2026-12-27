import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { MapPin, SearchX } from "lucide-react";
import { useMemo } from "react";
import { z } from "zod";

import { RestaurantCard } from "@/components/marketplace/restaurant-card";
import { SearchForm } from "@/components/marketplace/search-form";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import { categories, categoryIds, restaurants } from "@/data/restaurants";
import { getLocation } from "@/lib/i18n";
import { filterRestaurants, findOtherServiceAreasWithMatches } from "@/lib/marketplace";
import { createPageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { isLiveCatalogEnabled } from "@/lib/catalog-mode";
import { PublicRestaurantDirectory } from "@/components/marketplace/public-restaurant-directory";

// Unknown or malformed URL filters fall back to "no filter" instead of failing the route.
const restaurantSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  category: z.enum(categoryIds).optional().catch(undefined),
});

export const Route = createFileRoute("/restaurants/")({
  validateSearch: restaurantSearchSchema,
  head: () =>
    createPageHead({
      title: { ar: "استكشف المطاعم | DAWQLY ذوقلي", en: "Explore restaurants | DAWQLY" },
      description: {
        ar: "تصفّح دليل مطاعم افتراضي وجرّب البحث والتصفية في النموذج البصري لذوقلي. لا توجد طلبات أو بيانات توفر حقيقية.",
        en: "Browse fictional restaurants and try search and filters in the DAWQLY visual prototype. No real orders or live availability are enabled.",
      },
    }),
  component: RestaurantsPage,
});

function RestaurantsPage() {
  const { t, localize, locationId, setLocationId } = useLocale();
  const navigate = useNavigate({ from: "/restaurants/" });
  const { q = "", category = "" } = Route.useSearch();

  const filteredRestaurants = useMemo(() => {
    return filterRestaurants(restaurants, {
      query: q || undefined,
      category: category || undefined,
      serviceArea: locationId,
    });
  }, [locationId, q, category]);

  const otherAreas = useMemo(() => {
    if (filteredRestaurants.length > 0) return [];
    return findOtherServiceAreasWithMatches(
      restaurants,
      { query: q || undefined, category: category || undefined },
      locationId,
    );
  }, [filteredRestaurants.length, locationId, q, category]);

  if (isLiveCatalogEnabled()) return <PublicRestaurantDirectory initialQuery={q} />;

  function setCategory(nextCategory: typeof category | "") {
    navigate({
      search: (previous) => ({ ...previous, category: nextCategory || undefined }),
      replace: true,
    });
  }

  return (
    <main>
      <section className="border-b border-border bg-secondary/55">
        <div className="container-shell py-12 md:py-20">
          <div className="flex flex-wrap items-center gap-3">
            <p className="eyebrow">{t.listingEyebrow}</p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground">
              <MapPin className="size-3.5 text-accent" aria-hidden="true" />
              {localize(getLocation(locationId).label)}
            </span>
          </div>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight text-primary md:text-6xl">
            {t.listingTitle}
          </h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground md:text-base md:leading-8">
            {t.listingBody}
          </p>
          <div className="mt-8">
            <SearchForm
              key={q}
              initialQuery={q}
              compact
              onSearch={(nextQuery) =>
                navigate({ search: (previous) => ({ ...previous, q: nextQuery || undefined }) })
              }
            />
          </div>
        </div>
      </section>

      <section className="container-shell py-10 md:py-16">
        <div className="flex gap-2 overflow-x-auto pb-3" aria-label={t.categoriesTitle}>
          <button
            type="button"
            onClick={() => setCategory("")}
            aria-pressed={!category}
            className={cn(
              "shrink-0 rounded-full border px-4 py-2.5 text-sm font-semibold transition-colors",
              !category
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:border-primary/40",
            )}
          >
            {t.all}
          </button>
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              aria-pressed={category === item.id}
              className={cn(
                "shrink-0 rounded-full border px-4 py-2.5 text-sm font-semibold transition-colors",
                category === item.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:border-primary/40",
              )}
            >
              {localize(item.name)}
            </button>
          ))}
        </div>

        <div className="mb-6 mt-5 flex items-center justify-between border-b border-border pb-4">
          <p className="text-sm text-muted-foreground">
            <span className="font-bold text-foreground" dir="ltr">
              {filteredRestaurants.length}
            </span>{" "}
            {t.results}
          </p>
          <p className="text-xs text-muted-foreground">{t.footerDemo}</p>
        </div>

        {filteredRestaurants.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {filteredRestaurants.map((restaurant, index) => (
              <RestaurantCard key={restaurant.slug} restaurant={restaurant} priority={index < 2} />
            ))}
          </div>
        ) : (
          <div className="flex min-h-80 flex-col items-center justify-center rounded-3xl border border-dashed border-input bg-card px-6 py-12 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
              <SearchX className="size-6" aria-hidden="true" />
            </span>
            <h2 className="mt-5 text-2xl font-bold">{t.noResultsTitle}</h2>
            <p className="mt-2 max-w-md text-sm leading-7 text-muted-foreground">
              {t.noResultsBody}
            </p>
            {otherAreas.length > 0 && (
              <div className="mt-6 w-full max-w-md rounded-2xl border border-border bg-secondary/40 p-4">
                <p className="text-sm leading-7 text-muted-foreground">{t.otherAreasHint}</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {otherAreas.map((entry) => (
                    <Button
                      key={entry.locationId}
                      variant="outline"
                      size="sm"
                      onClick={() => setLocationId(entry.locationId)}
                    >
                      {localize(getLocation(entry.locationId).label)} ({entry.count})
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <Button variant="outline" className="mt-6" onClick={() => navigate({ search: {} })}>
              {t.clearFilters}
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}
