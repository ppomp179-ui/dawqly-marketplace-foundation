import { useEffect, useState } from "react";
import { Clock3, RefreshCw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import {
  fetchRestaurantOrderAuditEvents,
  type RestaurantAuditedOrderStatus,
  type RestaurantOrderAuditEvent,
} from "@/lib/restaurant-order-audit";
import type { WorkspaceRestaurant } from "@/lib/restaurant-workspace";

type Props = {
  restaurant: WorkspaceRestaurant;
  refreshSignal?: number;
};

export function RestaurantOrderAuditLog({ restaurant, refreshSignal = 0 }: Props) {
  const { locale } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const userId = user?.id;
  const [events, setEvents] = useState<RestaurantOrderAuditEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);

  const copy = isArabic
    ? {
        title: "سجل تغييرات حالة الطلبات",
        description: "آخر التغييرات المحفوظة مع المستخدم والحالة السابقة والجديدة.",
        refresh: "تحديث السجل",
        loading: "جارٍ تحميل سجل التغييرات...",
        error: "تعذر تحميل سجل التغييرات. تحقق من الصلاحيات والاتصال.",
        empty: "لا توجد تغييرات مسجلة على حالات الطلبات بعد.",
        order: "الطلب",
        actor: "المنفّذ",
        system: "النظام",
        transition: "تغيير الحالة",
        at: "وقت التغيير",
        statuses: {
          pending: "قيد المراجعة",
          accepted: "مقبول",
          preparing: "قيد التحضير",
          ready: "جاهز",
          out_for_delivery: "خرج للتوصيل",
          completed: "تم التسليم",
          cancelled: "ملغي",
        },
      }
    : {
        title: "Order status audit history",
        description: "Recent changes with the actor and previous/next status.",
        refresh: "Refresh history",
        loading: "Loading order status history...",
        error: "Could not load audit history. Check the connection and permissions.",
        empty: "No order status changes have been recorded yet.",
        order: "Order",
        actor: "Changed by",
        system: "System",
        transition: "Status transition",
        at: "Changed at",
        statuses: {
          pending: "Pending review",
          accepted: "Accepted",
          preparing: "Preparing",
          ready: "Ready",
          out_for_delivery: "Out for delivery",
          completed: "Delivered",
          cancelled: "Cancelled",
        },
      };

  useEffect(() => {
    if (status !== "signed-in" || !userId || !authConfig || !accessToken) {
      setEvents([]);
      setLoading(false);
      setError(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(false);
    void fetchRestaurantOrderAuditEvents({ ...authConfig, accessToken, userId }, restaurant.id, {
      limit: 50,
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) setEvents(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [accessToken, authConfig, refreshSignal, restaurant.id, retry, status, userId]);

  function statusLabel(value: RestaurantAuditedOrderStatus): string {
    return copy.statuses[value];
  }

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
            <h3 className="text-base font-bold text-primary">{copy.title}</h3>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{copy.description}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setRetry((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw aria-hidden="true" /> {copy.refresh}
        </Button>
      </div>

      {loading ? (
        <p
          role="status"
          className="mt-4 rounded-lg bg-secondary/40 p-3 text-sm text-muted-foreground"
        >
          {copy.loading}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {copy.error}
        </p>
      ) : null}

      {!loading && !error && events.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-input bg-secondary/20 p-4 text-center text-sm text-muted-foreground">
          {copy.empty}
        </p>
      ) : null}

      {!loading && !error && events.length > 0 ? (
        <ol className="mt-4 space-y-3">
          {events.map((event) => {
            const date = new Date(event.occurred_at).toLocaleString(isArabic ? "ar-PS" : "en-PS", {
              dateStyle: "medium",
              timeStyle: "short",
            });
            const actor = event.actor_user_id
              ? event.actor_user_id.slice(0, 8).toUpperCase()
              : copy.system;
            return (
              <li key={event.id} className="rounded-xl border border-border bg-background p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {copy.order} <span dir="ltr">#{event.entity_id.slice(0, 8).toUpperCase()}</span>
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock3 className="size-3.5" aria-hidden="true" />
                    <span>{copy.at}:</span>
                    <time dateTime={event.occurred_at}>{date}</time>
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-md bg-secondary px-2.5 py-1.5 font-medium">
                    {statusLabel(event.previous_status)}
                  </span>
                  <span aria-hidden="true" className="text-muted-foreground">
                    →
                  </span>
                  <span className="rounded-md bg-accent-soft px-2.5 py-1.5 font-semibold text-accent-foreground">
                    {statusLabel(event.new_status)}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {copy.actor}: <b dir="ltr">{actor}</b>
                </p>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
