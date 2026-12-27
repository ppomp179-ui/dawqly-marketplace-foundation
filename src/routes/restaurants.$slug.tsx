import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Info,
  SlidersHorizontal,
  Store,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { DemoBadge } from "@/components/marketplace/demo-badge";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import { getCategory, getRestaurant, restaurants, type MenuItem } from "@/data/restaurants";
import { formatPrice } from "@/lib/i18n";
import { addToCart, emptyCart, getValidCartLines, type CartDraft } from "@/lib/cart";
import { toggleSelection } from "@/lib/marketplace";
import { createPageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { isLiveCatalogEnabled } from "@/lib/catalog-mode";
import { PublicRestaurantDetail } from "@/components/marketplace/public-restaurant-detail";
import { MenuAssistant } from "@/components/marketplace/menu-assistant";
import { Dish3DViewer } from "@/components/marketplace/dish-3d-viewer";

export const Route = createFileRoute("/restaurants/$slug")({
  head: ({ params }) => {
    if (isLiveCatalogEnabled()) {
      return createPageHead({
        title: { ar: "تفاصيل المطعم | DAWQLY ذوقلي", en: "Restaurant details | DAWQLY" },
        description: {
          ar: "تفاصيل وقائمة المطعم المنشورة في كتالوج ذوقلي.",
          en: "Published restaurant details and menu from the DAWQLY catalogue.",
        },
      });
    }
    const restaurant = getRestaurant(params.slug);
    return createPageHead({
      title: restaurant
        ? {
            ar: `${restaurant.name.ar} | قائمة تجريبية | DAWQLY`,
            en: `${restaurant.name.en} | Sample menu | DAWQLY`,
          }
        : { ar: "مطعم تجريبي غير موجود | DAWQLY", en: "Sample restaurant not found | DAWQLY" },
      description: restaurant
        ? {
            ar: `استكشف القائمة التوضيحية لـ ${restaurant.name.ar}، مطعم افتراضي ضمن النموذج البصري لذوقلي.`,
            en: `Explore the sample menu for ${restaurant.name.en}, a fictional restaurant in the DAWQLY visual prototype.`,
          }
        : {
            ar: "تعذّر العثور على المطعم التجريبي المطلوب في نموذج ذوقلي.",
            en: "The requested sample restaurant was not found in the DAWQLY prototype.",
          },
      ...(restaurant ? { image: restaurant.image } : {}),
    });
  },
  component: RestaurantDetailPage,
});

function RestaurantDetailPage() {
  const { slug } = Route.useParams();
  if (isLiveCatalogEnabled()) return <PublicRestaurantDetail slug={slug} />;
  return <DemoRestaurantDetailPage slug={slug} />;
}

export function DemoRestaurantDetailPage({ slug }: { slug: string }) {
  const restaurant = getRestaurant(slug);
  const { t, locale, localize } = useLocale();
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<Set<number>>(new Set());
  const [previewSaved, setPreviewSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;

  useEffect(() => {
    if (!selectedItem) return;

    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus();

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedItem(null);
      if (event.key !== "Tab") return;

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", closeOnEscape);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [selectedItem]);

  function openCustomizer(item: MenuItem) {
    setSelectedItem(item);
    setSelectedModifiers(new Set());
    setPreviewSaved(false);
    setSaveFailed(false);
  }

  function toggleModifier(index: number) {
    setSelectedModifiers((current) => toggleSelection(current, index));
  }

  function saveCartDraft(item: MenuItem) {
    let current: CartDraft = emptyCart();
    try {
      const raw = window.localStorage.getItem("dawqly-cart-draft");
      const parsed: unknown = raw ? JSON.parse(raw) : emptyCart();
      if (
        parsed &&
        typeof parsed === "object" &&
        "lines" in parsed &&
        Array.isArray(parsed.lines)
      ) {
        current = { lines: getValidCartLines(parsed as CartDraft, restaurants) };
      }
    } catch {
      // Corrupt or unreadable draft: start a fresh cart instead of failing the save.
      current = emptyCart();
    }
    try {
      const selected = [...selectedModifiers].flatMap((index) => {
        const modifier = item.modifiers[index];
        return modifier ? [modifier.en] : [];
      });
      const next = addToCart(current, restaurant?.slug ?? slug, item.id, selected);
      window.localStorage.setItem("dawqly-cart-draft", JSON.stringify(next));
      setSelectedItem(null);
      setPreviewSaved(true);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
      setPreviewSaved(false);
    }
  }

  if (!restaurant) {
    return (
      <main className="container-shell flex min-h-[65vh] items-center justify-center py-16">
        <div className="max-w-lg text-center">
          <Store className="mx-auto size-10 text-accent" strokeWidth={1.5} aria-hidden="true" />
          <h1 className="mt-6 text-3xl font-bold text-primary">{t.notFoundTitle}</h1>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">{t.notFoundBody}</p>
          <Button asChild variant="hero" className="mt-7">
            <Link to="/restaurants">{t.backToRestaurants}</Link>
          </Button>
        </div>
      </main>
    );
  }

  const category = getCategory(restaurant.category);

  return (
    <main>
      <section className="container-shell py-8 md:py-12">
        <Link
          to="/restaurants"
          className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
        >
          <Arrow className="size-4 rotate-180 rtl:rotate-0" aria-hidden="true" />
          {t.backToRestaurants}
        </Link>
        <div className="mt-6 grid overflow-hidden rounded-3xl border border-border bg-card shadow-card lg:grid-cols-[1.1fr_0.9fr]">
          <div className="relative order-2 min-h-72 bg-secondary lg:order-1 lg:min-h-[26rem]">
            <img
              src={restaurant.image}
              alt={localize(restaurant.imageAlt)}
              width="1200"
              height="630"
              className="absolute inset-0 size-full object-cover"
              fetchPriority="high"
            />
            <DemoBadge className="absolute start-4 top-4" />
          </div>
          <div className="order-1 flex flex-col justify-center p-7 md:p-10 lg:order-2 lg:p-12">
            <p className="eyebrow">{t.demoRestaurant}</p>
            <h1 className="mt-4 text-4xl font-bold text-primary md:text-5xl">
              {localize(restaurant.name)}
            </h1>
            <p className="mt-3 text-sm font-semibold text-accent">
              {category ? localize(category.name) : ""} · {localize(restaurant.cuisine)}
            </p>
            <p className="mt-5 text-sm leading-7 text-muted-foreground md:text-base md:leading-8">
              {localize(restaurant.description)}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <span
                className="inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-3 text-xs font-semibold text-secondary-foreground"
                title={t.illustrativeTime}
              >
                <Clock3 className="size-4 text-accent" aria-hidden="true" />
                {t.illustrativeTime}:{" "}
                <span dir="ltr">
                  {restaurant.prepMin}–{restaurant.prepMax}
                </span>{" "}
                {t.minutes}
              </span>
              <span className="inline-flex items-center gap-2 rounded-xl bg-accent-soft px-4 py-3 text-xs font-semibold text-accent-foreground">
                <Store className="size-4" aria-hidden="true" />
                {t.deliveryFuture}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-secondary/45">
        <div className="container-shell flex items-start gap-3 py-4 text-xs leading-6 text-muted-foreground">
          <Info className="mt-1 size-4 shrink-0 text-accent" aria-hidden="true" />
          <p>{t.deliveryNote}</p>
        </div>
      </section>

      <section className="container-shell py-12 md:py-20">
        <div className="max-w-2xl">
          <p className="eyebrow">{t.sampleMenu}</p>
          <h2 className="mt-3 text-3xl font-bold md:text-5xl">{t.menuTitle}</h2>
          <p className="mt-4 text-sm leading-7 text-muted-foreground md:text-base">{t.menuBody}</p>
        </div>

        {previewSaved ? (
          <div
            role="status"
            className="mt-7 flex items-center gap-3 rounded-2xl border border-primary/20 bg-secondary p-4 text-sm font-semibold text-primary"
          >
            <Check className="size-5 shrink-0" aria-hidden="true" />
            {t.selectionSaved}
          </div>
        ) : null}

        <div className="mt-9 grid gap-5 lg:grid-cols-3">
          {restaurant.menu.map((item) => (
            <article
              key={item.id}
              className="flex flex-col rounded-2xl border border-border bg-card p-6 shadow-card"
            >
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-xl font-bold leading-8 text-foreground">
                  {localize(item.name)}
                </h3>
                <p className="shrink-0 text-lg font-bold text-primary" dir="ltr">
                  {formatPrice(item.price, restaurant.currency, locale)}
                </p>
              </div>
              <p className="mt-3 flex-1 text-sm leading-7 text-muted-foreground">
                {localize(item.description)}
              </p>
              <div className="mt-6 border-t border-border pt-5">
                <Button variant="outline" className="w-full" onClick={() => openCustomizer(item)}>
                  <SlidersHorizontal aria-hidden="true" />
                  {t.customize}
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {selectedItem ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/45 p-0 sm:items-center sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedItem(null);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="customizer-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card p-6 shadow-lift sm:rounded-3xl md:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-accent">{t.customize}</p>
                <h2 id="customizer-title" className="mt-2 text-2xl font-bold text-primary">
                  {t.customizeTitle}
                </h2>
              </div>
              <Button
                ref={closeButtonRef}
                variant="ghost"
                size="icon"
                onClick={() => setSelectedItem(null)}
                aria-label={t.close}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <Dish3DViewer src={restaurant.image} alt={localize(selectedItem.name)} />
            <div className="mt-4 rounded-2xl bg-secondary p-5">
              <h3 className="font-bold">{localize(selectedItem.name)}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {localize(selectedItem.description)}
              </p>
              <p className="mt-3 text-xs text-muted-foreground">
                {t.samplePrice}:{" "}
                <span className="font-bold text-foreground" dir="ltr">
                  {formatPrice(selectedItem.price, restaurant.currency, locale)}
                </span>
              </p>
            </div>
            <p className="mt-5 text-xs leading-6 text-muted-foreground">{t.customizeBody}</p>
            {saveFailed ? (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs font-semibold text-destructive"
              >
                {t.saveFailed}
              </p>
            ) : null}
            <fieldset className="mt-6">
              <legend className="text-sm font-bold">{t.options}</legend>
              <div className="mt-3 space-y-2">
                {selectedItem.modifiers.map((modifier, index) => (
                  <button
                    key={modifier.en}
                    type="button"
                    onClick={() => toggleModifier(index)}
                    aria-pressed={selectedModifiers.has(index)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl border px-4 py-3.5 text-start text-sm font-medium transition-colors",
                      selectedModifiers.has(index)
                        ? "border-primary bg-secondary text-primary"
                        : "border-border bg-background text-foreground hover:border-primary/40",
                    )}
                  >
                    {localize(modifier)}
                    <span
                      className={cn(
                        "flex size-5 items-center justify-center rounded-full border",
                        selectedModifiers.has(index)
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input",
                      )}
                    >
                      {selectedModifiers.has(index) ? (
                        <Check className="size-3" aria-hidden="true" />
                      ) : null}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
            <Button
              variant="hero"
              className="mt-7 w-full"
              onClick={() => saveCartDraft(selectedItem)}
            >
              {t.doneDemo}
            </Button>
          </div>
        </div>
      ) : null}
      <MenuAssistant restaurant={restaurant} />
    </main>
  );
}
