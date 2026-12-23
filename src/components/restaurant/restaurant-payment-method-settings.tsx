import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Plus, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import {
  createRestaurantPaymentMethod,
  fetchRestaurantPaymentMethods,
  updateRestaurantPaymentMethod,
  type ManualTransferConfig,
  type RestaurantPaymentMethod,
  type RestaurantPaymentMethodInput,
  type RestaurantPaymentMethodType,
} from "@/lib/manual-transfer-payments";
import type { WorkspaceRestaurant } from "@/lib/restaurant-workspace";

type Props = {
  restaurant: WorkspaceRestaurant;
};

type Feedback = { kind: "error" | "success"; message: string } | null;

type MethodForm = {
  method_type: RestaurantPaymentMethodType;
  provider_name: string;
  display_label: string;
  account_holder_name: string;
  account_identifier: string;
  branch_id: string;
  instructions_ar: string;
  instructions_en: string;
};

const EMPTY_FORM: MethodForm = {
  method_type: "bank_transfer",
  provider_name: "",
  display_label: "",
  account_holder_name: "",
  account_identifier: "",
  branch_id: "",
  instructions_ar: "",
  instructions_en: "",
};

export function RestaurantPaymentMethodSettings({ restaurant }: Props) {
  const { locale } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const canManage = restaurant.role === "owner" || restaurant.role === "manager";
  const config = useMemo<ManualTransferConfig | null>(() => {
    if (!authConfig || !accessToken || !user?.id) return null;
    return { ...authConfig, accessToken, userId: user.id };
  }, [accessToken, authConfig, user?.id]);
  const [methods, setMethods] = useState<RestaurantPaymentMethod[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<MethodForm>(EMPTY_FORM);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busyMethodId, setBusyMethodId] = useState<string | null>(null);

  const copy = isArabic
    ? {
        title: "حسابات التحويل البنكي والمحافظ",
        subtitle:
          "أضف الحساب الذي يستقبل أموال الطلبات مباشرةً. لا تظهر الحسابات للعملاء إلا بعد تحقق مسؤول المنصة منها وتفعيلها.",
        signIn: "سجّل الدخول بحساب مالك أو مدير المطعم لإدارة حسابات التحويل.",
        readOnly: "يمكن للمالك والمدير فقط إضافة حسابات التحويل وتفعيلها.",
        add: "إضافة حساب تحويل",
        cancel: "إلغاء",
        type: "نوع الحساب",
        bank: "حساب بنكي",
        wallet: "محفظة إلكترونية",
        provider: "اسم البنك أو مزود المحفظة",
        label: "اسم ظاهر للعملاء (اختياري)",
        holder: "اسم صاحب الحساب",
        identifier: "رقم الحساب / IBAN / رقم المحفظة",
        branch: "الفرع",
        allBranches: "جميع الفروع",
        currency: "العملة",
        instructionsAr: "تعليمات التحويل بالعربية",
        instructionsEn: "تعليمات التحويل بالإنجليزية",
        save: "إرسال الحساب للمراجعة",
        saving: "جارٍ حفظ الحساب...",
        loading: "جارٍ تحميل حسابات التحويل...",
        refresh: "تحديث",
        empty: "لم تضف حسابات تحويل بعد.",
        awaiting: "بانتظار تحقق مسؤول المنصة",
        verifiedInactive: "تم التحقق — غير مفعّل",
        active: "مفعّل للعملاء",
        deactivate: "إيقاف الحساب",
        activate: "تفعيل للعملاء",
        success: "تم حفظ الحساب. لن يظهر للعملاء قبل أن يتحقق مسؤول المنصة من ملكيته.",
        activated: "تم تحديث حالة الحساب.",
        error: "تعذر حفظ التغيير. تحقق من صلاحيات الحساب والبيانات.",
        disabled: "لا يمكن تفعيل الحساب قبل اعتماده من مسؤول المنصة.",
        immutable:
          "لا يمكن تعديل هوية حساب موثّق. أضف حسابًا جديدًا إذا تغيرت بيانات البنك أو المحفظة.",
        note: "لا تُدخل كلمة مرور البنك أو رمز PIN أو OTP أو بيانات تسجيل الدخول. المطلوب فقط بيانات المستفيد التي يمكن مشاركتها للتحويل.",
      }
    : {
        title: "Bank and wallet destinations",
        subtitle:
          "Add the account that receives order funds directly. Customers will see it only after a platform administrator verifies and activates it.",
        signIn:
          "Sign in with a restaurant owner or manager account to manage transfer destinations.",
        readOnly: "Only restaurant owners and managers can add or activate transfer destinations.",
        add: "Add transfer destination",
        cancel: "Cancel",
        type: "Destination type",
        bank: "Bank account",
        wallet: "E-wallet",
        provider: "Bank or wallet provider",
        label: "Customer-facing label (optional)",
        holder: "Account holder name",
        identifier: "Account / IBAN / wallet identifier",
        branch: "Branch",
        allBranches: "All branches",
        currency: "Currency",
        instructionsAr: "Transfer instructions in Arabic",
        instructionsEn: "Transfer instructions in English",
        save: "Submit destination for review",
        saving: "Saving destination...",
        loading: "Loading transfer destinations...",
        refresh: "Refresh",
        empty: "No transfer destinations have been added yet.",
        awaiting: "Awaiting platform verification",
        verifiedInactive: "Verified — inactive",
        active: "Active for customers",
        deactivate: "Deactivate",
        activate: "Activate for customers",
        success:
          "Destination saved. It will not appear to customers until a platform administrator verifies ownership.",
        activated: "Destination status updated.",
        error: "The change could not be saved. Check the account permissions and details.",
        disabled: "A destination cannot be activated until a platform administrator approves it.",
        immutable:
          "A verified bank or wallet identity cannot be edited. Create a new destination if the account details change.",
        note: "Never enter bank passwords, wallet PINs, OTPs or login credentials. Only enter the beneficiary details needed to receive a transfer.",
      };

  const loadMethods = useCallback(
    async (signal: AbortSignal) => {
      if (!canManage || status !== "signed-in" || !config) {
        setMethods([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setFeedback(null);
      try {
        const result = await fetchRestaurantPaymentMethods(config, restaurant.id, { signal });
        if (!signal.aborted) setMethods(result);
      } catch {
        if (!signal.aborted) setFeedback({ kind: "error", message: copy.error });
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [canManage, config, copy.error, restaurant.id, status],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadMethods(controller.signal);
    return () => controller.abort();
  }, [loadMethods, retry]);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!config || !canManage) return;
    setSaving(true);
    setFeedback(null);
    const input: RestaurantPaymentMethodInput = {
      restaurant_id: restaurant.id,
      branch_id: form.branch_id || null,
      method_type: form.method_type,
      provider_name: form.provider_name.trim(),
      display_label: form.display_label.trim(),
      account_holder_name: form.account_holder_name.trim(),
      account_identifier: form.account_identifier.trim(),
      currency_code: restaurant.currency_code,
      instructions_ar: form.instructions_ar.trim(),
      instructions_en: form.instructions_en.trim(),
    };
    try {
      await createRestaurantPaymentMethod(config, input);
      setForm(EMPTY_FORM);
      setShowForm(false);
      setRetry((value) => value + 1);
      setFeedback({ kind: "success", message: copy.success });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setSaving(false);
    }
  }

  async function onToggle(method: RestaurantPaymentMethod) {
    if (!config || !canManage || !method.is_verified || busyMethodId) return;
    setBusyMethodId(method.id);
    setFeedback(null);
    try {
      const updated = await updateRestaurantPaymentMethod(config, restaurant.id, method.id, {
        is_active: !method.is_active,
      });
      setMethods((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setFeedback({ kind: "success", message: copy.activated });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setBusyMethodId(null);
    }
  }

  function updateField<K extends keyof MethodForm>(key: K, value: MethodForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-primary">{copy.title}</h2>
          <p className="mt-1 max-w-3xl text-xs leading-6 text-muted-foreground">{copy.subtitle}</p>
        </div>
        {canManage && status === "signed-in" ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRetry((value) => value + 1)}
              disabled={loading || saving}
            >
              <RefreshCw className="size-4" aria-hidden="true" /> {copy.refresh}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setShowForm((value) => !value)}
              disabled={saving}
            >
              <Plus className="size-4" aria-hidden="true" /> {copy.add}
            </Button>
          </div>
        ) : null}
      </div>

      {status !== "signed-in" ? (
        <p className="mt-4 rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">
          {copy.signIn}
        </p>
      ) : !canManage ? (
        <p className="mt-4 rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">
          {copy.readOnly}
        </p>
      ) : (
        <>
          <p className="mt-4 rounded-lg border border-border bg-secondary/30 p-3 text-xs leading-6 text-muted-foreground">
            {copy.note}
          </p>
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

          {showForm ? (
            <form
              onSubmit={(event) => void onCreate(event)}
              className="mt-5 grid gap-3 rounded-xl border border-border bg-secondary/20 p-4 md:grid-cols-2"
            >
              <div>
                <Label htmlFor="payment-method-type">{copy.type}</Label>
                <select
                  id="payment-method-type"
                  value={form.method_type}
                  onChange={(event) =>
                    updateField("method_type", event.target.value as RestaurantPaymentMethodType)
                  }
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="bank_transfer">{copy.bank}</option>
                  <option value="wallet_transfer">{copy.wallet}</option>
                </select>
              </div>
              <div>
                <Label htmlFor="payment-method-provider">{copy.provider}</Label>
                <Input
                  id="payment-method-provider"
                  value={form.provider_name}
                  onChange={(event) => updateField("provider_name", event.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                  className="mt-1 bg-background"
                />
              </div>
              <div>
                <Label htmlFor="payment-method-label">{copy.label}</Label>
                <Input
                  id="payment-method-label"
                  value={form.display_label}
                  onChange={(event) => updateField("display_label", event.target.value)}
                  maxLength={120}
                  className="mt-1 bg-background"
                />
              </div>
              <div>
                <Label htmlFor="payment-method-holder">{copy.holder}</Label>
                <Input
                  id="payment-method-holder"
                  value={form.account_holder_name}
                  onChange={(event) => updateField("account_holder_name", event.target.value)}
                  required
                  minLength={2}
                  maxLength={160}
                  className="mt-1 bg-background"
                />
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="payment-method-identifier">{copy.identifier}</Label>
                <Input
                  id="payment-method-identifier"
                  value={form.account_identifier}
                  onChange={(event) => updateField("account_identifier", event.target.value)}
                  required
                  minLength={3}
                  maxLength={160}
                  dir="ltr"
                  className="mt-1 bg-background"
                />
              </div>
              <div>
                <Label htmlFor="payment-method-branch">{copy.branch}</Label>
                <select
                  id="payment-method-branch"
                  value={form.branch_id}
                  onChange={(event) => updateField("branch_id", event.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">{copy.allBranches}</option>
                  {restaurant.branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {isArabic ? branch.name_ar : branch.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>{copy.currency}</Label>
                <Input
                  value={restaurant.currency_code}
                  readOnly
                  dir="ltr"
                  className="mt-1 bg-background"
                />
              </div>
              <div>
                <Label htmlFor="payment-method-instructions-ar">{copy.instructionsAr}</Label>
                <Textarea
                  id="payment-method-instructions-ar"
                  value={form.instructions_ar}
                  onChange={(event) => updateField("instructions_ar", event.target.value)}
                  maxLength={1200}
                  dir="rtl"
                  className="mt-1 bg-background"
                />
              </div>
              <div>
                <Label htmlFor="payment-method-instructions-en">{copy.instructionsEn}</Label>
                <Textarea
                  id="payment-method-instructions-en"
                  value={form.instructions_en}
                  onChange={(event) => updateField("instructions_en", event.target.value)}
                  maxLength={1200}
                  dir="ltr"
                  className="mt-1 bg-background"
                />
              </div>
              <div className="flex flex-wrap gap-2 md:col-span-2">
                <Button
                  type="submit"
                  disabled={
                    saving ||
                    !form.provider_name.trim() ||
                    !form.account_holder_name.trim() ||
                    !form.account_identifier.trim()
                  }
                >
                  {saving ? copy.saving : copy.save}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  {copy.cancel}
                </Button>
              </div>
            </form>
          ) : null}

          {loading ? (
            <p role="status" className="mt-4 rounded-xl bg-secondary/40 p-4 text-sm">
              {copy.loading}
            </p>
          ) : null}
          {!loading && methods.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-input bg-secondary/30 p-5 text-center text-sm text-muted-foreground">
              {copy.empty}
            </p>
          ) : null}
          <div className="mt-4 space-y-3">
            {methods.map((method) => {
              const statusLabel = !method.is_verified
                ? copy.awaiting
                : method.is_active
                  ? copy.active
                  : copy.verifiedInactive;
              return (
                <article
                  key={method.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{method.display_label || method.provider_name}</p>
                    <p className="mt-1 break-all text-xs text-muted-foreground" dir="ltr">
                      {method.account_holder_name} · {method.account_identifier}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-muted-foreground">
                      {statusLabel}
                    </p>
                  </div>
                  {method.is_verified ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={method.is_active ? "outline" : "default"}
                      disabled={saving || busyMethodId === method.id}
                      onClick={() => void onToggle(method)}
                    >
                      {method.is_active ? copy.deactivate : copy.activate}
                    </Button>
                  ) : null}
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
