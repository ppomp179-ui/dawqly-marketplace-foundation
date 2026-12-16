import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Clock3 } from "lucide-react";

import { DemoBadge } from "@/components/marketplace/demo-badge";
import { useLocale } from "@/contexts/locale-context";
import type { Restaurant } from "@/data/restaurants";
import { getCategory } from "@/data/restaurants";

export function RestaurantCard({
  restaurant,
  priority = false,
}: {
  restaurant: Restaurant;
  priority?: boolean;
}) {
  const { t, locale, localize } = useLocale();
  const category = getCategory(restaurant.category);
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <article className="group overflow-hidden rounded-2xl border border-border bg-card shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-lift">
      <Link
        to="/restaurants/$slug"
        params={{ slug: restaurant.slug }}
        className="block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        <div className="relative aspect-[16/9] overflow-hidden bg-secondary">
          <img
            src={restaurant.image}
            alt={localize(restaurant.imageAlt)}
            width="1200"
            height="630"
            loading={priority ? "eager" : "lazy"}
            className="size-full object-cover transition duration-500 group-hover:scale-[1.035]"
          />
          <DemoBadge className="absolute start-3 top-3" />
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold text-accent">
            {category ? localize(category.name) : ""} · {localize(restaurant.cuisine)}
          </p>
          <h3 className="mt-2 text-xl font-bold text-foreground">{localize(restaurant.name)}</h3>
          <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-6 text-muted-foreground">
            {localize(restaurant.description)}
          </p>
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
            <span
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
              title={t.illustrativeTime}
            >
              <Clock3 className="size-4 text-accent" aria-hidden="true" />
              <span>
                {restaurant.prepMin}–{restaurant.prepMax} {t.minutes}
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-sm font-bold text-primary">
              {t.viewMenu}
              <Arrow
                className="size-4 transition-transform group-hover:-translate-x-0.5 rtl:group-hover:-translate-x-1 ltr:group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
