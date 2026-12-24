import { getPublicCatalogImageUrl } from "@/lib/catalog-image-storage";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

import { useLocale } from "@/contexts/locale-context";
import { normalizeSearchText } from "@/lib/marketplace";
import {
  fetchPublishedRestaurants,
  isPublicCatalogConfigured,
  type PublicRestaurantRecord,
} from "@/lib/supabase-public";

const PAGE_SIZE = 50;

export function PublicRestaurantDirectory({ initialQuery = "" }: { initialQuery?: string }) {
  const { t, locale, locationId } = useLocale();
  const [query, setQuery] = useState(initialQuery);
  const [restaurants, setRestaurants] = useState<PublicRestaurantRecord[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<"configuration" | "request" | null>(null);
  const [retry, setRetry] = useState(0);
  const pageRequestRef = useRef<AbortController | null>(null);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    pageRequestRef.current?.abort();
    pageRequestRef.current = null;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    const controller = new AbortController();
    let active = true;
    setRestaurants([]);
    setPage(0);
    setHasMore(false);
    setError(null);
    setLoading(true);

    if (!isPublicCatalogConfigured()) {
      setError("configuration");
      setLoading(false);
      return () => controller.abort();
    }

    fetchPublishedRestaurants({
      page: 0,
      pageSize: PAGE_SIZE,
      serviceArea: locationId,
      signal: controller.signal,
    })
      .then((rows) => {
        if (!active) return;
        setRestaurants(rows);
        setHasMore(rows.length === PAGE_SIZE);
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setError("request");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
      pageRequestRef.current?.abort();
      pageRequestRef.current = null;
      loadingMoreRef.current = false;
    };
  }, [locationId, retry]);

  const filteredRestaurants = useMemo(() => {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return restaurants;
    return restaurants.filter((restaurant) =>
      normalizeSearchText(
        [
          restaurant.name_ar,
          restaurant.name_en,
          restaurant.description_ar,
          restaurant.description_en,
        ].join(" "),
      ).includes(normalizedQuery),
    );
  }, [query, restaurants]);

  async function loadMore() {
    if (loadingMoreRef.current || loadingMore || !hasMore) return;
    loadingMoreRef.current = true;
    const controller = new AbortController();
    pageRequestRef.current = controller;
    setLoadingMore(true);
    setError(null);
    try {
      const nextPage = page + 1;
      const rows = await fetchPublishedRestaurants({
        page: nextPage,
        pageSize: PAGE_SIZE,
        serviceArea: locationId,
        signal: controller.signal,
      });
      if (controller.signal.aborted || pageRequestRef.current !== controller) return;
      setRestaurants((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...rows.filter((item) => !seen.has(item.id))];
      });
      setPage(nextPage);
      setHasMore(rows.length === PAGE_SIZE);
    } catch {
      if (!controller.signal.aborted && pageRequestRef.current === controller) {
        setError("request");
      }
    } finally {
      if (pageRequestRef.current === controller) {
        pageRequestRef.current = null;
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }

  return (
    <main className="container-shell min-h-[60vh] py-10 md:py-16">
      <section className="max-w-3xl">
        <p className="eyebrow">{t.liveCatalogRibbon}</p>
        <h1 className="mt-4 text-3xl font-bold leading-tight text-primary md:text-5xl">
          {t.liveCatalogTitle}
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted-foreground md:text-base">
          {t.liveCatalogDescription}
        </p>
        <label className="mt-7 block">
          <span className="sr-only">{t.liveCatalogSearch}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.liveCatalogSearch}
            className="h-12 w-full rounded-xl border border-input bg-card px-4 text-sm text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            dir={locale === "ar" ? "rtl" : "ltr"}
          />
        </label>
      </section>

      {loading ? (
        <p role="status" className="mt-10 rounded-2xl border border-border bg-card p-6 text-sm">
          {t.liveCatalogLoading}
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-8 rounded-2xl border border-destructive/40 bg-destructive/5 p-6"
        >
          <p className="text-sm leading-7 text-foreground">
            {error === "configuration" ? t.liveCatalogConfigurationError : t.liveCatalogError}
          </p>
          {error === "request" ? (
            <button
              type="button"
              onClick={() => setRetry((value) => value + 1)}
              disabled={loading || loadingMore}
              className="mt-4 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {t.liveCatalogRetry}
            </button>
          ) : null}
        </div>
      ) : null}

      {!loading && !error && restaurants.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-input bg-card p-8 text-center">
          <h2 className="text-xl font-bold text-primary">{t.liveCatalogEmpty}</h2>
        </div>
      ) : null}

      {!loading && restaurants.length > 0 && filteredRestaurants.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-input bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">{t.liveCatalogNoSearchResults}</p>
        </div>
      ) : null}

      {!loading && filteredRestaurants.length > 0 ? (
        <section className="mt-9" aria-label={t.liveCatalogTitle}>
          <p className="mb-5 text-sm text-muted-foreground">
            <span className="font-bold text-foreground" dir="ltr">
              {filteredRestaurants.length}
            </span>
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredRestaurants.map((restaurant) => {
              const coverImageUrl = getPublicCatalogImageUrl(
                restaurant.cover_image_path,
                restaurant.id,
                "restaurant-cover",
              );
              return (
                <Link
                  key={restaurant.id}
                  to="/restaurants/$slug"
                  params={{ slug: restaurant.slug }}
                  className="rounded-2xl border border-border bg-card p-6 transition hover:border-primary/40 hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                  {coverImageUrl ? (
                    <img
                      src={coverImageUrl}
                      alt={locale === "ar" ? restaurant.name_ar : restaurant.name_en}
                      loading="lazy"
                      decoding="async"
                      className="mb-4 aspect-[16/10] w-full rounded-xl object-cover"
                    />
                  ) : null}
                  <h2 className="text-xl font-bold text-primary">
                    {locale === "ar" ? restaurant.name_ar : restaurant.name_en}
                  </h2>
                  {(locale === "ar" ? restaurant.description_ar : restaurant.description_en) ? (
                    <p className="mt-3 line-clamp-3 text-sm leading-7 text-muted-foreground">
                      {locale === "ar" ? restaurant.description_ar : restaurant.description_en}
                    </p>
                  ) : null}
                  <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
                    <span>{t.liveCatalogCurrency}: </span>
                    <b dir="ltr">{restaurant.currency_code}</b>
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      {!loading && hasMore ? (
        <div className="mt-8 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={loadMore}
            className="rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground disabled:opacity-60"
          >
            {loadingMore ? t.liveCatalogLoading : t.liveCatalogLoadMore}
          </button>
        </div>
      ) : null}
    </main>
  );
}
