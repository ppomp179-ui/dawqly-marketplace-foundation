import { Link } from "@tanstack/react-router";
import { Languages, MapPin, Menu, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { AccountDialog } from "@/components/auth/account-dialog";
import { useLocale } from "@/contexts/locale-context";
import { useAuth } from "@/contexts/auth-context";
import { isCurrentUserPlatformAdmin, type PlatformAdminConfig } from "@/lib/platform-admin";
import { isLocationId, locations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isLiveCatalogEnabled } from "@/lib/catalog-mode";
import { isRestaurantAuthEnabled } from "@/lib/restaurant-workspace";
import { isCustomerOrderHistoryEnabled } from "@/lib/customer-orders";

export function SiteHeader() {
  const { t, locale, locationId, setLocationId, toggleLocale, localize } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const userId = user?.id;
  const config = useMemo<PlatformAdminConfig | null>(() => {
    if (!authConfig || !accessToken || !userId || user?.is_anonymous) return null;
    return { ...authConfig, accessToken, userId };
  }, [accessToken, authConfig, user?.is_anonymous, userId]);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileNavigationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status !== "signed-in" || !config) {
      setIsPlatformAdmin(false);
      return;
    }
    let active = true;
    void isCurrentUserPlatformAdmin(config)
      .then((allowed) => {
        if (active) setIsPlatformAdmin(allowed);
      })
      .catch(() => {
        if (active) setIsPlatformAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [config, status]);

  useEffect(() => {
    if (!menuOpen) return;

    const firstLink = mobileNavigationRef.current?.querySelector<HTMLElement>("a, select, button");
    firstLink?.focus();

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  function handleLocationChange(value: string) {
    if (isLocationId(value)) setLocationId(value);
  }

  function closeMobileMenu() {
    setMenuOpen(false);
    window.requestAnimationFrame(() => menuButtonRef.current?.focus());
  }

  const orderHistoryEnabled = isCustomerOrderHistoryEnabled({
    VITE_DAWQLY_ORDER_HISTORY_MODE: import.meta.env["VITE_DAWQLY_ORDER_HISTORY_MODE"],
  });
  const restaurantPortalEnabled = isRestaurantAuthEnabled({
    VITE_DAWQLY_AUTH_MODE: import.meta.env["VITE_DAWQLY_AUTH_MODE"],
  });
  const links = [
    { to: "/", label: t.navHome, exact: true },
    { to: "/restaurants", label: t.navRestaurants, exact: false },
    {
      to: "/cart",
      label: isLiveCatalogEnabled()
        ? locale === "ar"
          ? "سلة الطلب"
          : "Order cart"
        : locale === "ar"
          ? "السلة التجريبية"
          : "Demo cart",
      exact: true,
    },
    ...(orderHistoryEnabled
      ? ([{ to: "/orders", label: locale === "ar" ? "طلباتي" : "My orders", exact: true }] as const)
      : []),
    ...(restaurantPortalEnabled
      ? ([
          {
            to: "/restaurant-dashboard",
            label: locale === "ar" ? "بوابة المطعم" : "Restaurant portal",
            exact: true,
          },
        ] as const)
      : []),
    ...(isPlatformAdmin
      ? ([
          {
            to: "/platform-admin",
            label: locale === "ar" ? "إدارة المنصة" : "Platform admin",
            exact: true,
          },
        ] as const)
      : []),
    { to: "/how-it-works", label: t.navHow, exact: true },
  ] as const;

  return (
    <>
      <div className="bg-primary px-4 py-2 text-center text-[0.7rem] font-medium leading-5 text-primary-foreground md:text-xs">
        {isLiveCatalogEnabled() ? t.liveCatalogRibbon : t.demoRibbon}
      </div>
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="container-shell flex h-[4.75rem] items-center justify-between gap-3">
          <Logo />

          <nav
            aria-label={locale === "ar" ? "التنقل الرئيسي" : "Main navigation"}
            className="hidden items-center gap-1 lg:flex"
          >
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                activeOptions={{ exact: link.exact }}
                activeProps={{ className: "bg-secondary text-primary" }}
                inactiveProps={{
                  className: "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                }}
                className="rounded-full px-4 py-2 text-sm font-semibold transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <label className="flex h-10 items-center gap-2 rounded-full border border-border bg-card px-3 text-sm text-foreground focus-within:ring-2 focus-within:ring-ring">
              <MapPin className="size-4 text-accent" aria-hidden="true" />
              <span className="sr-only">{t.location}</span>
              <select
                aria-label={t.location}
                value={locationId}
                onChange={(event) => handleLocationChange(event.target.value)}
                className="max-w-28 cursor-pointer bg-transparent text-xs font-semibold outline-none"
              >
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {localize(location.label)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleLocale}
              className="rounded-full px-3"
              aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
            >
              <Languages aria-hidden="true" />
              <span>{t.language}</span>
            </Button>
            <AccountDialog />
          </div>

          <div className="flex items-center gap-1 lg:hidden">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleLocale}
              aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
            >
              <Languages aria-hidden="true" />
              <span className="sr-only">{t.language}</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              ref={menuButtonRef}
              onClick={() => (menuOpen ? closeMobileMenu() : setMenuOpen(true))}
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
              aria-label={menuOpen ? t.closeMenu : t.openMenu}
            >
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </Button>
          </div>
        </div>

        <div
          ref={mobileNavigationRef}
          id="mobile-navigation"
          className={cn(
            "border-t border-border bg-background lg:hidden",
            menuOpen ? "block" : "hidden",
          )}
        >
          <nav
            aria-label={locale === "ar" ? "التنقل على الهاتف" : "Mobile navigation"}
            className="container-shell space-y-1 py-4"
          >
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={closeMobileMenu}
                activeOptions={{ exact: link.exact }}
                activeProps={{ className: "bg-secondary text-primary" }}
                className="block rounded-xl px-4 py-3 text-sm font-semibold text-foreground"
              >
                {link.label}
              </Link>
            ))}
            <Link
              to="/how-it-works"
              hash="partner"
              onClick={closeMobileMenu}
              className="block rounded-xl px-4 py-3 text-sm font-semibold text-foreground"
            >
              {t.navPartners}
            </Link>
            <div className="flex items-center gap-2 px-2 pt-3">
              <label className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm focus-within:ring-2 focus-within:ring-ring">
                <MapPin className="size-4 text-accent" aria-hidden="true" />
                <span className="sr-only">{t.location}</span>
                <select
                  aria-label={t.location}
                  value={locationId}
                  onChange={(event) => handleLocationChange(event.target.value)}
                  className="w-full bg-transparent font-semibold outline-none"
                >
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {localize(location.label)}
                    </option>
                  ))}
                </select>
              </label>
              <AccountDialog compact />
            </div>
          </nav>
        </div>
      </header>
    </>
  );
}
