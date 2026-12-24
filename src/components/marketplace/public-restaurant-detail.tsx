import { getPublicCatalogImageUrl } from "@/lib/catalog-image-storage";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import { formatCurrencyAmount } from "@/lib/money";
import { addLiveCartItem, readLiveCart, LIVE_CART_STORAGE_KEY } from "@/lib/live-cart";
import { isLiveCheckoutEnabled } from "@/lib/checkout-rpc";
import {
  fetchPublishedRestaurantBySlug,
  fetchPublishedRestaurantCatalog,
  isPublicCatalogConfigured,
  type PublicRestaurantCatalog,
  type PublicRestaurantRecord,
} from "@/lib/supabase-public";

type LoadedRestaurant = {
  restaurant: PublicRestaurantRecord;
  catalog: PublicRestaurantCatalog;
};

const MENU_PAGE_SIZE = 200;
const LIVE_CHECKOUT_ENABLED =
  import.meta.env["VITE_DAWQLY_AUTH_MODE"]?.trim().toLowerCase() === "live" &&
  isLiveCheckoutEnabled({
    VITE_DAWQLY_LIVE_CHECKOUT: import.meta.env["VITE_DAWQLY_LIVE_CHECKOUT"],
    VITE_SUPABASE_URL: import.meta.env["VITE_SUPABASE_URL"],
    VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    VITE_SUPABASE_ANON_KEY: import.meta.env["VITE_SUPABASE_ANON_KEY"],
  });

export function PublicRestaurantDetail({ slug }: { slug: string }) {
  const { t, locale, locationId } = useLocale();
  const [data, setData] = useState<LoadedRestaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"configuration" | "request" | null>(null);
  const [retry, setRetry] = useState(0);
  const [menuPage, setMenuPage] = useState(0);
  const [hasMoreMenuItems, setHasMoreMenuItems] = useState(false);
  const [loadingMoreMenuItems, setLoadingMoreMenuItems] = useState(false);
  const [menuLoadError, setMenuLoadError] = useState(false);
  const [selectedOptionIds, setSelectedOptionIds] = useState<Record<string, string[]>>({});
  const [selectedRemovedIngredientIds, setSelectedRemovedIngredientIds] = useState<
    Record<string, string[]>
  >({});
  const [cartFeedback, setCartFeedback] = useState<string | null>(null);
  const menuRequestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    menuRequestRef.current?.abort();
    menuRequestRef.current = null;
    setData(null);
    setSelectedOptionIds({});
    setSelectedRemovedIngredientIds({});
    setMenuPage(0);
    setHasMoreMenuItems(false);
    setLoadingMoreMenuItems(false);
    setMenuLoadError(false);
    setError(null);
    setLoading(true);

    if (!isPublicCatalogConfigured()) {
      setError("configuration");
      setLoading(false);
      return () => controller.abort();
    }

    fetchPublishedRestaurantBySlug(slug, {
      signal: controller.signal,
      serviceArea: locationId,
    })
      .then(async (restaurant) => {
        if (!restaurant) return null;
        const catalog = await fetchPublishedRestaurantCatalog(
          restaurant.id,
          restaurant.currency_code,
          {
            page: 0,
            pageSize: MENU_PAGE_SIZE,
            serviceArea: locationId,
            signal: controller.signal,
          },
        );
        return { restaurant, catalog };
      })
      .then((result) => {
        if (!active) return;
        setData(result);
        setMenuPage(0);
        setHasMoreMenuItems(result?.catalog.menuItems.length === MENU_PAGE_SIZE);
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
      menuRequestRef.current?.abort();
      menuRequestRef.current = null;
    };
  }, [locationId, slug, retry]);

  const isArabic = locale === "ar";
  const restaurantName = data ? (isArabic ? data.restaurant.name_ar : data.restaurant.name_en) : "";
  const restaurantDescription = data
    ? isArabic
      ? data.restaurant.description_ar
      : data.restaurant.description_en
    : "";
  const coverImageUrl = data
    ? getPublicCatalogImageUrl(
        data.restaurant.cover_image_path,
        data.restaurant.id,
        "restaurant-cover",
      )
    : null;

  function toggleOption(menuItemId: string, optionId: string, checked: boolean) {
    setSelectedOptionIds((current) => {
      const selected = current[menuItemId] ?? [];
      const next = checked
        ? [...new Set([...selected, optionId])]
        : selected.filter((id) => id !== optionId);
      return { ...current, [menuItemId]: next };
    });
    setCartFeedback(null);
  }

  function toggleRemovedIngredient(menuItemId: string, ingredientId: string, checked: boolean) {
    setSelectedRemovedIngredientIds((current) => {
      const selected = current[menuItemId] ?? [];
      const next = checked
        ? [...new Set([...selected, ingredientId])]
        : selected.filter((id) => id !== ingredientId);
      return { ...current, [menuItemId]: next };
    });
    setCartFeedback(null);
  }

  function onAddLiveCartItem(menuItemId: string) {
    if (!data || !LIVE_CHECKOUT_ENABLED || typeof window === "undefined") return;
    if (data.catalog.branches.length === 0) return;
    const item = data.catalog.menuItems.find((entry) => entry.id === menuItemId);
    if (!item || !item.is_available) return;
    const selected = selectedOptionIds[menuItemId] ?? [];
    const removed = selectedRemovedIngredientIds[menuItemId] ?? [];
    const removableIngredientIds = new Set(
      item.ingredients.filter((entry) => entry.is_removable).map((entry) => entry.ingredient.id),
    );
    if (removed.some((id) => !removableIngredientIds.has(id))) {
      setCartFeedback(
        isArabic
          ? "يوجد اختيار إزالة غير صالح. حدّث قائمة المكونات ثم حاول مجددًا."
          : "An ingredient removal is no longer valid. Refresh the menu and retry.",
      );
      return;
    }
    const invalidGroup = item.modifier_groups.find((assignment) => {
      const count = assignment.group.options.filter(
        (option) => option.is_available && selected.includes(option.id),
      ).length;
      return count < assignment.group.min_selections || count > assignment.group.max_selections;
    });
    if (invalidGroup) {
      setCartFeedback(
        isArabic
          ? `اختر من «${invalidGroup.group.name_ar}» عددًا بين ${invalidGroup.group.min_selections} و${invalidGroup.group.max_selections}.`
          : `Choose between ${invalidGroup.group.min_selections} and ${invalidGroup.group.max_selections} options for “${invalidGroup.group.name_en}”.`,
      );
      return;
    }
    try {
      const current = readLiveCart(window.localStorage);
      const next = addLiveCartItem(
        current,
        data.restaurant.id,
        data.restaurant.slug,
        item.id,
        selected,
        removed,
      );
      if (!next) {
        setCartFeedback(
          current && current.restaurantId !== data.restaurant.id
            ? isArabic
              ? "السلة تحتوي على مطعم آخر. أفرغ السلة أولًا للبدء بمطعم واحد."
              : "Your cart contains another restaurant. Clear it before starting a new restaurant order."
            : isArabic
              ? "تعذر إضافة الصنف. تحقق من الخيارات أو أفرغ السلة."
              : "The item could not be added. Check the selections or clear the cart.",
        );
        return;
      }
      window.localStorage.setItem(LIVE_CART_STORAGE_KEY, JSON.stringify(next));
      setCartFeedback(
        isArabic ? "تمت إضافة الصنف إلى سلة الطلب." : "Item added to your order cart.",
      );
    } catch {
      setCartFeedback(
        isArabic
          ? "تعذر حفظ السلة على هذا الجهاز. تحقق من إعدادات التخزين."
          : "The cart could not be saved on this device. Check browser storage settings.",
      );
    }
  }
  async function loadMoreMenuItems() {
    if (!data || loadingMoreMenuItems || !hasMoreMenuItems) return;

    const controller = new AbortController();
    menuRequestRef.current?.abort();
    menuRequestRef.current = controller;
    setLoadingMoreMenuItems(true);
    setMenuLoadError(false);

    try {
      const nextPage = menuPage + 1;
      const nextCatalog = await fetchPublishedRestaurantCatalog(
        data.restaurant.id,
        data.restaurant.currency_code,
        {
          page: nextPage,
          pageSize: MENU_PAGE_SIZE,
          serviceArea: locationId,
          signal: controller.signal,
        },
      );

      if (controller.signal.aborted || menuRequestRef.current !== controller) return;

      setData((current) => {
        if (!current || current.restaurant.id !== data.restaurant.id) return current;
        const existingIds = new Set(current.catalog.menuItems.map((item) => item.id));
        const appendedItems = nextCatalog.menuItems.filter((item) => !existingIds.has(item.id));
        return {
          ...current,
          catalog: {
            ...current.catalog,
            menuItems: [...current.catalog.menuItems, ...appendedItems],
          },
        };
      });
      setMenuPage(nextPage);
      setHasMoreMenuItems(nextCatalog.menuItems.length === MENU_PAGE_SIZE);
    } catch {
      if (!controller.signal.aborted) setMenuLoadError(true);
    } finally {
      if (menuRequestRef.current === controller) {
        menuRequestRef.current = null;
        setLoadingMoreMenuItems(false);
      }
    }
  }

  return (
    <main className="container-shell min-h-[60vh] py-10 md:py-16">
      <Link
        to="/restaurants"
        className="inline-flex rounded-lg text-sm font-semibold text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        {t.liveCatalogBack}
      </Link>

      {loading ? (
        <p role="status" className="mt-8 rounded-2xl border border-border bg-card p-6 text-sm">
          {t.liveCatalogLoading}
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-8 rounded-2xl border border-destructive/40 bg-destructive/5 p-6"
        >
          <p className="text-sm leading-7">
            {error === "configuration" ? t.liveCatalogConfigurationError : t.liveCatalogError}
          </p>
          {error === "request" ? (
            <button
              type="button"
              onClick={() => setRetry((value) => value + 1)}
              className="mt-4 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold"
            >
              {t.liveCatalogRetry}
            </button>
          ) : null}
        </div>
      ) : null}

      {!loading && !error && !data ? (
        <div className="mt-10 rounded-2xl border border-dashed border-input bg-card p-8 text-center">
          <h1 className="text-2xl font-bold text-primary">{t.liveCatalogNotFound}</h1>
          <Button asChild variant="outline" className="mt-5">
            <Link to="/restaurants">{t.liveCatalogBack}</Link>
          </Button>
        </div>
      ) : null}

      {!loading && !error && data ? (
        <>
          <header className="mt-8 rounded-3xl border border-border bg-card p-6 md:p-10">
            {coverImageUrl ? (
              <img
                src={coverImageUrl}
                alt={restaurantName}
                loading="lazy"
                decoding="async"
                className="mb-6 aspect-[16/7] w-full rounded-2xl object-cover"
              />
            ) : null}
            <p className="eyebrow">{t.liveCatalogRibbon}</p>
            <h1 className="mt-4 text-3xl font-bold leading-tight text-primary md:text-5xl">
              {restaurantName}
            </h1>
            {restaurantDescription ? (
              <p className="mt-4 max-w-3xl text-sm leading-8 text-muted-foreground md:text-base">
                {restaurantDescription}
              </p>
            ) : null}
            <p className="mt-5 text-sm text-muted-foreground">
              {t.liveCatalogCurrency}: <b dir="ltr">{data.restaurant.currency_code}</b>
            </p>
            {LIVE_CHECKOUT_ENABLED ? (
              <Button asChild variant="outline" className="mt-4">
                <Link to="/cart">{isArabic ? "فتح سلة الطلب" : "Open order cart"}</Link>
              </Button>
            ) : null}
          </header>

          <section className="mt-9">
            <h2 className="text-xl font-bold text-primary">{t.liveCatalogBranches}</h2>
            {data.catalog.branches.length === 0 ? (
              <p className="mt-3 rounded-xl bg-secondary/60 p-4 text-sm text-muted-foreground">
                {t.liveCatalogNoBranches}
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {data.catalog.branches.map((branch) => (
                  <article key={branch.id} className="rounded-xl border border-border bg-card p-5">
                    <h3 className="font-bold">{isArabic ? branch.name_ar : branch.name_en}</h3>
                    {(isArabic ? branch.public_address_ar : branch.public_address_en) ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {isArabic ? branch.public_address_ar : branch.public_address_en}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="mt-9">
            <h2 className="text-xl font-bold text-primary">{t.liveCatalogHours}</h2>
            {data.catalog.businessHours.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">{t.liveCatalogNoHours}</p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {data.catalog.branches.map((branch) => {
                  const hours = data.catalog.businessHours.filter(
                    (hour) => hour.branch_id === branch.id,
                  );
                  if (hours.length === 0) return null;
                  return (
                    <article
                      key={branch.id}
                      className="rounded-xl border border-border bg-card p-5"
                    >
                      <h3 className="font-bold">{isArabic ? branch.name_ar : branch.name_en}</h3>
                      <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                        {branch.timezone}
                      </p>
                      <ul className="mt-3 space-y-2 text-sm">
                        {hours.map((hour) => (
                          <li key={hour.id} className="flex flex-wrap justify-between gap-2">
                            <span className="font-medium">
                              {t.liveCatalogWeekdays[hour.weekday] ?? ""}
                            </span>
                            <span dir="ltr" className="text-muted-foreground">
                              {hour.opens_at.slice(0, 5)} – {hour.closes_at.slice(0, 5)}
                              {hour.closes_next_day ? ` (${t.liveCatalogNextDay})` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="mt-9">
            <h2 className="text-xl font-bold text-primary">{t.liveCatalogDeliveryZones}</h2>
            {data.catalog.deliveryZones.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">{t.liveCatalogNoDeliveryZones}</p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {data.catalog.branches.map((branch) => {
                  const zones = data.catalog.deliveryZones.filter(
                    (zone) => zone.branch_id === branch.id,
                  );
                  if (zones.length === 0) return null;
                  return (
                    <article
                      key={branch.id}
                      className="rounded-xl border border-border bg-card p-5"
                    >
                      <h3 className="font-bold">{isArabic ? branch.name_ar : branch.name_en}</h3>
                      <ul className="mt-3 space-y-3">
                        {zones.map((zone) => (
                          <li key={zone.id} className="rounded-lg bg-secondary/50 p-3">
                            <p className="font-semibold">
                              {isArabic ? zone.name_ar : zone.name_en}
                            </p>
                            <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm">
                              <span className="text-muted-foreground">
                                {t.liveCatalogDeliveryFee}
                              </span>
                              <b dir="ltr">
                                {formatCurrencyAmount(
                                  zone.delivery_fee,
                                  data.catalog.currency.code,
                                  data.catalog.currency.minor_units,
                                  locale,
                                )}
                              </b>
                            </div>
                            <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm">
                              <span className="text-muted-foreground">
                                {t.liveCatalogMinimumOrder}
                              </span>
                              <b dir="ltr">
                                {formatCurrencyAmount(
                                  zone.minimum_order,
                                  data.catalog.currency.code,
                                  data.catalog.currency.minor_units,
                                  locale,
                                )}
                              </b>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="mt-9">
            <h2 className="text-xl font-bold text-primary">{t.liveCatalogCategories}</h2>
            {data.catalog.categories.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">{t.liveCatalogNoCategories}</p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                {data.catalog.categories.map((category) => (
                  <span
                    key={category.id}
                    className="rounded-full bg-secondary px-4 py-2 text-sm font-semibold"
                  >
                    {isArabic ? category.name_ar : category.name_en}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="mt-10">
            <h2 className="text-xl font-bold text-primary">{t.liveCatalogMenu}</h2>
            {data.catalog.menuItems.length === 0 ? (
              <p className="mt-3 rounded-xl bg-secondary/60 p-4 text-sm text-muted-foreground">
                {t.liveCatalogNoMenu}
              </p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {data.catalog.menuItems.map((item) => {
                  const imageUrl = getPublicCatalogImageUrl(
                    item.image_path,
                    item.restaurant_id,
                    "menu-item",
                  );
                  return (
                    <article key={item.id} className="rounded-2xl border border-border bg-card p-5">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={isArabic ? item.name_ar : item.name_en}
                          loading="lazy"
                          decoding="async"
                          className="mb-4 aspect-[16/10] w-full rounded-xl object-cover"
                        />
                      ) : null}
                      <div className="flex items-start justify-between gap-4">
                        <h3 className="font-bold text-foreground">
                          {isArabic ? item.name_ar : item.name_en}
                        </h3>
                        <b className="shrink-0 text-primary" dir="ltr">
                          {formatCurrencyAmount(
                            item.price,
                            data.catalog.currency.code,
                            data.catalog.currency.minor_units,
                            locale,
                          )}
                        </b>
                      </div>
                      {(isArabic ? item.description_ar : item.description_en) ? (
                        <p className="mt-2 text-sm leading-7 text-muted-foreground">
                          {isArabic ? item.description_ar : item.description_en}
                        </p>
                      ) : null}
                      <p className="mt-3 text-xs font-semibold">
                        {item.is_available ? (
                          <span className="text-emerald-700">{t.liveCatalogAvailable}</span>
                        ) : (
                          <span className="text-muted-foreground">{t.liveCatalogUnavailable}</span>
                        )}
                      </p>
                      {item.modifier_groups.length > 0 ? (
                        <div className="mt-4 border-t border-border pt-4">
                          <h4 className="text-sm font-bold">{t.liveCatalogModifiers}</h4>
                          {item.modifier_groups.map((assignment) => (
                            <div key={assignment.id} className="mt-3">
                              <p className="text-sm font-semibold">
                                {isArabic ? assignment.group.name_ar : assignment.group.name_en}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {isArabic
                                  ? `المطلوب: ${assignment.group.min_selections}–${assignment.group.max_selections}`
                                  : `Required: ${assignment.group.min_selections}–${assignment.group.max_selections}`}
                              </p>
                              <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                                {assignment.group.options.map((option) => (
                                  <li
                                    key={option.id}
                                    className="flex items-center justify-between gap-3"
                                  >
                                    <label className="flex min-w-0 items-center gap-2">
                                      {LIVE_CHECKOUT_ENABLED ? (
                                        <input
                                          type="checkbox"
                                          className="size-4 shrink-0 accent-primary"
                                          checked={(selectedOptionIds[item.id] ?? []).includes(
                                            option.id,
                                          )}
                                          disabled={!item.is_available || !option.is_available}
                                          onChange={(event) =>
                                            toggleOption(item.id, option.id, event.target.checked)
                                          }
                                        />
                                      ) : null}
                                      <span>{isArabic ? option.name_ar : option.name_en}</span>
                                    </label>
                                    <span className="shrink-0" dir="ltr">
                                      {formatCurrencyAmount(
                                        option.price_delta,
                                        data.catalog.currency.code,
                                        data.catalog.currency.minor_units,
                                        locale,
                                      )}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      {item.ingredients.length > 0 ? (
                        <div className="mt-4 border-t border-border pt-4">
                          <h4 className="text-sm font-bold">
                            {isArabic ? "المكونات الأساسية" : "Base ingredients"}
                          </h4>
                          <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                            {item.ingredients.map((assignment) => {
                              const ingredientId = assignment.ingredient.id;
                              const isSelected = (
                                selectedRemovedIngredientIds[item.id] ?? []
                              ).includes(ingredientId);
                              return (
                                <li
                                  key={assignment.id}
                                  className="flex flex-wrap items-center justify-between gap-3"
                                >
                                  <label className="flex min-w-0 items-center gap-2">
                                    {LIVE_CHECKOUT_ENABLED && assignment.is_removable ? (
                                      <input
                                        type="checkbox"
                                        className="size-4 shrink-0 accent-primary"
                                        checked={isSelected}
                                        disabled={
                            !item.is_available || data.catalog.branches.length === 0
                          }
                                        onChange={(event) =>
                                          toggleRemovedIngredient(
                                            item.id,
                                            ingredientId,
                                            event.target.checked,
                                          )
                                        }
                                      />
                                    ) : null}
                                    <span className={isSelected ? "line-through opacity-70" : ""}>
                                      {isArabic
                                        ? assignment.ingredient.name_ar
                                        : assignment.ingredient.name_en}
                                    </span>
                                  </label>
                                  <span className="text-xs">
                                    {assignment.is_removable
                                      ? isArabic
                                        ? "يمكن إزالته"
                                        : "Removable"
                                      : isArabic
                                        ? "مكوّن أساسي"
                                        : "Base ingredient"}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                          {item.ingredients.some((entry) => entry.ingredient.allergen_code) ? (
                            <p className="mt-2 text-xs text-muted-foreground">
                              {isArabic ? "رموز مسببات الحساسية: " : "Allergen codes: "}
                              {item.ingredients
                                .filter((entry) => entry.ingredient.allergen_code)
                                .map((entry) => entry.ingredient.allergen_code)
                                .join(", ")}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      {LIVE_CHECKOUT_ENABLED ? (
                        <Button
                          type="button"
                          className="mt-5 w-full"
                          disabled={!item.is_available}
                          onClick={() => onAddLiveCartItem(item.id)}
                        >
                          {isArabic ? "إضافة إلى السلة" : "Add to cart"}
                        </Button>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
            {hasMoreMenuItems ? (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  disabled={loadingMoreMenuItems}
                  onClick={loadMoreMenuItems}
                  className="rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground disabled:opacity-60"
                >
                  {loadingMoreMenuItems ? t.liveCatalogLoading : t.liveCatalogLoadMore}
                </button>
              </div>
            ) : null}
            {menuLoadError ? (
              <p role="alert" className="mt-4 text-center text-sm text-destructive">
                {t.liveCatalogError}
              </p>
            ) : null}
            {LIVE_CHECKOUT_ENABLED && cartFeedback ? (
              <p
                role="status"
                className="mt-4 rounded-xl border border-border bg-secondary/60 p-3 text-sm"
              >
                {cartFeedback}
              </p>
            ) : null}
          </section>

          <p
            role="note"
            className="mt-10 rounded-2xl border border-border bg-secondary/60 p-5 text-sm leading-7 text-muted-foreground"
          >
            {LIVE_CHECKOUT_ENABLED
              ? isArabic
                ? "يمكنك إضافة الأصناف إلى سلة مطعم واحد وإرسال الطلب بعد تسجيل الدخول. يعتمد تأكيد الطلب على استجابة الخادم."
                : "You can add items from one restaurant and submit an order after signing in. Confirmation depends on the server response."
              : t.liveCatalogReadOnlyNotice}
          </p>
        </>
      ) : null}
    </main>
  );
}
