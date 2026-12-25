import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { AccountDialog } from "@/components/auth/account-dialog";
import { TurnstileCaptcha } from "@/components/auth/turnstile-captcha";
import { Button } from "@/components/ui/button";
import {
  ManualTransferMethodSelector,
  ManualTransferPaymentConfirmation,
} from "@/components/marketplace/manual-transfer-payment-panel";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import {
  fetchCustomerAddresses,
  type CustomerAccountConfig,
  type CustomerAddress,
} from "@/lib/customer-account";
import {
  CheckoutError,
  isLiveCheckoutEnabled,
  submitCheckout,
  type CheckoutPayload,
} from "@/lib/checkout-rpc";
import {
  LIVE_CART_STORAGE_KEY,
  getLiveCartLineKey,
  readLiveCart,
  setLiveCartQuantity,
  type LiveCartDraft,
} from "@/lib/live-cart";
import { isCustomerOrderHistoryEnabled } from "@/lib/customer-orders";
import {
  clearPendingCheckoutRequestKey,
  getOrCreateCheckoutRequestKey,
} from "@/lib/checkout-idempotency";
import {
  fetchVerifiedRestaurantPaymentMethods,
  isManualTransferPaymentsEnabled,
  type RestaurantPaymentMethod,
} from "@/lib/manual-transfer-payments";
import { isGuestCheckoutEnabled } from "@/lib/auth-client";
import { isLiveCatalogEnabled } from "@/lib/catalog-mode";
import { formatCurrencyAmount } from "@/lib/money";
import {
  fetchPublishedRestaurantBySlug,
  fetchPublishedRestaurantCatalog,
  type PublicMenuItem,
  type PublicRestaurantCatalog,
  type PublicRestaurantRecord,
} from "@/lib/supabase-public";

const ORDER_HISTORY_ENABLED = isCustomerOrderHistoryEnabled({
  VITE_DAWQLY_ORDER_HISTORY_MODE: import.meta.env["VITE_DAWQLY_ORDER_HISTORY_MODE"],
});
const CHECKOUT_ENABLED =
  import.meta.env["VITE_DAWQLY_AUTH_MODE"]?.trim().toLowerCase() === "live" &&
  isLiveCheckoutEnabled({
    VITE_DAWQLY_LIVE_CHECKOUT: import.meta.env["VITE_DAWQLY_LIVE_CHECKOUT"],
    VITE_SUPABASE_URL: import.meta.env["VITE_SUPABASE_URL"],
    VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    VITE_SUPABASE_ANON_KEY: import.meta.env["VITE_SUPABASE_ANON_KEY"],
  });

const MANUAL_TRANSFER_ENABLED =
  CHECKOUT_ENABLED &&
  isManualTransferPaymentsEnabled({
    VITE_DAWQLY_MANUAL_TRANSFER_MODE: import.meta.env["VITE_DAWQLY_MANUAL_TRANSFER_MODE"],
    VITE_DAWQLY_AUTH_MODE: import.meta.env["VITE_DAWQLY_AUTH_MODE"],
    VITE_SUPABASE_URL: import.meta.env["VITE_SUPABASE_URL"],
    VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    VITE_SUPABASE_ANON_KEY: import.meta.env["VITE_SUPABASE_ANON_KEY"],
  });

const TURNSTILE_SITE_KEY = import.meta.env["VITE_DAWQLY_TURNSTILE_SITE_KEY"]?.trim() ?? "";
const GUEST_CHECKOUT_ENABLED =
  CHECKOUT_ENABLED &&
  isGuestCheckoutEnabled({
    VITE_DAWQLY_GUEST_CHECKOUT: import.meta.env["VITE_DAWQLY_GUEST_CHECKOUT"],
    VITE_DAWQLY_TURNSTILE_SITE_KEY: TURNSTILE_SITE_KEY,
  });

type LoadedCart = {
  restaurant: PublicRestaurantRecord;
  catalog: PublicRestaurantCatalog;
};

type CheckoutFields = {
  name: string;
  phone: string;
  city: string;
  addressLine: string;
  details: string;
  note: string;
};

const EMPTY_FIELDS: CheckoutFields = {
  name: "",
  phone: "",
  city: "",
  addressLine: "",
  details: "",
  note: "",
};

function customerAccountConfig(
  authConfig: { url: string; publishableKey: string } | null,
  accessToken: string | null,
  userId: string | undefined,
): CustomerAccountConfig | null {
  if (!authConfig || !accessToken || !userId) return null;
  return { ...authConfig, accessToken, userId };
}

function addressText(fields: CheckoutFields): string {
  return [fields.city.trim(), fields.addressLine.trim(), fields.details.trim()]
    .filter(Boolean)
    .join("، ");
}

function isCheckoutItemValid(
  item: PublicMenuItem,
  selectedIds: string[],
  removedIngredientIds: string[] = [],
): boolean {
  if (!item.is_available) return false;
  const availableOptionIds = new Set(
    item.modifier_groups.flatMap((assignment) =>
      assignment.group.options.filter((option) => option.is_available).map((option) => option.id),
    ),
  );
  if (selectedIds.some((id) => !availableOptionIds.has(id))) return false;
  const removableIngredientIds = new Set(
    item.ingredients.filter((entry) => entry.is_removable).map((entry) => entry.ingredient.id),
  );
  if (removedIngredientIds.some((id) => !removableIngredientIds.has(id))) return false;
  if (new Set(removedIngredientIds).size !== removedIngredientIds.length) return false;
  return item.modifier_groups.every((assignment) => {
    const count = assignment.group.options.filter(
      (option) => option.is_available && selectedIds.includes(option.id),
    ).length;
    return count >= assignment.group.min_selections && count <= assignment.group.max_selections;
  });
}

function LocalizedField({
  id,
  label,
  value,
  onChange,
  required = false,
  maxLength,
  type = "text",
  dir,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  maxLength?: number;
  type?: string;
  dir?: "ltr" | "rtl";
}) {
  return (
    <label htmlFor={id} className="block space-y-2 text-sm font-semibold">
      <span>{label}</span>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        maxLength={maxLength}
        dir={dir}
        autoComplete="off"
        className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-normal outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
      />
    </label>
  );
}

export function LiveCartCheckout() {
  const { locale, locationId } = useLocale();
  const { status, user, authConfig, accessToken, signInAnonymously } = useAuth();
  const isArabic = locale === "ar";
  const [draft, setDraft] = useState<LiveCartDraft | null>(null);
  const [cartLoaded, setCartLoaded] = useState(false);
  const [catalog, setCatalog] = useState<LoadedCart | null>(null);
  const [catalogState, setCatalogState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addressState, setAddressState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [selectedAddressId, setSelectedAddressId] = useState("manual");
  const [branchId, setBranchId] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<"delivery" | "dine_in">("delivery");
  const [zoneId, setZoneId] = useState("");
  const [fields, setFields] = useState<CheckoutFields>(EMPTY_FIELDS);
  const [submitting, setSubmitting] = useState(false);
  const [guestPending, setGuestPending] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [confirmedPaymentMethod, setConfirmedPaymentMethod] =
    useState<RestaurantPaymentMethod | null>(null);
  const [confirmedCurrencyMinorUnits, setConfirmedCurrencyMinorUnits] = useState(2);
  const [paymentMethods, setPaymentMethods] = useState<RestaurantPaymentMethod[]>([]);
  const [paymentMethodsState, setPaymentMethodsState] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState("");
  const requestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  const copy = isArabic
    ? {
        title: "سلة الطلب",
        disabled:
          "إرسال الطلبات الحقيقية غير مفعّل بعد. تبقى هذه الصفحة للعرض إلى أن تجتاز بيئة الاختبار ومراجعة قاعدة البيانات بوابات الإطلاق.",
        loading: "جارٍ تحميل بيانات المطعم...",
        loadError: "تعذر تحميل بيانات المطعم. أعد المحاولة بعد التحقق من الاتصال.",
        empty: "لا توجد أصناف في سلة الطلب.",
        browse: "العودة إلى المطاعم",
        items: "الأصناف",
        increase: "زيادة الكمية",
        decrease: "تقليل الكمية",
        remove: "حذف",
        clear: "إفراغ السلة",
        branch: "فرع المطعم",
        fulfillment: "طريقة استلام الطلب",
        deliveryType: "توصيل إلى العنوان",
        dineInType: "تناول الطعام داخل المطعم",
        dineInUnavailable: "هذا الفرع لا يستقبل طلبات داخل المطعم.",
        zone: "منطقة التوصيل",
        name: "اسم المستلم",
        phone: "رقم الهاتف",
        city: "المدينة أو المنطقة",
        address: "العنوان بالتفصيل",
        details: "علامة مميزة (اختياري)",
        note: "ملاحظة للمطعم (اختياري)",
        savedAddress: "استخدم عنوانًا محفوظًا",
        manualAddress: "إدخال عنوان جديد",
        addressLoading: "جارٍ تحميل عناوينك المحفوظة...",
        addressError: "تعذر تحميل العناوين المحفوظة. يمكنك إدخال العنوان يدويًا.",
        noBranches: "لا توجد فروع منشورة تستقبل الطلبات.",
        noZones: "لا توجد مناطق توصيل منشورة لهذا الفرع.",
        minOrder: "الحد الأدنى للطلب",
        fee: "رسوم التوصيل",
        minimumHint: "سيُتحقق الخادم من الحد الأدنى والأسعار عند إرسال الطلب.",
        signIn: "سجّل الدخول أو تابع كضيف لإرسال الطلب.",
        guestIntro: "يمكنك إرسال طلب دون إنشاء حساب باستخدام جلسة ضيف مؤقتة.",
        guestContinue: "المتابعة كضيف",
        guestPending: "جارٍ إنشاء جلسة الضيف...",
        guestCaptchaRequired: "أكمل اختبار الحماية أولًا.",
        guestWarning:
          "احتفظ بجلسة هذا المتصفح لمتابعة طلبك. تسجيل الخروج أو مسح بيانات المتصفح يفقدك الوصول إلى طلبات الضيف.",
        guestError: "تعذر إنشاء جلسة الضيف. أعد اختبار الحماية وحاول مجددًا.",
        guestCaptchaLoadError: "تعذر تحميل اختبار الحماية. حدّث الصفحة أو حاول لاحقًا.",
        accountDisabled: "خدمة الحسابات غير مهيأة؛ لا يمكن إرسال طلب مرتبط بعميل.",
        submit: "إرسال الطلب",
        submitting: "جارٍ إرسال الطلب...",
        authRequired: "يجب تسجيل الدخول قبل إرسال الطلب.",
        invalidCart:
          "تحتوي السلة على صنف غير متاح أو خيارات لم تعد صالحة. أعد اختيارها من قائمة المطعم.",
        invalidFields: "أكمل الاسم والهاتف والمدينة والعنوان بشكل صحيح.",
        invalidBranch: "اختر فرعًا ومنطقة توصيل صالحة.",
        success: "تم تسجيل الطلب لدى الخادم. احتفظ برقم الطلب التالي.",
        dineInSuccess: "تم تسجيل طلبك داخل المطعم دون رسوم توصيل.",
        orderNumber: "رقم الطلب",
        orderNote:
          "هذه تأكيد عملية تسجيل الطلب فقط؛ الدفع الإلكتروني وتتبع المندوب غير متاحين في هذه المرحلة.",
        retry:
          "يمكنك إعادة المحاولة بنفس البيانات؛ تستخدم إعادة المحاولة المفتاح نفسه لمنع إنشاء طلب مكرر.",
        serverPricing:
          "الأسعار والرسوم النهائية يحسبها الخادم؛ لا تُرسل السلة أي إجماليات من المتصفح.",
      }
    : {
        title: "Your order cart",
        disabled:
          "Live order submission is not enabled yet. This page remains a preview until Staging and database security gates are completed.",
        loading: "Loading restaurant details...",
        loadError: "Could not load restaurant details. Check your connection and retry.",
        empty: "Your order cart is empty.",
        browse: "Back to restaurants",
        items: "Items",
        increase: "Increase quantity",
        decrease: "Decrease quantity",
        remove: "Remove",
        clear: "Clear cart",
        branch: "Restaurant branch",
        fulfillment: "Order fulfillment",
        deliveryType: "Delivery to address",
        dineInType: "Dine in at the restaurant",
        dineInUnavailable: "This branch does not accept dine-in orders.",
        zone: "Delivery zone",
        name: "Recipient name",
        phone: "Phone number",
        city: "City or area",
        address: "Full delivery address",
        details: "Landmark (optional)",
        note: "Note for the restaurant (optional)",
        savedAddress: "Use a saved address",
        manualAddress: "Enter a new address",
        addressLoading: "Loading saved addresses...",
        addressError: "Saved addresses could not be loaded. You can enter the address manually.",
        noBranches: "There are no published branches accepting orders.",
        noZones: "No delivery zones are published for this branch.",
        minOrder: "Minimum order",
        fee: "Delivery fee",
        minimumHint: "The server validates the minimum and all prices when the order is submitted.",
        signIn: "Sign in or continue as a guest to submit your order.",
        guestIntro: "Place an order without creating an account using a temporary guest session.",
        guestContinue: "Continue as guest",
        guestPending: "Creating guest session...",
        guestCaptchaRequired: "Complete the security check first.",
        guestWarning:
          "Keep this browser session to access your guest orders. Signing out or clearing browser data removes access to this guest session.",
        guestError:
          "Could not create a guest session. Complete the security check again and retry.",
        guestCaptchaLoadError:
          "The security check could not load. Refresh the page or retry later.",
        accountDisabled:
          "Customer accounts are not configured; an account-linked order cannot be submitted.",
        submit: "Submit order",
        submitting: "Submitting order...",
        authRequired: "You must sign in before submitting this order.",
        invalidCart:
          "The cart contains an unavailable item or an option that is no longer valid. Re-select it from the restaurant menu.",
        invalidFields: "Enter a valid name, phone, city and delivery address.",
        invalidBranch: "Choose a valid branch and delivery zone.",
        success: "The server accepted your order. Keep the order reference below.",
        dineInSuccess: "Your dine-in order was registered without delivery fees.",
        orderNumber: "Order reference",
        orderNote:
          "This confirms order registration only. Online payment and courier tracking are not available in this phase.",
        retry:
          "You can retry the same details; safe retries reuse the same key to prevent duplicate orders.",
        serverPricing:
          "The server calculates final prices and fees; the browser never sends cart totals.",
      };

  const selectedBranch = catalog?.catalog.branches.find((branch) => branch.id === branchId) ?? null;
  const zones = useMemo(
    () => catalog?.catalog.deliveryZones.filter((zone) => zone.branch_id === branchId) ?? [],
    [branchId, catalog],
  );
  const selectedZone = zones.find((zone) => zone.id === zoneId) ?? null;
  const selectedPaymentMethod = useMemo(
    () => paymentMethods.find((method) => method.id === selectedPaymentMethodId) ?? null,
    [paymentMethods, selectedPaymentMethodId],
  );
  const accountConfig = useMemo(
    () => customerAccountConfig(authConfig, accessToken, user?.id),
    [accessToken, authConfig, user?.id],
  );

  useEffect(() => {
    let stored: LiveCartDraft | null = null;
    try {
      stored = readLiveCart(window.localStorage);
    } catch {
      stored = null;
    }
    setDraft(stored);
    setCartLoaded(true);
  }, []);

  const cartRestaurantId = draft?.restaurantId ?? null;
  const cartRestaurantSlug = draft?.restaurantSlug ?? null;
  const cartMenuItemIds = useMemo(
    () => [...new Set(draft?.lines.map((line) => line.menuItemId) ?? [])].sort(),
    [draft],
  );

  useEffect(() => {
    if (!cartRestaurantId || !cartRestaurantSlug) {
      setCatalog(null);
      setCatalogState("idle");
      return;
    }
    const controller = new AbortController();
    let active = true;
    setCatalogState("loading");
    setFeedback(null);

    fetchPublishedRestaurantBySlug(cartRestaurantSlug, {
      signal: controller.signal,
      serviceArea: locationId,
    })
      .then(async (restaurant) => {
        if (!restaurant || restaurant.id !== cartRestaurantId) {
          throw new Error("The cart restaurant is no longer publicly available.");
        }
        const catalogData = await fetchPublishedRestaurantCatalog(
          restaurant.id,
          restaurant.currency_code,
          {
            page: 0,
            pageSize: 200,
            menuItemIds: cartMenuItemIds,
            serviceArea: locationId,
            signal: controller.signal,
          },
        );
        return { restaurant, catalog: catalogData };
      })
      .then((result) => {
        if (!active) return;
        setCatalog(result);
        setCatalogState("ready");
        const firstBranch = result.catalog.branches[0];
        setBranchId((current) =>
          result.catalog.branches.some((branch) => branch.id === current)
            ? current
            : (firstBranch?.id ?? ""),
        );
      })
      .catch(() => {
        if (active && !controller.signal.aborted) setCatalogState("error");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [cartMenuItemIds, cartRestaurantId, cartRestaurantSlug, locationId]);

  useEffect(() => {
    if (!accountConfig || status !== "signed-in") {
      setAddresses([]);
      setAddressState("idle");
      return;
    }
    let active = true;
    setAddressState("loading");
    fetchCustomerAddresses(accountConfig)
      .then((nextAddresses) => {
        if (!active) return;
        setAddresses(nextAddresses);
        setAddressState("ready");
        const preferred = nextAddresses.find((address) => address.is_default) ?? nextAddresses[0];
        if (preferred) {
          setSelectedAddressId(preferred.id);
          setFields((current) => ({
            ...current,
            name: preferred.recipient_name,
            phone: preferred.phone,
            city: preferred.city,
            addressLine: preferred.address_line,
            details: preferred.details,
          }));
        }
      })
      .catch(() => {
        if (active) setAddressState("error");
      });
    return () => {
      active = false;
    };
  }, [accountConfig, status]);

  useEffect(() => {
    if (!catalog || !branchId) {
      setZoneId("");
      return;
    }
    const branchZones = catalog.catalog.deliveryZones.filter((zone) => zone.branch_id === branchId);
    setZoneId((current) =>
      branchZones.some((zone) => zone.id === current) ? current : (branchZones[0]?.id ?? ""),
    );
  }, [branchId, catalog]);

  useEffect(() => {
    if (
      !MANUAL_TRANSFER_ENABLED ||
      !accountConfig ||
      status !== "signed-in" ||
      !catalog ||
      !branchId
    ) {
      setPaymentMethods([]);
      setPaymentMethodsState("idle");
      setSelectedPaymentMethodId("");
      return;
    }

    const controller = new AbortController();
    let active = true;
    setPaymentMethods([]);
    setPaymentMethodsState("loading");
    setSelectedPaymentMethodId("");

    fetchVerifiedRestaurantPaymentMethods(
      accountConfig,
      catalog.restaurant.id,
      catalog.catalog.currency.code,
      branchId,
      { signal: controller.signal },
    )
      .then((methods) => {
        if (!active) return;
        setPaymentMethods(methods);
        setPaymentMethodsState("ready");
        setSelectedPaymentMethodId((current) =>
          methods.some((method) => method.id === current) ? current : (methods[0]?.id ?? ""),
        );
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setPaymentMethods([]);
        setPaymentMethodsState("error");
        setSelectedPaymentMethodId("");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [accountConfig, branchId, catalog, status]);

  function saveCart(next: LiveCartDraft | null) {
    setDraft(next);
    setFeedback(null);
    requestRef.current = null;
    try {
      if (next) window.localStorage.setItem(LIVE_CART_STORAGE_KEY, JSON.stringify(next));
      else window.localStorage.removeItem(LIVE_CART_STORAGE_KEY);
    } catch {
      setFeedback(
        isArabic
          ? "تعذر حفظ تغييرات السلة في المتصفح."
          : "Cart changes could not be saved in browser storage.",
      );
    }
  }

  function updateField<K extends keyof CheckoutFields>(key: K, value: CheckoutFields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  function chooseAddress(value: string) {
    setSelectedAddressId(value);
    if (value === "manual") return;
    const address = addresses.find((entry) => entry.id === value);
    if (!address) return;
    setFields((current) => ({
      ...current,
      name: address.recipient_name,
      phone: address.phone,
      city: address.city,
      addressLine: address.address_line,
      details: address.details,
    }));
  }

  async function onContinueAsGuest() {
    if (!GUEST_CHECKOUT_ENABLED || !captchaToken) {
      setFeedback(copy.guestCaptchaRequired);
      return;
    }
    setGuestPending(true);
    setFeedback(null);
    try {
      await signInAnonymously(captchaToken);
      setCaptchaToken(null);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : copy.guestError);
    } finally {
      setGuestPending(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!CHECKOUT_ENABLED || !isLiveCatalogEnabled()) {
      setFeedback(copy.disabled);
      return;
    }
    if (status !== "signed-in" || !authConfig || !accessToken || !user?.id) {
      setFeedback(copy.authRequired);
      return;
    }
    if (
      !draft ||
      !catalog ||
      !selectedBranch ||
      (fulfillmentType === "delivery" && !selectedZone) ||
      (fulfillmentType === "dine_in" && !selectedBranch.accepts_dine_in) ||
      (MANUAL_TRANSFER_ENABLED && (paymentMethodsState !== "ready" || !selectedPaymentMethod))
    ) {
      setFeedback(copy.invalidBranch);
      return;
    }
    const deliveryAddress = addressText(fields);
    if (
      fields.name.trim().length < 1 ||
      fields.name.trim().length > 160 ||
      !/^[+0-9()\s-]{5,40}$/.test(fields.phone.trim()) ||
      fields.note.length > 1000 ||
      (fulfillmentType === "delivery" &&
        (fields.city.trim().length < 1 ||
          deliveryAddress.length < 3 ||
          deliveryAddress.length > 500))
    ) {
      setFeedback(copy.invalidFields);
      return;
    }
    const itemById = new Map(catalog.catalog.menuItems.map((item) => [item.id, item]));
    const invalidLine = draft.lines.some((line) => {
      const item = itemById.get(line.menuItemId);
      return !item || !isCheckoutItemValid(item, line.selectedOptionIds, line.removedIngredientIds);
    });
    if (invalidLine) {
      setFeedback(copy.invalidCart);
      return;
    }

    const requestBody = {
      p_restaurant_id: draft.restaurantId,
      p_branch_id: branchId,
      p_fulfillment_type: fulfillmentType,
      p_delivery_zone_id: fulfillmentType === "delivery" ? zoneId : null,
      p_customer_name: fields.name.trim(),
      p_customer_phone: fields.phone.trim(),
      p_delivery_address: fulfillmentType === "delivery" ? deliveryAddress : "",
      p_customer_note: fields.note.trim(),
      p_items: draft.lines.map((line) => ({
        menu_item_id: line.menuItemId,
        quantity: line.quantity,
        selected_option_ids: line.selectedOptionIds,
        removed_ingredient_ids: line.removedIngredientIds,
      })),
      ...(MANUAL_TRANSFER_ENABLED && selectedPaymentMethod
        ? { p_payment_method_id: selectedPaymentMethod.id }
        : {}),
    };
    const fingerprint = JSON.stringify(requestBody);
    if (!requestRef.current || requestRef.current.fingerprint !== fingerprint) {
      requestRef.current = { fingerprint, key: "" };
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      let storage: Storage | null = null;
      try {
        storage = window.sessionStorage;
      } catch {
        // Private browser settings may disable storage; same-page retries still work.
      }
      if (!requestRef.current.key) {
        requestRef.current = {
          fingerprint,
          key: await getOrCreateCheckoutRequestKey(user.id, fingerprint, storage),
        };
      }
      const payload: CheckoutPayload = {
        ...requestBody,
        p_request_key: requestRef.current.key,
      };
      const result = await submitCheckout(
        {
          supabaseUrl: authConfig.url,
          anonKey: authConfig.publishableKey,
          accessToken,
          userId: user.id,
          liveEnabled: CHECKOUT_ENABLED && isLiveCatalogEnabled(),
        },
        payload,
      );
      setConfirmedOrderId(result.orderId);
      clearPendingCheckoutRequestKey(user.id, storage);
      setConfirmedPaymentMethod(MANUAL_TRANSFER_ENABLED ? selectedPaymentMethod : null);
      setConfirmedCurrencyMinorUnits(catalog.catalog.currency.minor_units);
      requestRef.current = null;
      try {
        window.localStorage.removeItem(LIVE_CART_STORAGE_KEY);
      } catch {
        // A confirmed database order is not rolled back when local storage is unavailable.
      }
      setDraft(null);
    } catch (error) {
      const message =
        error instanceof CheckoutError && error.code === "network"
          ? copy.retry
          : error instanceof CheckoutError && error.code === "auth"
            ? copy.authRequired
            : error instanceof CheckoutError && error.code === "disabled"
              ? copy.disabled
              : error instanceof Error
                ? error.message
                : copy.invalidFields;
      setFeedback(message);
    } finally {
      setSubmitting(false);
    }
  }

  function currency(amount: string) {
    if (!catalog) return amount;
    return formatCurrencyAmount(
      amount,
      catalog.catalog.currency.code,
      catalog.catalog.currency.minor_units,
      locale,
    );
  }

  if (!CHECKOUT_ENABLED || !isLiveCatalogEnabled()) {
    return (
      <main className="container-shell flex min-h-[60vh] items-center justify-center py-12">
        <section className="max-w-xl rounded-3xl border border-border bg-card p-8 text-center">
          <h1 className="text-2xl font-bold text-primary">{copy.title}</h1>
          <p className="mt-4 text-sm leading-8 text-muted-foreground">{copy.disabled}</p>
          <Button asChild variant="outline" className="mt-6">
            <Link to="/restaurants">{copy.browse}</Link>
          </Button>
        </section>
      </main>
    );
  }

  if (confirmedOrderId) {
    return (
      <main className="container-shell min-h-[60vh] py-12">
        <section className="mx-auto max-w-2xl rounded-3xl border border-border bg-card p-8 text-center">
          <h1 className="text-2xl font-bold text-primary">{copy.success}</h1>
          <p className="mt-5 text-sm font-semibold text-muted-foreground">{copy.orderNumber}</p>
          <p className="mt-2 break-all font-mono text-lg" dir="ltr">
            {confirmedOrderId}
          </p>
          <p className="mt-3 text-sm font-semibold">
            {fulfillmentType === "dine_in" ? copy.dineInSuccess : copy.success}
          </p>
          {confirmedPaymentMethod && accountConfig ? (
            <ManualTransferPaymentConfirmation
              config={accountConfig}
              orderId={confirmedOrderId}
              paymentMethod={confirmedPaymentMethod}
              currencyMinorUnits={confirmedCurrencyMinorUnits}
            />
          ) : (
            <p className="mt-3 text-sm leading-7 text-muted-foreground">{copy.orderNote}</p>
          )}
          <Button asChild className="mt-6">
            <Link to={ORDER_HISTORY_ENABLED ? "/orders" : "/restaurants"}>
              {ORDER_HISTORY_ENABLED
                ? isArabic
                  ? "عرض طلباتي"
                  : "View my orders"
                : isArabic
                  ? "العودة إلى المطاعم"
                  : "Back to restaurants"}
            </Link>
          </Button>
        </section>
      </main>
    );
  }

  const lines = draft?.lines ?? [];
  const resolvedItems = lines.map((line) => ({
    line,
    item: catalog?.catalog.menuItems.find((item) => item.id === line.menuItemId) ?? null,
  }));
  const hasInvalidItems =
    catalogState === "ready" &&
    resolvedItems.some(
      ({ line, item }) =>
        !item || !isCheckoutItemValid(item, line.selectedOptionIds, line.removedIngredientIds),
    );
  const canSubmit =
    CHECKOUT_ENABLED &&
    status === "signed-in" &&
    Boolean(accountConfig) &&
    Boolean(draft?.lines.length) &&
    catalogState === "ready" &&
    Boolean(selectedBranch) &&
    (fulfillmentType === "dine_in"
      ? selectedBranch?.accepts_dine_in === true
      : Boolean(selectedZone)) &&
    (!MANUAL_TRANSFER_ENABLED ||
      (paymentMethodsState === "ready" && selectedPaymentMethod !== null)) &&
    !hasInvalidItems &&
    !submitting;

  return (
    <main className="container-shell min-h-[60vh] py-10 md:py-16">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">DAWQLY · {isArabic ? "طلب مباشر" : "Live order"}</p>
          <h1 className="mt-3 text-3xl font-bold text-primary md:text-5xl">{copy.title}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
            {copy.serverPricing}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/restaurants">{copy.browse}</Link>
        </Button>
      </header>

      {!cartLoaded || catalogState === "loading" ? (
        <p role="status" className="mt-8 rounded-2xl border border-border bg-card p-6 text-sm">
          {copy.loading}
        </p>
      ) : null}

      {catalogState === "error" ? (
        <p
          role="alert"
          className="mt-8 rounded-2xl border border-destructive/40 bg-destructive/5 p-6 text-sm"
        >
          {copy.loadError}
        </p>
      ) : null}

      {cartLoaded && !draft ? (
        <section className="mt-8 rounded-2xl border border-dashed border-input bg-card p-8 text-center">
          <h2 className="font-bold">{copy.empty}</h2>
          <Button asChild variant="outline" className="mt-5">
            <Link to="/restaurants">{copy.browse}</Link>
          </Button>
        </section>
      ) : null}

      {draft && catalog && catalogState === "ready" ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,25rem)]">
          <section className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="text-lg font-bold">
                {isArabic ? catalog.restaurant.name_ar : catalog.restaurant.name_en}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                {catalog.catalog.currency.code}
              </p>
            </div>
            {resolvedItems.map(({ line, item }) => {
              if (!item) return null;
              const key = getLiveCartLineKey(line);
              const selectedNames = item.modifier_groups.flatMap((assignment) =>
                assignment.group.options
                  .filter((option) => line.selectedOptionIds.includes(option.id))
                  .map((option) => (isArabic ? option.name_ar : option.name_en)),
              );
              const removedIngredientNames = item.ingredients
                .filter((entry) => line.removedIngredientIds.includes(entry.ingredient.id))
                .map((entry) => (isArabic ? entry.ingredient.name_ar : entry.ingredient.name_en));
              return (
                <article key={key} className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold">{isArabic ? item.name_ar : item.name_en}</h3>
                      {selectedNames.length > 0 ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                          {selectedNames.join(" · ")}
                        </p>
                      ) : null}
                      {removedIngredientNames.length > 0 ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                          {isArabic ? "بدون: " : "Without: "}
                          {removedIngredientNames.join(" · ")}
                        </p>
                      ) : null}
                      <p className="mt-2 text-xs text-muted-foreground">{currency(item.price)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={copy.decrease}
                        onClick={() => {
                          const next = setLiveCartQuantity(draft, key, line.quantity - 1);
                          saveCart(next);
                        }}
                      >
                        −
                      </Button>
                      <span className="min-w-8 text-center font-semibold" dir="ltr">
                        {line.quantity}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={copy.increase}
                        disabled={line.quantity >= 50}
                        onClick={() => saveCart(setLiveCartQuantity(draft, key, line.quantity + 1))}
                      >
                        +
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => saveCart(setLiveCartQuantity(draft, key, 0))}
                      >
                        {copy.remove}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
            <Button type="button" variant="ghost" onClick={() => saveCart(null)}>
              {copy.clear}
            </Button>
          </section>

          <aside className="h-fit space-y-5 rounded-2xl border border-border bg-secondary/50 p-6">
            <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
              <div className="space-y-2">
                <label htmlFor="live-checkout-branch" className="text-sm font-semibold">
                  {copy.branch}
                </label>
                <select
                  id="live-checkout-branch"
                  value={branchId}
                  onChange={(event) => {
                    const nextBranchId = event.target.value;
                    const nextBranch = catalog.catalog.branches.find(
                      (branch) => branch.id === nextBranchId,
                    );
                    setBranchId(nextBranchId);
                    setZoneId("");
                    if (!nextBranch?.accepts_dine_in) setFulfillmentType("delivery");
                  }}
                  required
                  className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">{copy.branch}</option>
                  {catalog.catalog.branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {isArabic ? branch.name_ar : branch.name_en}
                    </option>
                  ))}
                </select>
              </div>

              {selectedBranch?.accepts_dine_in ? (
                <fieldset className="space-y-3 rounded-xl border border-border bg-background p-4">
                  <legend className="px-1 text-sm font-semibold">{copy.fulfillment}</legend>
                  <label className="flex items-center gap-3 text-sm">
                    <input
                      type="radio"
                      name="live-checkout-fulfillment"
                      value="delivery"
                      checked={fulfillmentType === "delivery"}
                      onChange={() => setFulfillmentType("delivery")}
                      className="size-4 accent-primary"
                    />
                    {copy.deliveryType}
                  </label>
                  <label className="flex items-center gap-3 text-sm">
                    <input
                      type="radio"
                      name="live-checkout-fulfillment"
                      value="dine_in"
                      checked={fulfillmentType === "dine_in"}
                      onChange={() => {
                        setFulfillmentType("dine_in");
                        setZoneId("");
                      }}
                      className="size-4 accent-primary"
                    />
                    {copy.dineInType}
                  </label>
                </fieldset>
              ) : null}

              {fulfillmentType === "delivery" ? (
                <div className="space-y-2">
                  <label htmlFor="live-checkout-zone" className="text-sm font-semibold">
                    {copy.zone}
                  </label>
                  <select
                    id="live-checkout-zone"
                    value={zoneId}
                    onChange={(event) => setZoneId(event.target.value)}
                    required
                    disabled={!branchId || zones.length === 0}
                    className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm disabled:opacity-60"
                  >
                    <option value="">{copy.zone}</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {isArabic ? zone.name_ar : zone.name_en}
                      </option>
                    ))}
                  </select>
                  {selectedZone ? (
                    <div className="rounded-xl bg-background p-3 text-xs">
                      <p className="flex justify-between gap-2">
                        <span>{copy.fee}</span>
                        <b dir="ltr">{currency(selectedZone.delivery_fee)}</b>
                      </p>
                      <p className="mt-2 flex justify-between gap-2">
                        <span>{copy.minOrder}</span>
                        <b dir="ltr">{currency(selectedZone.minimum_order)}</b>
                      </p>
                    </div>
                  ) : null}
                  {catalog.catalog.branches.length === 0 ? (
                    <p className="text-xs text-destructive">{copy.noBranches}</p>
                  ) : branchId && zones.length === 0 ? (
                    <p className="text-xs text-destructive">{copy.noZones}</p>
                  ) : null}
                </div>
              ) : null}
              {catalog.catalog.branches.length === 0 ? (
                <p className="text-xs text-destructive">{copy.noBranches}</p>
              ) : null}

              <ManualTransferMethodSelector
                enabled={
                  MANUAL_TRANSFER_ENABLED && status === "signed-in" && Boolean(selectedBranch)
                }
                loading={paymentMethodsState === "loading"}
                error={
                  paymentMethodsState === "error"
                    ? isArabic
                      ? "تعذر تحميل حسابات التحويل."
                      : "Transfer destinations could not be loaded."
                    : null
                }
                methods={paymentMethods}
                selectedMethodId={selectedPaymentMethodId}
                onChange={setSelectedPaymentMethodId}
              />

              {MANUAL_TRANSFER_ENABLED &&
              status === "signed-in" &&
              paymentMethodsState === "ready" &&
              paymentMethods.length === 0 ? (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs leading-6 text-destructive"
                >
                  {isArabic
                    ? "لا يمكن إرسال الطلب حتى يضيف المطعم حساب تحويل موثّقًا لهذا الفرع."
                    : "The order cannot be submitted until the restaurant adds a verified transfer destination for this branch."}
                </p>
              ) : null}

              {status === "signed-out" ? (
                <div className="space-y-4 rounded-xl border border-border bg-background p-4">
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">{copy.signIn}</p>
                    <AccountDialog compact />
                  </div>
                  {GUEST_CHECKOUT_ENABLED ? (
                    <div className="space-y-3 border-t border-border pt-4">
                      <div>
                        <p className="text-sm font-semibold">{copy.guestIntro}</p>
                        <p className="mt-1 text-xs leading-6 text-muted-foreground">
                          {copy.guestWarning}
                        </p>
                      </div>
                      <TurnstileCaptcha
                        siteKey={TURNSTILE_SITE_KEY}
                        onTokenChange={setCaptchaToken}
                        errorMessage={copy.guestCaptchaLoadError}
                      />
                      <Button
                        type="button"
                        className="w-full"
                        disabled={!captchaToken || guestPending}
                        onClick={() => void onContinueAsGuest()}
                      >
                        {guestPending ? copy.guestPending : copy.guestContinue}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {status === "disabled" ? (
                <p role="alert" className="text-sm text-destructive">
                  {copy.accountDisabled}
                </p>
              ) : null}
              {status === "loading" ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {copy.signIn}
                </p>
              ) : null}

              {status === "signed-in" ? (
                <div className="space-y-3 border-t border-border pt-4">
                  <h2 className="font-bold">{isArabic ? "بيانات التوصيل" : "Delivery details"}</h2>
                  {addressState === "loading" ? (
                    <p role="status" className="text-xs text-muted-foreground">
                      {copy.addressLoading}
                    </p>
                  ) : null}
                  {addressState === "error" ? (
                    <p role="status" className="text-xs text-muted-foreground">
                      {copy.addressError}
                    </p>
                  ) : null}
                  {fulfillmentType === "delivery" && addresses.length > 0 ? (
                    <div className="space-y-2">
                      <label
                        htmlFor="live-checkout-saved-address"
                        className="text-sm font-semibold"
                      >
                        {copy.savedAddress}
                      </label>
                      <select
                        id="live-checkout-saved-address"
                        value={selectedAddressId}
                        onChange={(event) => chooseAddress(event.target.value)}
                        className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                      >
                        <option value="manual">{copy.manualAddress}</option>
                        {addresses.map((address) => (
                          <option key={address.id} value={address.id}>
                            {address.city} · {address.address_line}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <LocalizedField
                    id="live-checkout-name"
                    label={copy.name}
                    value={fields.name}
                    onChange={(value) => updateField("name", value)}
                    required
                    maxLength={160}
                  />
                  <LocalizedField
                    id="live-checkout-phone"
                    label={copy.phone}
                    value={fields.phone}
                    onChange={(value) => updateField("phone", value)}
                    required
                    maxLength={40}
                    dir="ltr"
                  />
                  {fulfillmentType === "delivery" ? (
                    <LocalizedField
                      id="live-checkout-city"
                      label={copy.city}
                      value={fields.city}
                      onChange={(value) => updateField("city", value)}
                      required
                      maxLength={120}
                    />
                  ) : null}
                  {fulfillmentType === "delivery" ? (
                    <LocalizedField
                      id="live-checkout-address"
                      label={copy.address}
                      value={fields.addressLine}
                      onChange={(value) => updateField("addressLine", value)}
                      required
                      maxLength={500}
                    />
                  ) : null}
                  {fulfillmentType === "delivery" ? (
                    <LocalizedField
                      id="live-checkout-details"
                      label={copy.details}
                      value={fields.details}
                      onChange={(value) => updateField("details", value)}
                      maxLength={500}
                    />
                  ) : null}
                  <label
                    htmlFor="live-checkout-note"
                    className="block space-y-2 text-sm font-semibold"
                  >
                    <span>{copy.note}</span>
                    <textarea
                      id="live-checkout-note"
                      rows={3}
                      maxLength={1000}
                      value={fields.note}
                      onChange={(event) => updateField("note", event.target.value)}
                      className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-normal"
                    />
                  </label>
                </div>
              ) : null}

              {hasInvalidItems ? (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm"
                >
                  {copy.invalidCart}
                </p>
              ) : null}
              <p className="text-xs leading-6 text-muted-foreground">{copy.minimumHint}</p>
              {feedback ? (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm"
                >
                  {feedback}
                </p>
              ) : null}
              <Button type="submit" className="w-full" disabled={!canSubmit}>
                {submitting ? copy.submitting : copy.submit}
              </Button>
            </form>
          </aside>
        </div>
      ) : null}
    </main>
  );
}
