import { Link } from "@tanstack/react-router";
import { ArrowUpLeft, ArrowUpRight } from "lucide-react";

import { Logo } from "@/components/layout/logo";
import { useLocale } from "@/contexts/locale-context";
import { isLiveCatalogEnabled } from "@/lib/catalog-mode";

export function SiteFooter() {
  const { t, locale } = useLocale();
  const Arrow = locale === "ar" ? ArrowUpLeft : ArrowUpRight;

  return (
    <footer className="bg-primary text-primary-foreground">
      <div className="container-shell py-12 md:py-16">
        <div className="grid gap-10 border-b border-primary-foreground/15 pb-10 md:grid-cols-2 lg:grid-cols-[1.5fr_0.75fr_0.75fr_1fr]">
          <div>
            <Logo inverse />
            <p className="mt-5 max-w-sm text-sm leading-7 text-primary-foreground/75">
              {isLiveCatalogEnabled() ? t.liveCatalogFooterBody : t.footerBody}
            </p>
            <p className="mt-4 text-xs font-semibold text-accent">{t.brandTagline}</p>
          </div>
          <div>
            <h2 className="text-sm font-bold">{t.footerExplore}</h2>
            <div className="mt-4 flex flex-col items-start gap-3 text-sm text-primary-foreground/75">
              <Link
                to="/restaurants"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-primary-foreground"
              >
                {t.navRestaurants} <Arrow className="size-3.5" aria-hidden="true" />
              </Link>
              <Link to="/how-it-works" className="transition-colors hover:text-primary-foreground">
                {t.navHow}
              </Link>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-bold">{t.footerProduct}</h2>
            <div className="mt-4 flex flex-col items-start gap-3 text-sm text-primary-foreground/75">
              <Link
                to="/how-it-works"
                hash="future"
                className="transition-colors hover:text-primary-foreground"
              >
                {t.futureTitle}
              </Link>
              <Link
                to="/how-it-works"
                hash="partner"
                className="transition-colors hover:text-primary-foreground"
              >
                {t.navPartners}
              </Link>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-bold">{t.footerContact}</h2>
            <p className="mt-4 text-sm leading-7 text-primary-foreground/65">
              {t.footerContactPlaceholder}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 pt-6 text-[0.7rem] leading-5 text-primary-foreground/60 md:flex-row md:items-center md:justify-between">
          <p>{isLiveCatalogEnabled() ? t.liveCatalogFooterNote : t.footerDemo}</p>
          <p className="shrink-0" dir="ltr">
            {t.footerRights}
          </p>
        </div>
      </div>
    </footer>
  );
}
