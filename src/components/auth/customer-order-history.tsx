import { useCallback, useEffect, useState } from "react";
import { Clock3, PackageCheck, RefreshCw } from "lucide-react";

import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import { formatCurrencyAmount } from "@/lib/money";
import {
  fetchCustomerOrderHistory,
  isCustomerOrderHistoryEnabled,
  type CustomerOrder,
  type CustomerOrderStatus,
} from "@/lib/customer-orders";

const ORDER_HISTORY_ENABLED = isCustomerOrderHistoryEnabled({
  VITE_DAWQLY_ORDER_HISTORY_MODE: import.meta.env["VITE_DAWQLY_ORDER_HISTORY_MODE"],
});

type LoadState = "idle" | "loading" | "ready" | "error";

export function CustomerOrderHistory() {
  const { locale } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const userId = user?.id;
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [retry, setRetry] = useState(0);

  const copy = isArabic
    ? {
        title: "سجل الطلبات",
        fulfillment: "طريقة الطلب",
        delivery: "توصيل",
        dineIn: "داخل المطعم",
        served: "تم تقديم الطلب",
        loading: "جارٍ تحميل طلباتك...",
        empty: "لا توجد طلبات مرتبطة بهذا الحساب حتى الآن.",
        error: "تعذر تحميل سجل الطلبات. حاول مرة أخرى.",
        retry: "إعادة المحاولة",
        order: "طلب",
        created: "تاريخ الطلب",
        address: "عنوان التوصيل",
        items: "الوجبات",
        quantity: "الكمية",
        removedIngredients: "بدون",
        subtotal: "قيمة الوجبات",
        deliveryFee: "رسوم التوصيل",
        total: "الإجمالي",
        note: "ملاحظتك",
        pending: "قيد المراجعة",
        accepted: "تم قبول الطلب",
        preparing: "قيد التحضير",
        ready: "الطلب جاهز",
        outForDelivery: "الطلب خرج للتوصيل",
        completed: "تم التسليم",
        cancelled: "ملغي",
      }
    : {
        title: "Order history",
        fulfillment: "Order type",
        delivery: "Delivery",
        dineIn: "Dine-in",
        served: "Served",
        loading: "Loading your orders...",
        empty: "There are no orders linked to this account yet.",
        error: "Could not load order history. Try again.",
        retry: "Retry",
        order: "Order",
        created: "Placed",
        address: "Delivery address",
        items: "Items",
        quantity: "Qty",
        removedIngredients: "Without",
        subtotal: "Items subtotal",
        deliveryFee: "Delivery fee",
        total: "Total",
        note: "Your note",
        pending: "Pending review",
        accepted: "Accepted",
        preparing: "Preparing",
        ready: "Ready",
        outForDelivery: "Out for delivery",
        completed: "Delivered",
        cancelled: "Cancelled",
      };

  const statusLabel = (
    orderStatus: CustomerOrderStatus,
    fulfillmentType: "delivery" | "dine_in",
  ) => {
    if (orderStatus === "completed" && fulfillmentType === "dine_in") return copy.served;
    const labels: Record<CustomerOrderStatus, string> = {
      pending: copy.pending,
      accepted: copy.accepted,
      preparing: copy.preparing,
      ready: copy.ready,
      out_for_delivery: copy.outForDelivery,
      completed: copy.completed,
      cancelled: copy.cancelled,
    };
    return labels[orderStatus];
  };

  const loadOrders = useCallback(
    async (signal: AbortSignal) => {
      if (
        !ORDER_HISTORY_ENABLED ||
        status !== "signed-in" ||
        !userId ||
        !authConfig ||
        !accessToken
      ) {
        setOrders([]);
        setLoadState("idle");
        return;
      }

      setOrders([]);
      setLoadState("loading");
      try {
        const result = await fetchCustomerOrderHistory(
          { ...authConfig, accessToken, userId },
          { limit: 20, signal },
        );
        if (!signal.aborted) {
          setOrders(result);
          setLoadState("ready");
        }
      } catch {
        if (!signal.aborted) setLoadState("error");
      }
    },
    [accessToken, authConfig, status, userId],
  );

  useEffect(() => {
    if (!ORDER_HISTORY_ENABLED || status !== "signed-in") return;
    const controller = new AbortController();
    void loadOrders(controller.signal);
    return () => controller.abort();
  }, [loadOrders, retry, status]);

  if (!ORDER_HISTORY_ENABLED) return null;
  if (status !== "signed-in") return null;

  return (
    <section className="space-y-4 border-t border-border pt-5">
      <div className="flex items-center gap-2">
        <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
          <PackageCheck className="size-4" aria-hidden="true" />
        </span>
        <h3 className="text-base font-bold text-primary">{copy.title}</h3>
        {loadState === "ready" ? (
          <span className="ms-auto text-xs text-muted-foreground" dir="ltr">
            {orders.length}
          </span>
        ) : null}
      </div>

      {loadState === "loading" || loadState === "idle" ? (
        <p role="status" className="rounded-xl border border-border bg-secondary/40 p-4 text-sm">
          {copy.loading}
        </p>
      ) : null}

      {loadState === "error" ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4"
        >
          <p className="text-sm text-destructive">{copy.error}</p>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold"
            onClick={() => setRetry((value) => value + 1)}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {copy.retry}
          </button>
        </div>
      ) : null}

      {loadState === "ready" && orders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input bg-secondary/30 p-5 text-center text-sm text-muted-foreground">
          {copy.empty}
        </p>
      ) : null}

      {loadState === "ready" && orders.length > 0 ? (
        <div className="space-y-3">
          {orders.map((order) => {
            const formattedDate = new Date(order.created_at).toLocaleString(
              isArabic ? "ar-PS" : "en-PS",
              { dateStyle: "medium", timeStyle: "short" },
            );
            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-2xl border border-border bg-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/35 p-4">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {copy.order} <span dir="ltr">#{order.id.slice(0, 8).toUpperCase()}</span>
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock3 className="size-3.5" aria-hidden="true" />
                      <span>{copy.created}:</span>
                      <time dateTime={order.created_at}>{formattedDate}</time>
                    </p>
                  </div>
                  <span
                    className={
                      order.status === "cancelled"
                        ? "rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive"
                        : order.status === "completed"
                          ? "rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground"
                          : "rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-foreground"
                    }
                  >
                    {statusLabel(order.status, order.fulfillment_type)}
                  </span>
                </div>

                <div className="space-y-4 p-4">
                  <div className="rounded-lg bg-secondary/40 p-3">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {copy.fulfillment}
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {order.fulfillment_type === "dine_in" ? copy.dineIn : copy.delivery}
                    </p>
                  </div>
                  {order.fulfillment_type === "delivery" ? (
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground">{copy.address}</p>
                      <p className="mt-1 text-sm leading-6 text-foreground">
                        {order.delivery_address}
                      </p>
                    </div>
                  ) : null}

                  <div className="border-t border-border pt-3">
                    <p className="mb-2 text-xs font-semibold text-muted-foreground">{copy.items}</p>
                    <div className="space-y-3">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">
                              {isArabic ? item.item_name_ar : item.item_name_en}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {copy.quantity}: <b dir="ltr">{item.quantity}</b>
                            </p>
                            {item.selected_options.length > 0 ? (
                              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                {item.selected_options
                                  .map((option) => (isArabic ? option.name_ar : option.name_en))
                                  .join("، ")}
                              </p>
                            ) : null}
                            {item.removed_ingredients.length > 0 ? (
                              <p className="mt-1 text-xs leading-5 text-amber-700">
                                <b>{copy.removedIngredients}:</b>{" "}
                                {item.removed_ingredients
                                  .map((ingredient) =>
                                    isArabic ? ingredient.name_ar : ingredient.name_en,
                                  )
                                  .join("، ")}
                              </p>
                            ) : null}
                          </div>
                          <b className="shrink-0 text-sm" dir="ltr">
                            {formatCurrencyAmount(
                              item.line_total,
                              order.currency_code,
                              order.currency_minor_units,
                              locale,
                            )}
                          </b>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-border pt-3 text-sm">
                    <div className="flex justify-between gap-3 text-muted-foreground">
                      <span>{copy.subtotal}</span>
                      <span dir="ltr">
                        {formatCurrencyAmount(
                          order.subtotal,
                          order.currency_code,
                          order.currency_minor_units,
                          locale,
                        )}
                      </span>
                    </div>
                    {order.fulfillment_type === "delivery" ? (
                      <div className="flex justify-between gap-3 text-muted-foreground">
                        <span>{copy.deliveryFee}</span>
                        <span dir="ltr">
                          {formatCurrencyAmount(
                            order.delivery_fee,
                            order.currency_code,
                            order.currency_minor_units,
                            locale,
                          )}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex justify-between gap-3 border-t border-border pt-2 font-bold text-primary">
                      <span>{copy.total}</span>
                      <span dir="ltr">
                        {formatCurrencyAmount(
                          order.total,
                          order.currency_code,
                          order.currency_minor_units,
                          locale,
                        )}
                      </span>
                    </div>
                  </div>

                  {order.customer_note ? (
                    <p className="rounded-lg bg-secondary/60 p-3 text-xs leading-6 text-muted-foreground">
                      <b>{copy.note}:</b> {order.customer_note}
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
