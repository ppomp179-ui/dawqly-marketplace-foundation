import { Search } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import { cn } from "@/lib/utils";

export function SearchForm({
  initialQuery = "",
  onSearch,
  compact = false,
}: {
  initialQuery?: string;
  onSearch: (query: string) => void;
  compact?: boolean;
}) {
  const { t } = useLocale();
  const [query, setQuery] = useState(initialQuery);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(query.trim());
  }

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      className={cn(
        "flex w-full items-center gap-2 rounded-2xl border border-border bg-card p-2 shadow-card",
        compact ? "max-w-2xl" : "max-w-xl",
      )}
    >
      <div className="relative min-w-0 flex-1">
        <Search
          className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchLabel}
          className="h-12 w-full rounded-xl border-0 bg-transparent ps-11 pe-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <Button type="submit" variant="hero" className="h-12 shrink-0 px-5 shadow-none md:px-7">
        <span className="hidden sm:inline">{t.searchAction}</span>
        <Search className="sm:hidden" aria-hidden="true" />
        <span className="sr-only sm:hidden">{t.searchAction}</span>
      </Button>
    </form>
  );
}
