import { useEffect, useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import {
  createWorkspaceRestaurant,
  fetchWorkspaceCurrencies,
  type RestaurantWorkspaceConfig,
  type WorkspaceCurrency,
} from "@/lib/restaurant-workspace";

type Props = {
  onCreated: () => void;
};

type FormState = {
  slug: string;
  name_ar: string;
  name_en: string;
  currency_code: string;
};

const EMPTY_FORM: FormState = {
  slug: "",
  name_ar: "",
  name_en: "",
  currency_code: "ILS",
};

export function RestaurantOnboardingForm({ onCreated }: Props) {
  const { locale } = useLocale();
  const { user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const userId = user?.id;
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [currencies, setCurrencies] = useState<WorkspaceCurrency[]>([]);
  const [loadingCurrencies, setLoadingCurrencies] = useState(true);
  const [currencyRetry, setCurrencyRetry] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copy = isArabic
    ? {
        title: "أنشئ مساحة مطعمك",
        description:
          "أدخل البيانات الأساسية. سيُضاف حسابك كمالك، ويمكنك إعداد الفروع والقائمة وساعات العمل بعد ذلك.",
        nameAr: "اسم المطعم بالعربية",
        nameEn: "اسم المطعم بالإنجليزية",
        slug: "الرابط المختصر للمطعم",
        slugHint: "أحرف إنجليزية صغيرة وأرقام وشرطات فقط، مثل gaza-kitchen.",
        currency: "عملة المطعم",
        loading: "جارٍ تحميل العملات...",
        retry: "إعادة المحاولة",
        submit: "إنشاء المطعم",
        submitting: "جارٍ إنشاء المطعم...",
        noCurrencies: "تعذر تحميل العملات المدعومة. أعد المحاولة.",
        error: "تعذر إنشاء المطعم. تحقق من البيانات وصلاحية الحساب ثم حاول مجدداً.",
        draft: "سيُنشأ المطعم كمسودة ولن يظهر للزوار قبل إكمال بياناته ونشره.",
      }
    : {
        title: "Create your restaurant workspace",
        description:
          "Enter the basics. Your account becomes the owner, then you can configure branches, menus and business hours.",
        nameAr: "Restaurant name in Arabic",
        nameEn: "Restaurant name in English",
        slug: "Restaurant URL slug",
        slugHint: "Use lowercase English letters, numbers and hyphens, for example gaza-kitchen.",
        currency: "Restaurant currency",
        loading: "Loading supported currencies...",
        retry: "Retry",
        submit: "Create restaurant",
        submitting: "Creating restaurant...",
        noCurrencies: "Supported currencies could not be loaded. Retry.",
        error:
          "Could not create the restaurant. Check the details and account permissions, then retry.",
        draft:
          "The restaurant starts as a draft and will not appear publicly until you finish its setup and publish it.",
      };

  const config = useMemo<RestaurantWorkspaceConfig | null>(() => {
    if (!authConfig || !accessToken || !userId) return null;
    return { ...authConfig, accessToken, userId };
  }, [accessToken, authConfig, userId]);

  useEffect(() => {
    if (!config) {
      setLoadingCurrencies(false);
      return;
    }
    const controller = new AbortController();
    let active = true;
    setLoadingCurrencies(true);
    fetchWorkspaceCurrencies(config, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setCurrencies(result);
        setForm((current) => ({
          ...current,
          currency_code: result.some((currency) => currency.code === current.currency_code)
            ? current.currency_code
            : (result.find((currency) => currency.code === "ILS")?.code ?? result[0]?.code ?? ""),
        }));
      })
      .catch(() => {
        if (active && !controller.signal.aborted) setCurrencies([]);
      })
      .finally(() => {
        if (active) setLoadingCurrencies(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [config, currencyRetry]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!config || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await createWorkspaceRestaurant(config, form);
      onCreated();
    } catch {
      setError(copy.error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-border bg-card p-5 md:p-7">
      <div className="max-w-2xl">
        <p className="eyebrow">DAWQLY · {isArabic ? "تسجيل مطعم" : "Restaurant onboarding"}</p>
        <h2 className="mt-3 text-xl font-bold text-primary md:text-2xl">{copy.title}</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">{copy.description}</p>
      </div>

      <form
        className="mt-6 grid gap-4 md:grid-cols-2"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <div className="space-y-2">
          <Label htmlFor="onboarding-name-ar">{copy.nameAr}</Label>
          <Input
            id="onboarding-name-ar"
            value={form.name_ar}
            onChange={(event) => update("name_ar", event.target.value)}
            maxLength={160}
            required
            autoComplete="organization"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="onboarding-name-en">{copy.nameEn}</Label>
          <Input
            id="onboarding-name-en"
            value={form.name_en}
            onChange={(event) => update("name_en", event.target.value)}
            maxLength={160}
            required
            autoComplete="organization"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="onboarding-slug">{copy.slug}</Label>
          <Input
            id="onboarding-slug"
            value={form.slug}
            onChange={(event) => update("slug", event.target.value.toLowerCase())}
            maxLength={80}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            title={copy.slugHint}
            required
            autoCapitalize="none"
            autoComplete="off"
            dir="ltr"
          />
          <p className="text-xs leading-5 text-muted-foreground">{copy.slugHint}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="onboarding-currency">{copy.currency}</Label>
          <select
            id="onboarding-currency"
            value={form.currency_code}
            onChange={(event) => update("currency_code", event.target.value)}
            disabled={loadingCurrencies || currencies.length === 0}
            required
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {currencies.map((currency) => (
              <option key={currency.code} value={currency.code}>
                {currency.code}
              </option>
            ))}
          </select>
          {loadingCurrencies ? (
            <p role="status" className="text-xs text-muted-foreground">
              {copy.loading}
            </p>
          ) : currencies.length === 0 ? (
            <div className="space-y-2">
              <p role="alert" className="text-xs text-destructive">
                {copy.noCurrencies}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCurrencyRetry((value) => value + 1)}
              >
                {copy.retry}
              </Button>
            </div>
          ) : null}
        </div>
        <p className="text-xs leading-6 text-muted-foreground md:col-span-2">{copy.draft}</p>
        {error ? (
          <p role="alert" className="text-sm text-destructive md:col-span-2">
            {error}
          </p>
        ) : null}
        <div className="md:col-span-2">
          <Button
            type="submit"
            disabled={!config || loadingCurrencies || currencies.length === 0 || submitting}
          >
            {submitting ? copy.submitting : copy.submit}
          </Button>
        </div>
      </form>
    </section>
  );
}
