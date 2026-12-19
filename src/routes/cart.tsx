import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import { restaurants } from "@/data/restaurants";
import { formatPrice } from "@/lib/i18n";
import {
  emptyCart,
  getCartLineKey,
  getValidCartLines,
  localizeSelectedModifiers,
  removeFromCart,
  setCartQuantity,
  summarizeCart,
  type CartDraft,
} from "@/lib/cart";
import { createPageHead } from "@/lib/seo";
import { isLiveCatalogEnabled } from "@/lib/catalog-mode";

export const Route = createFileRoute("/cart")({
  head: () =>
    createPageHead({
      title: { ar: "السلة التجريبية | DAWQLY ذوقلي", en: "Demo cart | DAWQLY" },
      description: {
        ar: "سلة محلية تجريبية لا ترسل طلبات فعلية.",
        en: "A local demo cart that does not submit real orders.",
      },
    }),
  component: CartPage,
});

function CartPage() {
  if (isLiveCatalogEnabled()) return <LiveCartNotice />;
  return <DemoCartPage />;
}

function LiveCartNotice() {
  const { t } = useLocale();
  return (
    <main className="container-shell flex min-h-[60vh] items-center justify-center py-12">
      <section className="max-w-xl rounded-3xl border border-border bg-card p-8 text-center">
        <h1 className="text-2xl font-bold text-primary">{t.liveCartTitle}</h1>
        <p className="mt-4 text-sm leading-8 text-muted-foreground">{t.liveCartBody}</p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/restaurants">{t.liveCatalogBack}</Link>
        </Button>
      </section>
    </main>
  );
}

function DemoCartPage() {
  const { locale, localize } = useLocale();
  const [cart, setCart] = useState<CartDraft>(emptyCart());
  const [loaded, setLoaded] = useState(false);
  const isArabic = locale === "ar";

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("dawqly-cart-draft");
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (
          parsed &&
          typeof parsed === "object" &&
          "lines" in parsed &&
          Array.isArray(parsed.lines)
        ) {
          setCart({ lines: getValidCartLines(parsed as CartDraft, restaurants) });
        }
      }
    } catch {
      setCart(emptyCart());
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem("dawqly-cart-draft", JSON.stringify(cart));
    } catch {
      // Storage may be disabled or full; the cart still works for this session.
    }
  }, [cart, loaded]);

  const lines = getValidCartLines(cart, restaurants);
  const summary = summarizeCart({ lines }, restaurants);

  function update(next: CartDraft) {
    setCart({ lines: getValidCartLines(next, restaurants) });
  }

  return (
    <main className="container-shell min-h-[60vh] py-10 md:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{isArabic ? "مسودة محلية فقط" : "Local draft only"}</p>
          <h1 className="mt-3 text-3xl font-bold text-primary md:text-5xl">
            {isArabic ? "سلتك التجريبية" : "Your demo cart"}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
            {isArabic
              ? "هذه السلة محفوظة على هذا الجهاز فقط. لا يتم إرسال طلب إلى مطعم أو تحصيل أي مبلغ."
              : "This cart is stored on this device only. No restaurant receives an order and no payment is collected."}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/restaurants">{isArabic ? "تابع استكشاف المطاعم" : "Explore restaurants"}</Link>
        </Button>
      </div>
      {lines.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-input bg-card p-10 text-center">
          <h2 className="text-xl font-bold">{isArabic ? "السلة فارغة" : "Your cart is empty"}</h2>
          <p className="mt-3 text-sm text-muted-foreground">
            {isArabic
              ? "أضف وجبات من القوائم التجريبية لتظهر هنا."
              : "Add items from sample menus to see them here."}
          </p>
        </div>
      ) : (
        <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-4">
            {lines.map((line) => {
              const restaurant = restaurants.find((entry) => entry.slug === line.restaurantSlug)!;
              const item = restaurant.menu.find((entry) => entry.id === line.itemId)!;
              const key = getCartLineKey(line);
              return (
                <article key={key} className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-accent">
                        {localize(restaurant.name)}
                      </p>
                      <h2 className="mt-1 text-lg font-bold">{localize(item.name)}</h2>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {localizeSelectedModifiers(item, line.selectedModifiers, locale).join(
                          " · ",
                        )}
                      </p>
                    </div>
                    <p className="font-bold" dir="ltr">
                      {formatPrice(item.price * line.quantity, restaurant.currency, locale)}
                    </p>
                  </div>
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`${isArabic ? "تقليل كمية" : "Decrease quantity of"} ${localize(item.name)}`}
                      onClick={() => update(setCartQuantity(cart, key, line.quantity - 1))}
                    >
                      −
                    </Button>
                    <span className="min-w-8 text-center font-semibold" dir="ltr">
                      {line.quantity}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`${isArabic ? "زيادة كمية" : "Increase quantity of"} ${localize(item.name)}`}
                      onClick={() => update(setCartQuantity(cart, key, line.quantity + 1))}
                    >
                      +
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`${isArabic ? "حذف" : "Remove"} ${localize(item.name)}`}
                      onClick={() => update(removeFromCart(cart, key))}
                    >
                      {isArabic ? "حذف" : "Remove"}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
          <aside className="h-fit rounded-2xl border border-border bg-secondary/60 p-6">
            <h2 className="text-lg font-bold">{isArabic ? "ملخص السلة" : "Cart summary"}</h2>
            <div className="mt-5 flex justify-between text-sm">
              <span>{isArabic ? "عدد القطع" : "Items"}</span>
              <span dir="ltr">{summary.itemCount}</span>
            </div>
            <div className="mt-3 flex justify-between text-sm">
              <span>{isArabic ? "مطاعم" : "Restaurants"}</span>
              <span dir="ltr">{summary.restaurantCount}</span>
            </div>
            <div className="mt-5 border-t border-border pt-4">
              <div className="flex justify-between font-bold">
                <span>
                  {summary.hasMixedCurrencies
                    ? isArabic
                      ? "المجموع حسب العملة"
                      : "Subtotal by currency"
                    : isArabic
                      ? "المجموع التوضيحي"
                      : "Sample subtotal"}
                </span>
              </div>
              <ul className="mt-3 space-y-2 text-sm">
                {summary.totals.map((total) => (
                  <li key={total.currency} className="flex justify-between font-semibold">
                    <span dir="ltr">{total.currency}</span>
                    <span dir="ltr">{formatPrice(total.subtotal, total.currency, locale)}</span>
                  </li>
                ))}
              </ul>
              {summary.hasMixedCurrencies ? (
                <p role="note" className="mt-3 text-xs leading-6 text-muted-foreground">
                  {isArabic
                    ? "المطاعم في سلتك تستخدم عملات مختلفة. يُعرض المجموع لكل عملة على حدة ولا تُجمع العملات المختلفة معًا."
                    : "Restaurants in your cart use different currencies. Each currency has its own subtotal, and different currencies are not added together."}
                </p>
              ) : null}
            </div>
            <p className="mt-4 text-xs leading-6 text-muted-foreground">
              {isArabic
                ? "السعر توضيحي فقط. لا يوجد دفع أو تأكيد طلب حقيقي في هذه المرحلة."
                : "Prices are illustrative. Checkout and real order confirmation are not available yet."}
            </p>
            <Button className="mt-5 w-full" variant="outline" onClick={() => update(emptyCart())}>
              {isArabic ? "إفراغ السلة" : "Clear cart"}
            </Button>
          </aside>
        </div>
      )}
    </main>
  );
}
