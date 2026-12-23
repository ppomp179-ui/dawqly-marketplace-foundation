import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import {
  fetchPendingPaymentMethodVerifications,
  verifyRestaurantPaymentMethodOwnership,
  type ManualTransferConfig,
  type RestaurantPaymentMethod,
} from "@/lib/manual-transfer-payments";

type Props = {
  config: ManualTransferConfig;
};

export function PlatformAdminPaymentVerifications({ config }: Props) {
  const { locale } = useLocale();
  const isArabic = locale === "ar";
  const [methods, setMethods] = useState<RestaurantPaymentMethod[]>([]);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [confirmedIds, setConfirmedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const copy = isArabic
    ? {
        title: "اعتماد حسابات التحويل",
        description:
          "راجع ملكية حساب البنك أو المحفظة قبل توثيقه. الحسابات الموثّقة لا تظهر للعملاء حتى يفعّلها المطعم.",
        refresh: "تحديث",
        loading: "جارٍ تحميل الحسابات بانتظار التحقق...",
        empty: "لا توجد حسابات تحويل بانتظار اعتماد مسؤول المنصة.",
        restaurant: "معرّف المطعم",
        branch: "معرّف الفرع",
        holder: "صاحب الحساب",
        destination: "رقم الحساب / المحفظة",
        provider: "مزود الخدمة",
        bank: "تحويل بنكي",
        wallet: "محفظة إلكترونية",
        check: "أؤكد أنني تحققت بشكل مستقل من ملكية هذا الحساب وأنه يعود للمطعم المذكور.",
        verify: "توثيق ملكية الحساب",
        verifying: "جارٍ التوثيق...",
        saved: "تم توثيق الحساب. أصبح بإمكان المطعم تفعيله.",
        failed: "تعذر توثيق الحساب. قد يكون مسؤول آخر اعتمده بالفعل أو لا تملك الصلاحية.",
        warning:
          "لا توثّق الحساب اعتمادًا على رسالة المطعم أو لقطة شاشة فقط. تحقق من اسم المستفيد وملكية الحساب عبر إجراء معتمد خارج المنصة.",
      }
    : {
        title: "Verify merchant transfer destinations",
        description:
          "Confirm ownership of each bank or wallet account before verifying it. Verified destinations are still hidden from customers until the restaurant activates them.",
        refresh: "Refresh",
        loading: "Loading destinations awaiting verification...",
        empty: "No transfer destinations are awaiting platform verification.",
        restaurant: "Restaurant ID",
        branch: "Branch ID",
        holder: "Account holder",
        destination: "Account / wallet identifier",
        provider: "Provider",
        bank: "Bank transfer",
        wallet: "E-wallet",
        check: "I independently verified that this account belongs to the stated restaurant.",
        verify: "Verify account ownership",
        verifying: "Verifying...",
        saved: "Account ownership verified. The restaurant can now activate this destination.",
        failed:
          "The account could not be verified. Another admin may have processed it or access may be denied.",
        warning:
          "Do not verify a destination based only on a restaurant message or screenshot. Confirm beneficiary identity and account ownership through an approved out-of-band process.",
      };

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError(null);
    void fetchPendingPaymentMethodVerifications(config, { limit: 100, signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setMethods(result);
        setConfirmedIds([]);
      })
      .catch(() => {
        if (active && !controller.signal.aborted) {
          setMethods([]);
          setError(copy.failed);
        }
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [config, copy.failed, retry]);

  async function verify(method: RestaurantPaymentMethod) {
    if (!confirmedIds.includes(method.id) || busyId) return;
    setBusyId(method.id);
    setFeedback(null);
    setError(null);
    try {
      await verifyRestaurantPaymentMethodOwnership(config, method.restaurant_id, method.id);
      setMethods((current) => current.filter((item) => item.id !== method.id));
      setConfirmedIds((current) => current.filter((id) => id !== method.id));
      setFeedback(copy.saved);
    } catch {
      setError(copy.failed);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-primary">{copy.title}</h2>
          <p className="mt-1 max-w-3xl text-xs leading-6 text-muted-foreground">
            {copy.description}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setRetry((value) => value + 1)}
          disabled={loading || busyId !== null}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          {copy.refresh}
        </Button>
      </div>
      <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-6">
        {copy.warning}
      </p>
      {feedback ? (
        <p
          role="status"
          className="mt-3 rounded-lg border border-border bg-secondary/40 p-3 text-sm"
        >
          {feedback}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      {loading ? (
        <p role="status" className="mt-4 rounded-lg bg-secondary/40 p-4 text-sm">
          {copy.loading}
        </p>
      ) : null}
      {!loading && methods.length === 0 && !error ? (
        <p className="mt-4 rounded-xl border border-dashed border-input bg-secondary/30 p-5 text-center text-sm text-muted-foreground">
          {copy.empty}
        </p>
      ) : null}
      <div className="mt-4 space-y-3">
        {methods.map((method) => (
          <article key={method.id} className="rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />
              <p className="font-semibold">{method.display_label || method.provider_name}</p>
              <span className="rounded-full bg-secondary px-2 py-1 text-[11px] text-muted-foreground">
                {method.method_type === "bank_transfer" ? copy.bank : copy.wallet}
              </span>
            </div>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">{copy.restaurant}</dt>
                <dd className="mt-1 break-all font-mono" dir="ltr">
                  {method.restaurant_id}
                </dd>
              </div>
              {method.branch_id ? (
                <div>
                  <dt className="text-xs text-muted-foreground">{copy.branch}</dt>
                  <dd className="mt-1 break-all font-mono" dir="ltr">
                    {method.branch_id}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs text-muted-foreground">{copy.provider}</dt>
                <dd className="mt-1">{method.provider_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{copy.holder}</dt>
                <dd className="mt-1 font-semibold">{method.account_holder_name}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">{copy.destination}</dt>
                <dd className="mt-1 break-all font-mono" dir="ltr">
                  {method.account_identifier}
                </dd>
              </div>
            </dl>
            <label className="mt-4 flex items-start gap-3 rounded-lg bg-secondary/40 p-3 text-sm">
              <input
                type="checkbox"
                checked={confirmedIds.includes(method.id)}
                onChange={(event) =>
                  setConfirmedIds((current) =>
                    event.target.checked
                      ? [...current, method.id]
                      : current.filter((id) => id !== method.id),
                  )
                }
                className="mt-1 size-4 accent-primary"
              />
              <span>{copy.check}</span>
            </label>
            <Button
              type="button"
              className="mt-3 w-full sm:w-auto"
              disabled={!confirmedIds.includes(method.id) || busyId !== null}
              onClick={() => void verify(method)}
            >
              {busyId === method.id ? copy.verifying : copy.verify}
            </Button>
          </article>
        ))}
      </div>
    </section>
  );
}
