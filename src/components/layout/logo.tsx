import { Link } from "@tanstack/react-router";

import { useLocale } from "@/contexts/locale-context";
import { cn } from "@/lib/utils";

export function Logo({ inverse = false, className }: { inverse?: boolean; className?: string }) {
  const { locale } = useLocale();

  return (
    <Link
      to="/"
      aria-label="DAWQLY — ذوقلي"
      className={cn(
        "inline-flex items-center gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring",
        className,
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 44 44"
        className={cn("size-10 shrink-0", inverse ? "text-primary-foreground" : "text-primary")}
        fill="none"
      >
        <path
          d="M7 8.5h12.2c10.4 0 17.8 5.2 17.8 13.5S29.6 35.5 19.2 35.5H7V8.5Z"
          stroke="currentColor"
          strokeWidth="3.2"
        />
        <path d="M14 15.5v13h5.4c5.7 0 9.8-2.2 9.8-6.5s-4.1-6.5-9.8-6.5H14Z" fill="currentColor" />
        <circle cx="35.5" cy="8.5" r="3.5" className="fill-accent" />
      </svg>
      <span className="flex flex-col">
        <span
          className={cn(
            "text-[1.05rem] font-extrabold leading-none tracking-[0.16em]",
            inverse ? "text-primary-foreground" : "text-primary",
          )}
          dir="ltr"
        >
          DAWQLY
        </span>
        <span
          className={cn(
            "mt-1.5 text-xs font-semibold leading-none",
            inverse ? "text-primary-foreground/70" : "text-muted-foreground",
          )}
        >
          {locale === "ar" ? "ذوقلي" : "Discover. Customize. Order."}
        </span>
      </span>
    </Link>
  );
}
