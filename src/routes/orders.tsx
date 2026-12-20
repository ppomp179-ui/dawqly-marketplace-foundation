import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import { getCurrencyMinorUnits } from "@/lib/i18n";
import { formatCurrencyAmount } from "@/lib/money";
import { fetchCustomerOrderHistory, type CustomerOrder } from "@/lib/order-history";
import { createPageHead } from "@/lib/seo";

export const Route = createFileRoute("/orders")({
  head: () =>
    createPageHead({
      title: { ar: "طلباتي | ذوقلي", en: "My orders | DAWQLY" },
      description: {
        ar: "سجل طلباتك السابقة في ذوقلي.",
        en: "Review your recent DAWQLY orders.",
      },
    }),
  component: OrderHistoryPage,
});

function OrderHistoryPage() {
  const { locale } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setOrders([]);
    setError(null);
    if (status !== "signed-in" || !user || !authConfig || !accessToken) {
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    fetchCustomerOrderHistory(authConfig, user.id, accessToken)
      .then((result) => {
        if (active) setOrders(result);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : isArabic
              ? "تعذر تحميل سجل الطلبات."
              : "Could not load order history.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, user, authConfig, accessToken, retry, isArabic]);

  const statusLabels: Record<CustomerOrder["status"], { ar: string; en: string }> = {
    pending: { ar: "بانتظار المطعم", en: "Pending" },
    accepted: { ar: "تم قبول الطلب", en: "Accepted" },
    preparing: { ar: "قيد التحضير", en: "Preparing" },
    ready: { ar: "جاهز", en: "Ready" },
    completed: { ar: "مكتمل", en: "Completed" },
    cancelled: { ar: "ملغي", en: "Cancelled" },
  };

  return (
    <main className="container-shell min-h-[60vh] py-10 md:py-16">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{isArabic ? "حساب العميل" : "Customer account"}</p>
          <h1 className="mt-3 text-3xl font-bold text-primary md:text-5xl">
            {isArabic ? "طلباتي" : "My orders"}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
            {isArabic
              ? "يعرض هذا السجل الطلبات المرتبطة بحسابك فقط. بيانات الطلب لا تُحمّل إلا بعد تسجيل الدخول."
              : "This history shows only orders associated with your account. Orders are loaded only after sign-in."}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/restaurants">{isArabic ? "استكشف المطاعم" : "Explore restaurants"}</Link>
        </Button>
      </header>

      {status === "disabled" ? (
        <section className="mt-8 rounded-2xl border border-border bg-card p-6">
          <h2 className="font-bold">
            {isArabic ? "الحسابات غير مفعّلة" : "Accounts are not enabled"}
          </h2>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            {isArabic
              ? "تسجيل الدخول وسجل الطلبات الحقيقيان يتطلبان إعداد Supabase Auth في بيئة نشر معتمدة."
              : "Real sign-in and order history require Supabase Auth to be configured in an approved deployment."}
          </p>
        </section>
      ) : status !== "signed-in" ? (
        <section className="mt-8 rounded-2xl border border-border bg-card p-6">
          <h2 className="font-bold">{isArabic ? "سجّل الدخول أولاً" : "Sign in first"}</h2>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            {isArabic
              ? "افتح نافذة الحساب من أعلى الصفحة ثم سجّل الدخول للوصول إلى سجل طلباتك الخاص."
              : "Open the account dialog in the header and sign in to access your private order history."}
          </p>
        </section>
      ) : null}

      {status === "signed-in" && loading ? (
        <p role="status" className="mt-8 rounded-xl border border-border bg-card p-5 text-sm">
          {isArabic ? "جارٍ تحميل طلباتك..." : "Loading your orders…"}
        </p>
      ) : null}

      {status === "signed-in" && error ? (
        <section
          role="alert"
          className="mt-8 rounded-2xl border border-destructive/40 bg-destructive/5 p-6"
        >
          <p className="text-sm leading-7">{error}</p>
          <Button className="mt-4" variant="outline" onClick={() => setRetry((value) => value + 1)}>
            {isArabic ? "إعادة المحاولة" : "Try again"}
          </Button>
        </section>
      ) : null}

      {status === "signed-in" && !loading && !error && orders.length === 0 ? (
        <section className="mt-8 rounded-2xl border border-dashed border-input bg-card p-8 text-center">
          <h2 className="text-xl font-bold">{isArabic ? "لا توجد طلبات بعد" : "No orders yet"}</h2>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            {isArabic
              ? "ستظهر طلباتك هنا بعد تفعيل الطلبات الحقيقية في بيئة التشغيل."
              : "Your orders will appear here once real ordering is enabled in the live environment."}
          </p>
        </section>
      ) : null}

      {orders.length > 0 ? (
        <section className="mt-8 grid gap-4">
          {orders.map((order) => (
            <article key={order.id} className="rounded-2xl border border-border bg-card p-5 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">
                    {isArabic ? "رقم الطلب" : "Order ID"}
                  </p>
                  <p className="mt-1 font-mono text-sm" dir="ltr">
                    {order.id}
                  </p>
                  <p className="mt-3 text-sm font-semibold">{statusLabels[order.status][locale]}</p>
                </div>
                <p className="text-lg font-bold text-primary" dir="ltr">
                  {formatCurrencyAmount(
                    order.total,
                    order.currency_code,
                    getCurrencyMinorUnits(order.currency_code),
                    locale,
                  )}
                </p>
              </div>
              <div className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
                {new Intl.DateTimeFormat(locale === "ar" ? "ar-PS" : "en-PS", {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(order.created_at))}
              </div>
            </article>
          ))}
        </section>
      ) : null}
    </main>
  );
}
