import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import { formatCurrencyAmount } from "@/lib/money";
import {
  createPaymentSubmission,
  fetchCustomerPaymentMethod,
  fetchCustomerPaymentSubmissions,
  fetchCustomerTransferOrderDetails,
  uploadPaymentEvidence,
  type ManualTransferConfig,
  type PaymentSubmission,
  type RestaurantPaymentMethod,
} from "@/lib/manual-transfer-payments";

type SelectorProps = {
  enabled: boolean;
  loading: boolean;
  error: string | null;
  methods: RestaurantPaymentMethod[];
  selectedMethodId: string;
  onChange: (methodId: string) => void;
};

export function ManualTransferMethodSelector({
  enabled,
  loading,
  error,
  methods,
  selectedMethodId,
  onChange,
}: SelectorProps) {
  const { locale } = useLocale();
  const isArabic = locale === "ar";
  if (!enabled) return null;

  const copy = isArabic
    ? {
        title: "طريقة الدفع",
        subtitle: "حوّل المبلغ مباشرة إلى حساب المطعم البنكي أو محفظته.",
        loading: "جارٍ تحميل حسابات التحويل المعتمدة...",
        noMethods:
          "لا يوجد حساب تحويل نشط وموثّق لهذا الفرع والعملة. لا يمكن إرسال الطلب قبل إضافة حساب معتمد.",
        loadError: "تعذر تحميل حسابات التحويل. أعد المحاولة قبل إرسال الطلب.",
        bank: "تحويل بنكي",
        wallet: "محفظة إلكترونية",
        accountHolder: "اسم صاحب الحساب",
        accountNumber: "رقم الحساب أو المحفظة",
        instructions: "تعليمات التحويل",
        note: "لن يعتبر الطلب مدفوعًا عند اختيار الحساب أو رفع صورة. يجب مطابقة العملية في كشف البنك أو المحفظة أولًا.",
      }
    : {
        title: "Payment method",
        subtitle: "Transfer directly to the restaurant's verified bank account or wallet.",
        loading: "Loading approved transfer destinations...",
        noMethods:
          "No active, verified transfer destination is available for this branch and currency. The restaurant must add an approved account before checkout.",
        loadError: "Transfer destinations could not be loaded. Retry before submitting the order.",
        bank: "Bank transfer",
        wallet: "E-wallet transfer",
        accountHolder: "Account holder",
        accountNumber: "Account or wallet identifier",
        instructions: "Transfer instructions",
        note: "Selecting an account or uploading a receipt does not mark the order as paid. The transaction must first be matched against the bank or wallet statement.",
      };

  return (
    <fieldset className="space-y-3 rounded-xl border border-border bg-background p-4">
      <legend className="px-1 text-sm font-semibold">{copy.title}</legend>
      <p className="text-xs leading-6 text-muted-foreground">{copy.subtitle}</p>
      {loading ? (
        <p role="status" className="rounded-lg bg-secondary/50 p-3 text-sm">
          {copy.loading}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {copy.loadError}
        </p>
      ) : null}
      {!loading && !error && methods.length === 0 ? (
        <p
          role="alert"
          className="rounded-lg border border-dashed border-input bg-secondary/30 p-3 text-sm text-muted-foreground"
        >
          {copy.noMethods}
        </p>
      ) : null}
      {methods.map((method) => {
        const title = method.display_label.trim() || method.provider_name;
        const methodLabel = method.method_type === "bank_transfer" ? copy.bank : copy.wallet;
        const instructions = isArabic ? method.instructions_ar : method.instructions_en;
        return (
          <label
            key={method.id}
            className={
              selectedMethodId === method.id
                ? "block cursor-pointer rounded-xl border border-primary bg-primary/5 p-3"
                : "block cursor-pointer rounded-xl border border-border p-3 transition hover:bg-secondary/40"
            }
          >
            <span className="flex items-start gap-3">
              <input
                type="radio"
                name="manual-transfer-payment-method"
                value={method.id}
                checked={selectedMethodId === method.id}
                onChange={() => onChange(method.id)}
                className="mt-1 size-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {title}
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {methodLabel}
                  </span>
                </span>
                <span className="mt-2 block space-y-1 text-xs text-muted-foreground">
                  <span className="block">
                    {copy.accountHolder}:{" "}
                    <b className="text-foreground">{method.account_holder_name}</b>
                  </span>
                  <span className="block" dir="ltr">
                    {copy.accountNumber}:{" "}
                    <b className="break-all text-foreground">{method.account_identifier}</b>
                  </span>
                  {instructions ? (
                    <span className="block whitespace-pre-wrap leading-6">
                      {copy.instructions}: {instructions}
                    </span>
                  ) : null}
                </span>
              </span>
            </span>
          </label>
        );
      })}
      {methods.length > 0 && !loading && !error ? (
        <p className="rounded-lg bg-secondary/40 p-3 text-xs leading-6 text-muted-foreground">
          {copy.note}
        </p>
      ) : null}
    </fieldset>
  );
}

type ConfirmationProps = {
  config: ManualTransferConfig;
  orderId: string;
  paymentMethod: RestaurantPaymentMethod;
  currencyMinorUnits: number;
};

export function ManualTransferPaymentConfirmation({
  config,
  orderId,
  paymentMethod,
  currencyMinorUnits,
}: ConfirmationProps) {
  const { locale } = useLocale();
  const isArabic = locale === "ar";
  const [details, setDetails] = useState<Awaited<
    ReturnType<typeof fetchCustomerTransferOrderDetails>
  > | null>(null);
  const [activePaymentMethod, setActivePaymentMethod] = useState<RestaurantPaymentMethod | null>(
    null,
  );
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [transferReference, setTransferReference] = useState("");
  const [payerName, setPayerName] = useState("");
  const [transferredAt, setTransferredAt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploadedProofPath, setUploadedProofPath] = useState<string | null>(null);
  const [submission, setSubmission] = useState<PaymentSubmission | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const copy = isArabic
    ? {
        title: "أكمل التحويل إلى المطعم",
        intro:
          "حوّل المبلغ الظاهر أدناه إلى الحساب التالي. التحويل يتم من تطبيق البنك أو المحفظة خارج ذوقلي.",
        amount: "المبلغ المطلوب تحويله",
        accountHolder: "اسم صاحب الحساب",
        accountNumber: "رقم الحساب أو المحفظة",
        instructions: "تعليمات المطعم",
        reference: "رقم عملية التحويل",
        payer: "اسم الشخص الذي أجرى التحويل",
        date: "وقت التحويل (اختياري)",
        receipt: "إرفاق إشعار التحويل (اختياري)",
        fileHint: "JPEG أو PNG أو WebP أو PDF، بحد أقصى 5 ميغابايت.",
        submit: "إرسال بيانات التحويل للمطعم",
        saving: "جارٍ إرسال الإثبات...",
        submitted:
          "تم إرسال بيانات التحويل. الطلب الآن قيد المراجعة من المطعم، ولم يُعتمد استلام المبلغ بعد.",
        noOrder:
          "تعذر جلب المبلغ النهائي من الطلب. لا تحوّل مبلغًا اعتمادًا على تقدير السلة؛ تواصل مع المطعم أو أعد فتح الطلب.",
        invalid: "أدخل رقم العملية بشكل صحيح.",
        error: "تعذر تسجيل إثبات التحويل. راجع البيانات وحاول مرة أخرى.",
        pendingTitle: "إثبات التحويل قيد المراجعة",
        pendingText: "سيطابق المطعم رقم العملية والمبلغ مع كشف الحساب قبل قبول الطلب.",
        verifiedTitle: "تم التحقق من التحويل",
        rejectedTitle: "إثبات التحويل مرفوض",
        retry: "إرسال محاولة تحويل جديدة",
        destinationUnavailable:
          "تم إيقاف حساب التحويل المرتبط بهذا الطلب أو سحب توثيقه. لا تُرسل أموالاً؛ تواصل مع المطعم لاختيار طريقة آمنة للمتابعة.",
      }
    : {
        title: "Complete the transfer to the restaurant",
        intro: "Transfer the exact amount below using your bank or wallet app outside DAWQLY.",
        amount: "Exact amount to transfer",
        accountHolder: "Account holder",
        accountNumber: "Account or wallet identifier",
        instructions: "Restaurant instructions",
        reference: "Transfer transaction reference",
        payer: "Name of the person who made the transfer",
        date: "Transfer time (optional)",
        receipt: "Attach transfer receipt (optional)",
        fileHint: "JPEG, PNG, WebP or PDF, maximum 5 MiB.",
        submit: "Send transfer details to restaurant",
        saving: "Submitting transfer details...",
        submitted:
          "Transfer details submitted. The restaurant must review them; receipt of funds has not yet been confirmed.",
        noOrder:
          "The final server-calculated order amount could not be loaded. Do not transfer an estimated cart total; contact the restaurant or reopen the order.",
        invalid: "Enter a valid transfer reference.",
        error: "The transfer details could not be recorded. Check them and retry.",
        pendingTitle: "Transfer evidence is under review",
        pendingText:
          "The restaurant will match the reference and amount against its bank or wallet statement before accepting the order.",
        verifiedTitle: "Transfer verified",
        rejectedTitle: "Transfer evidence rejected",
        retry: "Submit a new transfer attempt",
        destinationUnavailable:
          "The transfer destination for this order has been deactivated or is no longer verified. Do not send funds; contact the restaurant.",
      };

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoadState("loading");
    setActivePaymentMethod(null);
    Promise.all([
      fetchCustomerTransferOrderDetails(config, orderId, paymentMethod.id, {
        signal: controller.signal,
      }),
      fetchCustomerPaymentSubmissions(config, {
        orderId,
        limit: 5,
        signal: controller.signal,
      }),
      fetchCustomerPaymentMethod(config, paymentMethod.restaurant_id, paymentMethod.id, {
        signal: controller.signal,
      }),
    ])
      .then(([order, submissions, currentMethod]) => {
        if (!active) return;
        if (
          order.restaurant_id !== paymentMethod.restaurant_id ||
          order.currency_code !== paymentMethod.currency_code ||
          order.status !== "pending"
        ) {
          throw new Error("The order is not eligible for transfer payment.");
        }
        setDetails(order);
        if (
          currentMethod &&
          currentMethod.id === paymentMethod.id &&
          currentMethod.restaurant_id === order.restaurant_id &&
          currentMethod.currency_code === order.currency_code &&
          currentMethod.is_active &&
          currentMethod.is_verified
        ) {
          setActivePaymentMethod(currentMethod);
        }
        const latestSubmission = submissions[0];
        setSubmission(latestSubmission ?? null);
        setLoadState("ready");
      })
      .catch(() => {
        if (active && !controller.signal.aborted) setLoadState("error");
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [config, orderId, paymentMethod.currency_code, paymentMethod.id, paymentMethod.restaurant_id]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!details || transferReference.trim().length < 2 || transferReference.length > 120) {
      setFeedback(copy.invalid);
      return;
    }
    let submittedAt: string | null = null;
    if (transferredAt) {
      const timestamp = Date.parse(transferredAt);
      if (!Number.isFinite(timestamp)) {
        setFeedback(copy.invalid);
        return;
      }
      submittedAt = new Date(timestamp).toISOString();
    }

    setSaving(true);
    setFeedback(null);
    try {
      const currentMethod = await fetchCustomerPaymentMethod(
        config,
        paymentMethod.restaurant_id,
        paymentMethod.id,
      );
      if (
        !currentMethod ||
        !currentMethod.is_active ||
        !currentMethod.is_verified ||
        currentMethod.currency_code !== details.currency_code
      ) {
        setActivePaymentMethod(null);
        setFeedback(copy.destinationUnavailable);
        return;
      }
      setActivePaymentMethod(currentMethod);
      let proofPath = uploadedProofPath;
      if (!proofPath && file) {
        proofPath = await uploadPaymentEvidence(config, details.restaurant_id, orderId, file);
        setUploadedProofPath(proofPath);
        setFile(null);
      }
      const next = await createPaymentSubmission(config, {
        orderId,
        transferReference: transferReference.trim(),
        payerName,
        transferredAt: submittedAt,
        proofPath,
      });
      setSubmission(next);
      setFeedback(copy.submitted);
    } catch {
      setFeedback(copy.error);
    } finally {
      setSaving(false);
    }
  }

  const instructions = activePaymentMethod
    ? isArabic
      ? activePaymentMethod.instructions_ar
      : activePaymentMethod.instructions_en
    : "";
  const methodLabel =
    activePaymentMethod?.method_type === "bank_transfer"
      ? isArabic
        ? "تحويل بنكي"
        : "Bank transfer"
      : activePaymentMethod
        ? isArabic
          ? "محفظة إلكترونية"
          : "E-wallet transfer"
        : "";

  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-5 text-start">
      <div>
        <h2 className="text-lg font-bold text-primary">{copy.title}</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">{copy.intro}</p>
      </div>
      {loadState === "loading" ? (
        <p role="status" className="rounded-lg bg-secondary/40 p-3 text-sm">
          {isArabic ? "جارٍ تحميل إجمالي الطلب..." : "Loading the server-confirmed order total..."}
        </p>
      ) : null}
      {loadState === "error" ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {copy.noOrder}
        </p>
      ) : null}
      {details ? (
        <>
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
            <p className="text-xs text-muted-foreground">{copy.amount}</p>
            <p className="mt-1 text-2xl font-bold" dir="ltr">
              {formatCurrencyAmount(
                details.total,
                details.currency_code,
                currencyMinorUnits,
                locale,
              )}
            </p>
          </div>
          {activePaymentMethod ? (
            <div className="grid gap-3 rounded-xl bg-secondary/40 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">{copy.accountHolder}</p>
                <p className="mt-1 font-semibold">{activePaymentMethod.account_holder_name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{copy.accountNumber}</p>
                <p className="mt-1 break-all font-semibold" dir="ltr">
                  {activePaymentMethod.account_identifier}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-muted-foreground">
                  {methodLabel} · {activePaymentMethod.provider_name}
                </p>
                {instructions ? (
                  <p className="mt-1 whitespace-pre-wrap leading-6">
                    {copy.instructions}: {instructions}
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {copy.destinationUnavailable}
            </p>
          )}
        </>
      ) : null}
      {submission ? (
        <div role="status" className="rounded-xl border border-border bg-secondary/40 p-4">
          <p className="font-semibold">
            {submission.status === "submitted"
              ? copy.pendingTitle
              : submission.status === "verified"
                ? copy.verifiedTitle
                : copy.rejectedTitle}
          </p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {submission.status === "submitted" ? copy.pendingText : submission.review_note}
          </p>
          {submission.status === "rejected" && activePaymentMethod ? (
            <Button
              type="button"
              variant="outline"
              className="mt-3 w-full"
              onClick={() => {
                setSubmission(null);
                setTransferReference("");
                setPayerName("");
                setTransferredAt("");
                setFile(null);
                setUploadedProofPath(null);
                setFeedback(null);
              }}
            >
              {copy.retry}
            </Button>
          ) : null}
        </div>
      ) : null}
      {details && activePaymentMethod && !submission && loadState === "ready" ? (
        <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
          <label className="block space-y-1.5 text-sm">
            <span className="font-semibold">{copy.reference}</span>
            <input
              value={transferReference}
              onChange={(event) => setTransferReference(event.target.value)}
              required
              minLength={2}
              maxLength={120}
              autoComplete="off"
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2"
              dir="ltr"
            />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-semibold">{copy.payer}</span>
            <input
              value={payerName}
              onChange={(event) => setPayerName(event.target.value)}
              maxLength={160}
              autoComplete="name"
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2"
            />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-semibold">{copy.date}</span>
            <input
              type="datetime-local"
              value={transferredAt}
              onChange={(event) => setTransferredAt(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2"
              dir="ltr"
            />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-semibold">{copy.receipt}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setUploadedProofPath(null);
              }}
              className="block w-full text-sm file:me-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-xs"
            />
            <span className="block text-xs text-muted-foreground">{copy.fileHint}</span>
          </label>
          {feedback ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {feedback}
            </p>
          ) : null}
          <Button
            type="submit"
            className="w-full"
            disabled={saving || transferReference.trim().length < 2}
          >
            {saving ? copy.saving : copy.submit}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
