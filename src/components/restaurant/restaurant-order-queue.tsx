import { useCallback, useEffect, useState } from "react";
import { Clock3, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { RestaurantOrderAuditLog } from "@/components/restaurant/restaurant-order-audit-log";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import { formatCurrencyAmount } from "@/lib/money";
import {
  fetchRestaurantOrders,
  isRestaurantOrdersEnabled,
  transitionRestaurantOrder,
  type RestaurantOrder,
  type RestaurantOrderStatus,
} from "@/lib/restaurant-orders";
import type { WorkspaceRestaurant } from "@/lib/restaurant-workspace";

const ORDER_QUEUE_ENABLED = isRestaurantOrdersEnabled({
  VITE_DAWQLY_RESTAURANT_ORDERS_MODE: import.meta.env["VITE_DAWQLY_RESTAURANT_ORDERS_MODE"],
});

type Props = {
  restaurant: WorkspaceRestaurant;
};

type Feedback = { kind: "error" | "success"; message: string } | null;

export function RestaurantOrderQueue({ restaurant }: Props) {
  const { locale } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const userId = user?.id;
  const canManageOrders = restaurant.role === "owner" || restaurant.role === "manager";
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [auditRefreshSignal, setAuditRefreshSignal] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const copy = isArabic
    ? {
        title: "طلبات المطعم",
        fulfillment: "طريقة الطلب",
        deliveryType: "توصيل",
        dineInType: "داخل المطعم",
        serve: "تأكيد تقديم الطلب",
        served: "تم تقديم الطلب",
        subtitle: "تابع الطلبات وغيّر حالتها وفق دورة التشغيل المعتمدة.",
        disabledTitle: "تشغيل الطلبات غير مفعّل",
        disabledText:
          "تحتاج هذه الشاشة إلى نشر مخطط الطلبات والتحقق منه في بيئة اختبار مستضافة قبل تفعيلها. لا يتم إنشاء طلبات أو تغيير حالاتها في وضع العرض الحالي.",
        signIn: "سجّل الدخول بحساب عضو المطعم لعرض الطلبات.",
        loading: "جارٍ تحميل الطلبات...",
        retry: "إعادة المحاولة",
        refresh: "تحديث",
        error: "تعذر تحميل الطلبات أو تحديث حالتها. تحقق من الجلسة والصلاحيات.",
        empty: "لا توجد طلبات لهذا المطعم حالياً.",
        order: "طلب",
        placed: "تاريخ الطلب",
        customer: "العميل",
        phone: "الهاتف",
        address: "عنوان التوصيل",
        items: "الوجبات",
        quantity: "الكمية",
        removedIngredients: "بدون",
        subtotal: "قيمة الوجبات",
        delivery: "التوصيل",
        total: "الإجمالي",
        note: "ملاحظة العميل",
        pending: "قيد المراجعة",
        accepted: "تم القبول",
        preparing: "قيد التحضير",
        ready: "جاهز",
        outForDelivery: "خرج للتوصيل",
        completed: "مكتمل",
        cancelled: "ملغي",
        accept: "قبول الطلب",
        start: "بدء التحضير",
        markReady: "تحديد كجاهز",
        startDelivery: "بدء التوصيل",
        complete: "تأكيد التسليم",
        cancel: "إلغاء الطلب",
        saving: "جارٍ تحديث الحالة...",
        readOnly: "يمكن للمالك والمدير فقط تغيير حالة الطلب. يمكنك مراجعة الطلبات بصلاحية المحرر.",
      }
    : {
        title: "Restaurant orders",
        fulfillment: "Fulfillment",
        deliveryType: "Delivery",
        dineInType: "Dine-in",
        serve: "Mark served",
        served: "Served",
        subtitle: "Review incoming orders and advance them through the approved workflow.",
        disabledTitle: "Order operations are disabled",
        disabledText:
          "This screen requires the order schema to be deployed and verified in hosted Staging before activation. No orders are created or changed in the current preview mode.",
        signIn: "Sign in with a restaurant member account to view orders.",
        loading: "Loading orders...",
        retry: "Retry",
        refresh: "Refresh",
        error: "Could not load orders or update their status. Check the session and permissions.",
        empty: "There are no orders for this restaurant yet.",
        order: "Order",
        placed: "Placed",
        customer: "Customer",
        phone: "Phone",
        address: "Delivery address",
        items: "Items",
        quantity: "Qty",
        removedIngredients: "Without",
        subtotal: "Items subtotal",
        delivery: "Delivery",
        total: "Total",
        note: "Customer note",
        pending: "Pending review",
        accepted: "Accepted",
        preparing: "Preparing",
        ready: "Ready",
        outForDelivery: "Out for delivery",
        completed: "Delivered",
        cancelled: "Cancelled",
        accept: "Accept order",
        start: "Start preparing",
        markReady: "Mark ready",
        startDelivery: "Start delivery",
        complete: "Confirm delivery",
        cancel: "Cancel order",
        saving: "Updating order status...",
        readOnly: "Only owners and managers can change order status. Editors can review orders.",
      };

  const statusLabel = (
    orderStatus: RestaurantOrderStatus,
    fulfillmentType: "delivery" | "dine_in",
  ) => {
    if (orderStatus === "completed" && fulfillmentType === "dine_in") return copy.served;
    const labels: Record<RestaurantOrderStatus, string> = {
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
        !ORDER_QUEUE_ENABLED ||
        status !== "signed-in" ||
        !userId ||
        !authConfig ||
        !accessToken
      ) {
        setOrders([]);
        setLoading(false);
        return;
      }
      setOrders([]);
      setLoading(true);
      setFeedback(null);
      try {
        const result = await fetchRestaurantOrders(
          { ...authConfig, accessToken, userId },
          restaurant.id,
          { limit: 50, signal },
        );
        if (!signal.aborted) setOrders(result);
      } catch {
        if (!signal.aborted) setFeedback({ kind: "error", message: copy.error });
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [accessToken, authConfig, copy.error, restaurant.id, status, userId],
  );

  useEffect(() => {
    if (!ORDER_QUEUE_ENABLED || status !== "signed-in") {
      setOrders([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadOrders(controller.signal);
    return () => controller.abort();
  }, [loadOrders, retry, status]);

  async function advanceOrder(order: RestaurantOrder, nextStatus: RestaurantOrderStatus) {
    if (!canManageOrders || !authConfig || !accessToken || !userId || busyOrderId) return;
    setBusyOrderId(order.id);
    setFeedback(null);
    try {
      await transitionRestaurantOrder(
        { ...authConfig, accessToken, userId },
        order.id,
        order.status,
        nextStatus,
        undefined,
        order.fulfillment_type,
      );
      setAuditRefreshSignal((value) => value + 1);
      const refreshed = await fetchRestaurantOrders(
        { ...authConfig, accessToken, userId },
        restaurant.id,
        { limit: 50 },
      );
      setOrders(refreshed);
      setFeedback({
        kind: "success",
        message: isArabic ? "تم تحديث حالة الطلب." : "Order status updated.",
      });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setBusyOrderId(null);
    }
  }

  function transitionButtons(order: RestaurantOrder) {
    const actions: Partial<Record<RestaurantOrderStatus, Array<[RestaurantOrderStatus, string]>>> =
      {
        pending: [
          ["accepted", copy.accept],
          ["cancelled", copy.cancel],
        ],
        accepted: [
          ["preparing", copy.start],
          ["cancelled", copy.cancel],
        ],
        preparing: [
          ["ready", copy.markReady],
          ["cancelled", copy.cancel],
        ],
        ready:
          order.fulfillment_type === "dine_in"
            ? [["completed", copy.serve]]
            : [["out_for_delivery", copy.startDelivery]],
        out_for_delivery: [["completed", copy.complete]],
      };
    return actions[order.status] ?? [];
  }

  const branchName = (branchId: string) => {
    const branch = restaurant.branches.find((item) => item.id === branchId);
    return branch ? (isArabic ? branch.name_ar : branch.name_en) : branchId.slice(0, 8);
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-primary">{copy.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{copy.subtitle}</p>
        </div>
        {ORDER_QUEUE_ENABLED && status === "signed-in" ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setRetry((value) => value + 1);
              setAuditRefreshSignal((value) => value + 1);
            }}
            disabled={loading || busyOrderId !== null}
          >
            <RefreshCw aria-hidden="true" /> {copy.refresh}
          </Button>
        ) : null}
      </div>

      {!ORDER_QUEUE_ENABLED ? (
        <div className="mt-4 rounded-xl border border-dashed border-input bg-secondary/30 p-4">
          <p className="font-semibold">{copy.disabledTitle}</p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.disabledText}</p>
        </div>
      ) : status !== "signed-in" ? (
        <p className="mt-4 rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">
          {copy.signIn}
        </p>
      ) : null}

      {feedback ? (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "error"
              ? "mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
              : "mt-4 rounded-lg border border-border bg-secondary/40 p-3 text-sm"
          }
        >
          {feedback.message}
        </p>
      ) : null}

      {ORDER_QUEUE_ENABLED && status === "signed-in" && loading ? (
        <p role="status" className="mt-4 rounded-xl bg-secondary/40 p-4 text-sm">
          {copy.loading}
        </p>
      ) : null}

      {ORDER_QUEUE_ENABLED &&
      status === "signed-in" &&
      !loading &&
      orders.length === 0 &&
      feedback?.kind !== "error" ? (
        <p className="mt-4 rounded-xl border border-dashed border-input bg-secondary/30 p-5 text-center text-sm text-muted-foreground">
          {copy.empty}
        </p>
      ) : null}

      {ORDER_QUEUE_ENABLED && status === "signed-in" && orders.length > 0 ? (
        <div className="mt-5 space-y-3">
          {orders.map((order) => {
            const date = new Date(order.created_at).toLocaleString(isArabic ? "ar-PS" : "en-PS", {
              dateStyle: "medium",
              timeStyle: "short",
            });
            const actions = transitionButtons(order);
            return (
              <article key={order.id} className="overflow-hidden rounded-xl border border-border">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/35 p-4">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {copy.order} <span dir="ltr">#{order.id.slice(0, 8).toUpperCase()}</span>
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock3 className="size-3.5" aria-hidden="true" />
                      <span>{copy.placed}:</span>
                      <time dateTime={order.created_at}>{date}</time>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {branchName(order.branch_id)}
                    </p>
                  </div>
                  <span
                    className={
                      order.status === "cancelled"
                        ? "rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive"
                        : order.status === "completed"
                          ? "rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold"
                          : "rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-foreground"
                    }
                  >
                    {statusLabel(order.status, order.fulfillment_type)}
                  </span>
                </div>

                <div className="grid gap-4 p-4 md:grid-cols-2">
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground">{copy.customer}</p>
                      <p className="mt-1 text-sm font-semibold">{order.customer_name}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground">{copy.phone}</p>
                      <p className="mt-1 text-sm" dir="ltr">
                        {order.customer_phone}
                      </p>
                    </div>
                    <div className="rounded-lg bg-secondary/50 p-3">
                      <p className="text-xs font-semibold text-muted-foreground">
                        {copy.fulfillment}
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {order.fulfillment_type === "dine_in" ? copy.dineInType : copy.deliveryType}
                      </p>
                    </div>
                    {order.fulfillment_type === "delivery" ? (
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground">
                          {copy.address}
                        </p>
                        <p className="mt-1 text-sm leading-6">{order.delivery_address}</p>
                      </div>
                    ) : null}
                    {order.customer_note ? (
                      <p className="rounded-lg bg-secondary/50 p-3 text-xs leading-6">
                        <b>{copy.note}:</b> {order.customer_note}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-muted-foreground">{copy.items}</p>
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
                          <span>{copy.delivery}</span>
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
                  </div>
                </div>

                {canManageOrders && actions.length > 0 ? (
                  <div className="flex flex-wrap gap-2 border-t border-border bg-secondary/20 p-4">
                    {actions.map(([nextStatus, label]) => (
                      <Button
                        key={nextStatus}
                        size="sm"
                        variant={nextStatus === "cancelled" ? "outline" : "default"}
                        onClick={() => void advanceOrder(order, nextStatus)}
                        disabled={busyOrderId !== null}
                      >
                        {busyOrderId === order.id ? copy.saving : label}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}

      {ORDER_QUEUE_ENABLED && status === "signed-in" && canManageOrders ? (
        <RestaurantOrderAuditLog restaurant={restaurant} refreshSignal={auditRefreshSignal} />
      ) : null}

      {ORDER_QUEUE_ENABLED && status === "signed-in" && !canManageOrders ? (
        <p className="mt-4 text-xs leading-6 text-muted-foreground">{copy.readOnly}</p>
      ) : null}
    </section>
  );
}
