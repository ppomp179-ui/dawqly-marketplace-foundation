import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import { formatCurrencyAmount } from "@/lib/money";
import {
  createPaymentEvidenceSignedUrl,
  fetchRestaurantPaymentSubmissions,
  reviewPaymentSubmission,
  type ManualTransferConfig,
  type PaymentSubmission,
} from "@/lib/manual-transfer-payments";
import type { WorkspaceRestaurant } from "@/lib/restaurant-workspace";

type Feedback = { kind: "error" | "success"; message: string } | null;

type Props = {
  restaurant: WorkspaceRestaurant;
};

function TransferSubmissionCard({
  submission,
  config,
  isArabic,
  currencyMinorUnits,
  busy,
  onReview,
}: {
  submission: PaymentSubmission;
  config: ManualTransferConfig;
  isArabic: boolean;
  currencyMinorUnits: number;
  busy: boolean;
  onReview: (
    submission: PaymentSubmission,
    review:
      | {
          status: "verified";
          verifiedReference: string;
          verifiedAmount: string;
          verifiedCurrencyCode: string;
        }
      | { status: "rejected"; reviewNote: string },
  ) => Promise<void>;
}) {
  const [verifiedReference, setVerifiedReference] = useState("");
  const [verifiedAmount, setVerifiedAmount] = useState("");
  const [verifiedCurrencyCode, setVerifiedCurrencyCode] = useState(submission.currency_code);
  const [reviewNote, setReviewNote] = useState("");
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [mode, setMode] = useState<"verify" | "reject">("verify");

  const copy = isArabic
    ? {
        order: "الطلب",
        customerReference: "رقم العملية المرسل من العميل",
        payer: "اسم المحوّل",
        transferredAt: "وقت التحويل",
        expected: "المبلغ المتوقع",
        currency: "العملة",
        evidence: "عرض إشعار التحويل",
        evidenceLoading: "جارٍ إنشاء رابط آمن...",
        evidenceError: "تعذر فتح الإشعار الخاص.",
        noEvidence: "لم يرفق العميل إشعارًا.",
        statementReference: "رقم العملية الظاهر في كشف البنك أو المحفظة",
        creditedAmount: "المبلغ الذي وصل فعليًا إلى حسابك",
        creditedCurrency: "العملة التي ظهرت في كشف الحساب",
        verify: "مطابقة التحويل واعتماده",
        reject: "رفض الإثبات",
        rejectReason: "سبب الرفض",
        submitReject: "تأكيد رفض الإثبات",
        switchReject: "رفض الإثبات",
        switchVerify: "العودة إلى المطابقة",
        statementWarning:
          "لا تعتمد الصورة وحدها. افتح كشف الحساب أو سجل المحفظة وتأكد من ورود المبلغ والمرجع والعملة.",
      }
    : {
        order: "Order",
        customerReference: "Customer-submitted transfer reference",
        payer: "Payer name",
        transferredAt: "Transfer time",
        expected: "Expected amount",
        currency: "Currency",
        evidence: "View private receipt",
        evidenceLoading: "Creating a secure link...",
        evidenceError: "The private receipt could not be opened.",
        noEvidence: "No receipt was attached.",
        statementReference: "Reference shown in your bank or wallet statement",
        creditedAmount: "Amount actually credited to your account",
        creditedCurrency: "Currency shown in your statement",
        verify: "Match transfer and verify",
        reject: "Reject evidence",
        rejectReason: "Reason for rejection",
        submitReject: "Confirm rejection",
        switchReject: "Reject evidence",
        switchVerify: "Back to verification",
        statementWarning:
          "Do not rely on the screenshot alone. Open your bank statement or wallet ledger and confirm the incoming amount, reference and currency.",
      };

  async function openEvidence() {
    if (!submission.proof_path) return;
    setEvidenceLoading(true);
    setEvidenceError(null);
    try {
      const url = await createPaymentEvidenceSignedUrl(config, submission.proof_path, 300);
      setSignedUrl(url);
    } catch {
      setEvidenceError(copy.evidenceError);
    } finally {
      setEvidenceLoading(false);
    }
  }

  async function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onReview(submission, {
      status: "verified",
      verifiedReference: verifiedReference.trim(),
      verifiedAmount: verifiedAmount.trim(),
      verifiedCurrencyCode,
    });
  }

  async function onReject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onReview(submission, {
      status: "rejected",
      reviewNote: reviewNote.trim(),
    });
  }

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/35 p-4">
        <div>
          <p className="text-xs text-muted-foreground">{copy.order}</p>
          <p className="mt-1 break-all font-mono text-sm font-semibold" dir="ltr">
            {submission.order_id}
          </p>
        </div>
        <span className="rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold">
          {isArabic ? "تحويل قيد المراجعة" : "Transfer pending review"}
        </span>
      </div>
      <div className="grid gap-4 p-4 md:grid-cols-2">
        <div className="space-y-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">{copy.customerReference}</p>
            <p className="mt-1 font-semibold" dir="ltr">
              {submission.transfer_reference}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{copy.payer}</p>
            <p className="mt-1">{submission.payer_name || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{copy.transferredAt}</p>
            <p className="mt-1" dir="ltr">
              {submission.transferred_at
                ? new Date(submission.transferred_at).toLocaleString(isArabic ? "ar-PS" : "en-PS")
                : "—"}
            </p>
          </div>
          <div className="rounded-lg bg-secondary/50 p-3">
            <p className="text-xs text-muted-foreground">{copy.expected}</p>
            <p className="mt-1 text-lg font-bold" dir="ltr">
              {formatCurrencyAmount(
                submission.expected_amount,
                submission.currency_code,
                currencyMinorUnits,
                isArabic ? "ar" : "en",
              )}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {copy.currency}: {submission.currency_code}
            </p>
          </div>
          {submission.proof_path ? (
            <div className="space-y-2">
              {signedUrl ? (
                <a
                  href={signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4"
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {copy.evidence}
                </a>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void openEvidence()}
                  disabled={evidenceLoading}
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {evidenceLoading ? copy.evidenceLoading : copy.evidence}
                </Button>
              )}
              {evidenceError ? (
                <p role="alert" className="text-xs text-destructive">
                  {evidenceError}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{copy.noEvidence}</p>
          )}
        </div>
        <div className="space-y-3">
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-6">
            {copy.statementWarning}
          </p>
          {mode === "verify" ? (
            <form className="space-y-3" onSubmit={(event) => void onVerify(event)}>
              <label className="block space-y-1.5 text-sm">
                <span className="font-semibold">{copy.statementReference}</span>
                <input
                  value={verifiedReference}
                  onChange={(event) => setVerifiedReference(event.target.value)}
                  required
                  minLength={2}
                  maxLength={120}
                  dir="ltr"
                  autoComplete="off"
                  className="min-h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="font-semibold">{copy.creditedAmount}</span>
                <input
                  value={verifiedAmount}
                  onChange={(event) => setVerifiedAmount(event.target.value)}
                  required
                  inputMode="decimal"
                  pattern="\d+(?:\.\d+)?"
                  placeholder={submission.currency_code}
                  maxLength={32}
                  dir="ltr"
                  className="min-h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="font-semibold">{copy.creditedCurrency}</span>
                <select
                  value={verifiedCurrencyCode}
                  onChange={(event) => setVerifiedCurrencyCode(event.target.value)}
                  className="min-h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  dir="ltr"
                >
                  {[
                    "ILS",
                    "USD",
                    "JOD",
                    "EUR",
                    "GBP",
                    "AED",
                    "SAR",
                    "EGP",
                    "QAR",
                    "KWD",
                    "BHD",
                    "OMR",
                    "JPY",
                    "CLF",
                  ].map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                type="submit"
                className="w-full"
                disabled={
                  busy ||
                  verifiedReference.trim().length < 2 ||
                  !/^\d+(?:\.\d+)?$/.test(verifiedAmount.trim())
                }
              >
                {copy.verify}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="w-full"
                disabled={busy}
                onClick={() => setMode("reject")}
              >
                {copy.switchReject}
              </Button>
            </form>
          ) : (
            <form className="space-y-3" onSubmit={(event) => void onReject(event)}>
              <label className="block space-y-1.5 text-sm">
                <span className="font-semibold">{copy.rejectReason}</span>
                <textarea
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  required
                  minLength={3}
                  maxLength={500}
                  rows={3}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </label>
              <Button
                type="submit"
                variant="destructive"
                className="w-full"
                disabled={busy || reviewNote.trim().length < 3}
              >
                {copy.submitReject}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="w-full"
                disabled={busy}
                onClick={() => setMode("verify")}
              >
                {copy.switchVerify}
              </Button>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}

export function RestaurantPaymentReviewQueue({ restaurant }: Props) {
  const { locale } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const canReview = restaurant.role === "owner" || restaurant.role === "manager";
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>([]);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busySubmissionId, setBusySubmissionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const copy = isArabic
    ? {
        title: "التحويلات البنكية والمحافظ",
        subtitle: "راجع التحويلات الواردة وطابقها مع كشف حساب المطعم قبل قبول الطلب.",
        disabled: "تحتاج مراجعة التحويلات إلى حساب مطعم بصلاحية المالك أو المدير.",
        signIn: "سجّل الدخول بحساب المطعم لعرض التحويلات.",
        loading: "جارٍ تحميل التحويلات المعلقة...",
        empty: "لا توجد تحويلات قيد المراجعة.",
        refresh: "تحديث",
        loadError: "تعذر تحميل التحويلات. تحقق من الجلسة والصلاحيات.",
        approved: "تم اعتماد التحويل بعد المطابقة مع كشف الحساب.",
        rejected: "تم رفض إثبات التحويل وحفظ سبب الرفض.",
        reviewError:
          "تعذر تحديث التحويل. قد يكون قد تمت مراجعته بالفعل أو لا يطابق المبلغ المتوقع.",
        pendingCount: "تحويلات معلقة",
      }
    : {
        title: "Bank and wallet transfers",
        subtitle:
          "Review incoming transfers and match them to the restaurant statement before accepting the order.",
        disabled: "Transfer review requires a restaurant owner or manager account.",
        signIn: "Sign in with a restaurant account to view transfer submissions.",
        loading: "Loading pending transfers...",
        empty: "There are no transfers waiting for review.",
        refresh: "Refresh",
        loadError: "Could not load transfer submissions. Check the session and permissions.",
        approved: "Transfer verified after matching the account statement.",
        rejected: "Transfer evidence rejected and the reason was recorded.",
        reviewError:
          "The transfer could not be updated. It may already be reviewed or may not match the expected amount.",
        pendingCount: "Pending transfers",
      };

  const loadSubmissions = useCallback(
    async (signal: AbortSignal) => {
      if (!canReview || status !== "signed-in" || !authConfig || !accessToken || !user?.id) {
        setSubmissions([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setFeedback(null);
      try {
        const result = await fetchRestaurantPaymentSubmissions(
          { ...authConfig, accessToken, userId: user.id },
          restaurant.id,
          { status: "submitted", limit: 100, signal },
        );
        if (!signal.aborted) setSubmissions(result);
      } catch {
        if (!signal.aborted) setFeedback({ kind: "error", message: copy.loadError });
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [accessToken, authConfig, canReview, copy.loadError, restaurant.id, status, user?.id],
  );

  useEffect(() => {
    if (!canReview || status !== "signed-in") {
      setSubmissions([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadSubmissions(controller.signal);
    return () => controller.abort();
  }, [canReview, loadSubmissions, retry, status]);

  async function onReview(
    submission: PaymentSubmission,
    review:
      | {
          status: "verified";
          verifiedReference: string;
          verifiedAmount: string;
          verifiedCurrencyCode: string;
        }
      | { status: "rejected"; reviewNote: string },
  ) {
    if (!authConfig || !accessToken || !user?.id || busySubmissionId) return;
    setBusySubmissionId(submission.id);
    setFeedback(null);
    try {
      await reviewPaymentSubmission(
        { ...authConfig, accessToken, userId: user.id },
        restaurant.id,
        submission.id,
        review,
      );
      setSubmissions((current) => current.filter((item) => item.id !== submission.id));
      setFeedback({
        kind: "success",
        message: review.status === "verified" ? copy.approved : copy.rejected,
      });
    } catch {
      setFeedback({ kind: "error", message: copy.reviewError });
    } finally {
      setBusySubmissionId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-primary">{copy.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{copy.subtitle}</p>
        </div>
        {canReview && status === "signed-in" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setRetry((value) => value + 1)}
            disabled={loading || busySubmissionId !== null}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {copy.refresh}
          </Button>
        ) : null}
      </div>

      {!canReview ? (
        <p className="mt-4 rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">
          {copy.disabled}
        </p>
      ) : status !== "signed-in" ? (
        <p className="mt-4 rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">
          {copy.signIn}
        </p>
      ) : (
        <>
          <p className="mt-4 text-xs font-semibold text-muted-foreground">
            {copy.pendingCount}: <span dir="ltr">{submissions.length}</span>
          </p>
          {feedback ? (
            <p
              role={feedback.kind === "error" ? "alert" : "status"}
              className={
                feedback.kind === "error"
                  ? "mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                  : "mt-3 rounded-lg border border-border bg-secondary/40 p-3 text-sm"
              }
            >
              {feedback.message}
            </p>
          ) : null}
          {loading ? (
            <p role="status" className="mt-4 rounded-xl bg-secondary/40 p-4 text-sm">
              {copy.loading}
            </p>
          ) : null}
          {!loading && submissions.length === 0 && feedback?.kind !== "error" ? (
            <p className="mt-4 rounded-xl border border-dashed border-input bg-secondary/30 p-5 text-center text-sm text-muted-foreground">
              {copy.empty}
            </p>
          ) : null}
          <div className="mt-4 space-y-3">
            {submissions.map((submission) => (
              <TransferSubmissionCard
                key={submission.id}
                submission={submission}
                config={{ ...authConfig!, accessToken: accessToken!, userId: user!.id }}
                isArabic={isArabic}
                currencyMinorUnits={restaurant.currency_minor_units}
                busy={busySubmissionId === submission.id}
                onReview={onReview}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
