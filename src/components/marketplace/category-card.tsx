import { Link } from "@tanstack/react-router";
import { CakeSlice, Coffee, Flame, Hamburger, Leaf, Pizza } from "lucide-react";

import { useLocale } from "@/contexts/locale-context";
import type { CategoryId } from "@/data/restaurants";
import { categories } from "@/data/restaurants";

const icons = {
  burgers: Hamburger,
  pizza: Pizza,
  grills: Flame,
  sweets: CakeSlice,
  coffee: Coffee,
  healthy: Leaf,
} satisfies Record<CategoryId, typeof Hamburger>;

export function CategoryCard({ categoryId }: { categoryId: CategoryId }) {
  const { localize } = useLocale();
  const category = categories.find((item) => item.id === categoryId);
  if (!category) return null;
  const Icon = icons[category.id];

  return (
    <Link
      to="/restaurants"
      search={{ category: category.id }}
      className="group flex min-h-36 flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-card transition duration-300 hover:-translate-y-1 hover:border-accent/60 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <span className="flex size-11 items-center justify-center rounded-xl bg-secondary text-primary transition-colors group-hover:bg-accent-soft">
        <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="mt-5">
        <span className="block text-base font-bold text-foreground">{localize(category.name)}</span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">
          {localize(category.description)}
        </span>
      </span>
    </Link>
  );
}
