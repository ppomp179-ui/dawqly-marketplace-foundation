import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Store,
} from "lucide-react";

import { CategoryCard } from "@/components/marketplace/category-card";
import { RestaurantCard } from "@/components/marketplace/restaurant-card";
import { SearchForm } from "@/components/marketplace/search-form";
import { SectionHeading } from "@/components/marketplace/section-heading";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import { categories, heroImage, restaurants } from "@/data/restaurants";
import { getLocation } from "@/lib/i18n";
import { filterRestaurants } from "@/lib/marketplace";
import { createPageHead } from "@/lib/seo";
import { isLiveCatalogEnabled } from "@/lib/catalog-mode";
import { PublicRestaurantDirectory } from "@/components/marketplace/public-restaurant-directory";

export const Route = createFileRoute("/")({
  head: () =>
    createPageHead({
      title: { ar: "DAWQLY ذوقلي | وجبتك، على ذوقك", en: "DAWQLY | Your meal, your way" },
      description: {
        ar: "اكتشف المطاعم، خصّص وجبتك، واطلب بطريقتك. نموذج بصري عربي أولاً لسوق مطاعم متعدد في غزة.",
        en: "Discover restaurants, customize your meal, and order your way. An Arabic-first visual prototype for a multi-restaurant marketplace in Gaza.",
      },
      ...(isLiveCatalogEnabled() ? {} : { image: heroImage }),
    }),
  component: HomePage,
});

function HomePage() {
  const { t, locale, locationId, localize } = useLocale();
  const navigate = useNavigate();
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;
  const Chevron = locale === "ar" ? ChevronLeft : ChevronRight;
  const selectedLocation = getLocation(locationId).label;
  const featuredRestaurants = filterRestaurants(restaurants, { serviceArea: locationId });
  const stepIcons = [Search, SlidersHorizontal, ShoppingBag];
  const benefitIcons = [SlidersHorizontal, Store, Check];

  if (isLiveCatalogEnabled()) return <PublicRestaurantDirectory />;

  return (
    <main>
      <section className="relative overflow-hidden border-b border-border">
        <div
          aria-hidden="true"
          className="absolute -start-28 top-20 size-72 rounded-full border border-accent/20"
        />
        <div className="container-shell grid items-center gap-12 py-12 md:py-20 lg:grid-cols-[1.04fr_0.96fr] lg:gap-16 lg:py-24">
          <div className="relative z-10 animate-reveal-up">
            <p className="eyebrow">
              {t.heroEyebrow} · {localize(selectedLocation)}
            </p>
            <h1 className="mt-5 max-w-2xl text-5xl font-bold leading-[1.12] text-primary sm:text-6xl lg:text-7xl">
              {t.heroTitleA}
              <span className="mt-1 block text-accent">{t.heroTitleB}</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground md:text-lg md:leading-9">
              {t.heroBody}
            </p>
            <div className="mt-8">
              <SearchForm
                onSearch={(q) => navigate({ to: "/restaurants", search: { q: q || undefined } })}
              />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button asChild variant="hero" size="lg" className="h-12 px-6">
                <Link to="/restaurants">
                  {t.explore}
                  <Arrow aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-12 border-transparent bg-transparent px-5 shadow-none hover:border-border"
              >
                <Link to="/how-it-works">{t.howItWorks}</Link>
              </Button>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-xl animate-reveal-soft lg:max-w-none">
            <div
              aria-hidden="true"
              className="absolute -end-5 -top-5 size-28 rounded-3xl bg-accent-soft md:-end-8 md:-top-8 md:size-40"
            />
            <div className="relative overflow-hidden rounded-[2rem] border border-border bg-card p-2 shadow-lift">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[1.6rem] bg-secondary sm:aspect-[5/4] lg:aspect-[4/4.4]">
                <img
                  src={heroImage}
                  alt={
                    locale === "ar"
                      ? "تشكيلة أطباق على مائدة، صورة توضيحية"
                      : "A selection of dishes on a table, illustrative image"
                  }
                  width="1200"
                  height="630"
                  fetchPriority="high"
                  className="size-full object-cover"
                />
                <div className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3 rounded-2xl bg-background p-4 shadow-card md:inset-x-6 md:bottom-6">
                  <div>
                    <p className="text-xs font-semibold text-accent">{t.sampleMenu}</p>
                    <p className="mt-1 text-sm font-bold text-foreground">{t.sampleDish}</p>
                  </div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Chevron className="size-5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-4 text-center text-[0.7rem] text-muted-foreground">{t.sampleVisual}</p>
          </div>
        </div>
      </section>

      <section className="container-shell py-16 md:py-24">
        <SectionHeading
          eyebrow={t.categoriesEyebrow}
          title={t.categoriesTitle}
          body={t.categoriesBody}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-6">
          {categories.map((category) => (
            <CategoryCard key={category.id} categoryId={category.id} />
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-secondary/55">
        <div className="container-shell py-16 md:py-24">
          <SectionHeading
            eyebrow={t.featuredEyebrow}
            title={t.featuredTitle}
            body={t.featuredBody}
            action={
              <Button asChild variant="outline" className="bg-card">
                <Link to="/restaurants">
                  {t.viewAll}
                  <Arrow aria-hidden="true" />
                </Link>
              </Button>
            }
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {featuredRestaurants.map((restaurant, index) => (
              <RestaurantCard key={restaurant.slug} restaurant={restaurant} priority={index < 2} />
            ))}
          </div>
        </div>
      </section>

      <section className="container-shell py-16 md:py-24">
        <SectionHeading eyebrow={t.stepsEyebrow} title={t.stepsTitle} />
        <div className="grid gap-px overflow-hidden rounded-3xl border border-border bg-border md:grid-cols-3">
          {t.steps.map((step, index) => {
            const Icon = stepIcons[index] ?? Search;
            return (
              <article key={step.title} className="relative bg-card p-7 md:min-h-72 md:p-9">
                <div className="flex items-start justify-between">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="text-4xl font-bold text-secondary" dir="ltr">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-8 text-2xl font-bold text-foreground">{step.title}</h3>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">{step.body}</p>
              </article>
            );
          })}
        </div>
        <Button asChild variant="link" className="mt-6 px-0">
          <Link to="/how-it-works">
            {t.howItWorks}
            <Arrow aria-hidden="true" />
          </Link>
        </Button>
      </section>

      <section className="border-y border-border bg-card">
        <div className="container-shell grid gap-10 py-16 md:py-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div>
            <p className="eyebrow">{t.benefitsEyebrow}</p>
            <h2 className="mt-4 text-3xl font-bold leading-tight md:text-5xl">{t.benefitsTitle}</h2>
            <p className="mt-5 text-sm leading-7 text-muted-foreground md:text-base">
              {t.benefitsBody}
            </p>
            <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-foreground">
              <Clock3 className="size-3.5" aria-hidden="true" />
              {t.plannedCapability}
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-3 lg:pt-4">
            {t.benefits.map((benefit, index) => {
              const Icon = benefitIcons[index] ?? Check;
              return (
                <article
                  key={benefit.title}
                  className="rounded-2xl border border-border bg-background p-6"
                >
                  <Icon className="size-6 text-accent" strokeWidth={1.7} aria-hidden="true" />
                  <h3 className="mt-6 text-lg font-bold leading-7">{benefit.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">{benefit.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="container-shell py-16 md:py-24">
        <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-10 text-primary-foreground md:px-12 md:py-14 lg:px-16">
          <div
            aria-hidden="true"
            className="absolute -end-16 -top-24 size-72 rounded-full border border-primary-foreground/10"
          />
          <div
            aria-hidden="true"
            className="absolute -end-4 -top-12 size-48 rounded-full border border-accent/35"
          />
          <div className="relative max-w-2xl">
            <p className="text-xs font-bold text-accent">{t.partnerEyebrow}</p>
            <h2 className="mt-4 text-3xl font-bold leading-tight md:text-5xl">{t.partnerTitle}</h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-primary-foreground/75 md:text-base md:leading-8">
              {t.partnerBody}
            </p>
            <Button asChild variant="amber" size="lg" className="mt-7 h-12 px-6">
              <Link to="/how-it-works" hash="partner">
                {t.partnerAction}
                <Arrow aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
