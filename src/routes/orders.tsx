import { createFileRoute, Link } from "@tanstack/react-router";

import { CustomerOrderHistory } from "@/components/auth/customer-order-history";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import { isCustomerOrderHistoryEnabled } from "@/lib/customer-orders";
import { createPageHead } from "@/lib/seo";

const ORDER_HISTORY_ENABLED = isCustomerOrderHistoryEnabled({
  VITE_DAWQLY_ORDER_HISTORY_MODE: import.meta.env["VITE_DAWQLY_ORDER_HISTORY_MODE"],
});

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
  const { status } = useAuth();
  const isArabic = locale === "ar";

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
              : "This history shows only orders associated with your account. Orders load only after sign-in."}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/restaurants">{isArabic ? "استكشف المطاعم" : "Explore restaurants"}</Link>
        </Button>
      </header>

      {!ORDER_HISTORY_ENABLED ? (
        <section className="mt-8 rounded-2xl border border-border bg-card p-6">
          <h2 className="font-bold">
            {isArabic ? "سجل الطلبات غير مفعّل حالياً" : "Order history is not enabled yet"}
          </h2>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            {isArabic
              ? "هذه الميزة تتطلب نشر مخطط الطلبات والتحقق منه على بيئة اختبار مستضافة قبل تفعيلها."
              : "This feature requires the order schema to be deployed and verified on hosted Staging before activation."}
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
      ) : (
        <div className="mt-8">
          <CustomerOrderHistory />
        </div>
      )}
    </main>
  );
}
