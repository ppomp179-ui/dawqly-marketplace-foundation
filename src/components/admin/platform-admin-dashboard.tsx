import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PlatformAdminOverview } from "@/components/admin/platform-admin-overview";
import { PlatformAdminUsers } from "@/components/admin/platform-admin-users";
import { PlatformAdminPaymentVerifications } from "@/components/admin/platform-admin-payment-verifications";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import {
  fetchPlatformAdminRestaurants,
  isCurrentUserPlatformAdmin,
  setPlatformRestaurantPublication,
  type PlatformAdminConfig,
  type PlatformAdminRestaurant,
  type PlatformAdminStatusFilter,
} from "@/lib/platform-admin";

type AccessState = "checking" | "allowed" | "denied" | "error";

export function PlatformAdminDashboard() {
  const { locale } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const userId = user?.id;
  const isAnonymous = user?.is_anonymous === true;

  const config = useMemo<PlatformAdminConfig | null>(() => {
    if (!authConfig || !accessToken || !userId || isAnonymous) return null;
    return { ...authConfig, accessToken, userId };
  }, [accessToken, authConfig, isAnonymous, userId]);

  const [access, setAccess] = useState<AccessState>("checking");
  const [restaurants, setRestaurants] = useState<PlatformAdminRestaurant[]>([]);
  const [filter, setFilter] = useState<PlatformAdminStatusFilter>("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busyRestaurantId, setBusyRestaurantId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [accessRetry, setAccessRetry] = useState(0);

  const copy = isArabic
    ? {
        eyebrow: "DAWQLY · إدارة المنصة",
        title: "مركز إدارة ذوقلي",
        description: "مراجعة المطاعم المنشأة ومراقبة حالة ظهورها في دليل المطاعم العام.",
        checking: "جارٍ التحقق من صلاحيات مسؤول المنصة...",
        deniedTitle: "هذه الصفحة لمسؤولي المنصة فقط",
        denied:
          "يجب أن يكون حسابك معتمدًا بدور مسؤول المنصة. لا يمكن إنشاء هذه الصلاحية من واجهة المستخدم.",
        signIn: "سجّل الدخول بحساب مسؤول المنصة للوصول إلى هذه الصفحة.",
        accessError: "تعذر التحقق من صلاحيات حسابك. تحقق من الاتصال ثم أعد تحميل الصفحة.",
        status: "حالة النشر",
        all: "جميع المطاعم",
        published: "منشور",
        unpublished: "مسودة / غير منشور",
        search: "ابحث باسم المطعم أو رابطه",
        searchAction: "بحث",
        refresh: "تحديث",
        loading: "جارٍ تحميل المطاعم...",
        empty: "لا توجد مطاعم تطابق البحث الحالي.",
        publish: "اعتماد ونشر",
        unpublish: "إلغاء النشر",
        currency: "العملة",
        branches: "الفروع المنشورة",
        categories: "الأقسام المنشورة",
        menuItems: "الوجبات المنشورة والمتاحة",
        readyToPublish: "مستوفي لشروط النشر",
        incomplete: "غير جاهز للنشر. أكمل بيانات الفرع والقائمة والوجبات أولًا.",
        slug: "الرابط",
        created: "تاريخ التسجيل",
        count: "مطاعم في هذه الصفحة",
        page: "الصفحة",
        previous: "السابق",
        next: "التالي",
        saved: "تم تحديث حالة نشر المطعم.",
        loadError: "تعذر تحميل قائمة المطاعم. راجع صلاحيات المسؤول ثم حاول مجددًا.",
        actionError:
          "لم يتم تحديث حالة المطعم. قد لا يكون مستوفيًا لمتطلبات النشر أو لا تملك الصلاحية.",
        publishedNote:
          "لا يمكن نشر مطعم قبل وجود فرع منشور وقسم قائمة منشور ووجبة منشورة ومتاحة. يسجل النظام كل تغيير في سجل التدقيق.",
      }
    : {
        eyebrow: "DAWQLY · Platform administration",
        title: "DAWQLY control center",
        description:
          "Review restaurant workspaces and control their visibility in the public directory.",
        checking: "Verifying platform administrator permissions...",
        deniedTitle: "Platform administrators only",
        denied:
          "Your account must be trusted with the platform admin role. This permission cannot be created from the user interface.",
        signIn: "Sign in with an approved platform administrator account to access this page.",
        accessError:
          "Your platform permissions could not be verified. Check the connection and retry.",
        status: "Publication status",
        all: "All restaurants",
        published: "Published",
        unpublished: "Draft / unpublished",
        search: "Search restaurant name or slug",
        searchAction: "Search",
        refresh: "Refresh",
        loading: "Loading restaurants...",
        empty: "No restaurants match the current search.",
        publish: "Approve and publish",
        unpublish: "Unpublish",
        currency: "Currency",
        branches: "Published branches",
        categories: "Published categories",
        menuItems: "Published available meals",
        readyToPublish: "Meets publication requirements",
        incomplete: "Not ready to publish. Complete the branch, category and meal setup first.",
        slug: "Slug",
        created: "Created",
        count: "Restaurants on this page",
        page: "Page",
        previous: "Previous",
        next: "Next",
        saved: "Restaurant publication state updated.",
        loadError: "Could not load the restaurant directory. Check admin access and retry.",
        actionError:
          "The publication state was not changed. The restaurant may not meet the publication requirements.",
        publishedNote:
          "A restaurant cannot be published without a published branch, published menu category, and published available menu item. Every change is recorded in the audit log.",
      };

  useEffect(() => {
    let active = true;
    if (status !== "signed-in" || !userId || isAnonymous || !config) {
      setAccess(status === "loading" ? "checking" : "denied");
      setRestaurants([]);
      return () => {
        active = false;
      };
    }

    setAccess("checking");
    void isCurrentUserPlatformAdmin(config)
      .then((isAdmin) => {
        if (active) setAccess(isAdmin ? "allowed" : "denied");
      })
      .catch(() => {
        if (active) setAccess("error");
      });

    return () => {
      active = false;
    };
  }, [accessRetry, config, isAnonymous, status, userId]);

  useEffect(() => {
    if (access !== "allowed" || !config) return;
    let active = true;
    setLoading(true);
    setError(null);
    void fetchPlatformAdminRestaurants(config, {
      status: filter,
      search,
      limit: 51,
      offset,
    })
      .then((result) => {
        if (active) setRestaurants(result);
      })
      .catch(() => {
        if (active) {
          setRestaurants([]);
          setError(copy.loadError);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [access, config, copy.loadError, filter, offset, refreshKey, search]);

  function submitSearch() {
    setOffset(0);
    setSearch(searchInput.trim());
    setFeedback(null);
  }

  async function updatePublication(restaurant: PlatformAdminRestaurant) {
    if (!config || busyRestaurantId || (!restaurant.is_published && !restaurant.can_publish)) {
      return;
    }
    setBusyRestaurantId(restaurant.id);
    setError(null);
    setFeedback(null);
    try {
      await setPlatformRestaurantPublication(config, restaurant.id, !restaurant.is_published);
      setFeedback(copy.saved);
      setRefreshKey((value) => value + 1);
    } catch {
      setError(copy.actionError);
    } finally {
      setBusyRestaurantId(null);
    }
  }

  const pageNumber = Math.floor(offset / 50) + 1;
  const pageRestaurants = restaurants.slice(0, 50);
  const hasNextPage = restaurants.length > 50;

  return (
    <main className="container-shell min-h-[60vh] py-10 md:py-16">
      <header className="max-w-3xl">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1 className="mt-3 text-3xl font-bold text-primary md:text-5xl">{copy.title}</h1>
        <p className="mt-4 text-sm leading-7 text-muted-foreground">{copy.description}</p>
      </header>

      {access === "checking" ? (
        <Card className="mt-8">
          <CardContent className="p-6 text-sm text-muted-foreground">{copy.checking}</CardContent>
        </Card>
      ) : null}

      {access === "denied" ? (
        <Card className="mt-8 border-destructive/30">
          <CardHeader>
            <CardTitle>{copy.deniedTitle}</CardTitle>
            <CardDescription>{copy.signIn}</CardDescription>
          </CardHeader>
          <CardContent className="text-sm leading-7 text-muted-foreground">
            {copy.denied}
          </CardContent>
        </Card>
      ) : null}

      {access === "error" ? (
        <Card className="mt-8 border-destructive/30">
          <CardContent className="p-6">
            <p role="alert" className="text-sm leading-7 text-destructive">
              {copy.accessError}
            </p>
            <Button className="mt-4" variant="outline" onClick={() => setAccessRetry((v) => v + 1)}>
              {copy.refresh}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {access === "allowed" ? (
        <section className="mt-8 space-y-5">
          {config ? (
            <PlatformAdminOverview config={config} isArabic={isArabic} locale={locale} />
          ) : null}

          {config ? <PlatformAdminPaymentVerifications config={config} /> : null}

          <Card>
            <CardHeader>
              <CardTitle>{copy.status}</CardTitle>
              <CardDescription>{copy.publishedNote}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-[180px_minmax(0,1fr)_auto_auto]">
              <select
                aria-label={copy.status}
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value as PlatformAdminStatusFilter);
                  setOffset(0);
                }}
                className="min-h-10 rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="all">{copy.all}</option>
                <option value="published">{copy.published}</option>
                <option value="unpublished">{copy.unpublished}</option>
              </select>
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") submitSearch();
                }}
                placeholder={copy.search}
                maxLength={80}
              />
              <Button onClick={submitSearch} disabled={loading}>
                {copy.searchAction}
              </Button>
              <Button
                variant="outline"
                onClick={() => setRefreshKey((value) => value + 1)}
                disabled={loading}
              >
                {copy.refresh}
              </Button>
            </CardContent>
          </Card>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}
          {feedback ? (
            <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm">
              {feedback}
            </p>
          ) : null}

          {loading ? (
            <Card>
              <CardContent className="p-6 text-sm text-muted-foreground">
                {copy.loading}
              </CardContent>
            </Card>
          ) : pageRestaurants.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-muted-foreground">{copy.empty}</CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {pageRestaurants.map((restaurant) => (
                <Card key={restaurant.id}>
                  <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-foreground">
                          {isArabic ? restaurant.name_ar : restaurant.name_en}
                        </h2>
                        <span
                          className={
                            restaurant.is_published
                              ? "rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                              : "rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground"
                          }
                        >
                          {restaurant.is_published ? copy.published : copy.unpublished}
                        </span>
                      </div>
                      <p className="mt-2 break-all text-xs text-muted-foreground">
                        {copy.slug}: <bdi>{restaurant.slug}</bdi>
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {copy.currency}: <bdi>{restaurant.currency_code}</bdi>
                        {" · "}
                        {copy.created}: {new Date(restaurant.created_at).toLocaleDateString(locale)}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-lg bg-secondary px-2.5 py-1">
                          {copy.branches}: {restaurant.published_branch_count}
                        </span>
                        <span className="rounded-lg bg-secondary px-2.5 py-1">
                          {copy.categories}: {restaurant.published_category_count}
                        </span>
                        <span className="rounded-lg bg-secondary px-2.5 py-1">
                          {copy.menuItems}: {restaurant.publishable_menu_item_count}
                        </span>
                      </div>
                      <p
                        className={
                          restaurant.can_publish
                            ? "mt-2 text-xs font-semibold text-emerald-700"
                            : "mt-2 text-xs font-semibold text-amber-700"
                        }
                      >
                        {restaurant.can_publish ? copy.readyToPublish : copy.incomplete}
                      </p>
                    </div>
                    <Button
                      variant={restaurant.is_published ? "outline" : "default"}
                      onClick={() => void updatePublication(restaurant)}
                      disabled={
                        busyRestaurantId !== null ||
                        (!restaurant.is_published && !restaurant.can_publish)
                      }
                      title={
                        !restaurant.is_published && !restaurant.can_publish
                          ? copy.incomplete
                          : undefined
                      }
                    >
                      {busyRestaurantId === restaurant.id
                        ? isArabic
                          ? "جارٍ الحفظ..."
                          : "Saving..."
                        : restaurant.is_published
                          ? copy.unpublish
                          : copy.publish}
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={() => setOffset((value) => Math.max(0, value - 50))}
              disabled={loading || offset === 0}
            >
              {copy.previous}
            </Button>
            <span className="text-xs text-muted-foreground">
              {copy.page} {pageNumber} · {copy.count}: {pageRestaurants.length}
            </span>
            <Button
              variant="outline"
              onClick={() => setOffset((value) => value + 50)}
              disabled={loading || !hasNextPage}
            >
              {copy.next}
            </Button>
          </div>

          {config ? (
            <PlatformAdminUsers config={config} isArabic={isArabic} locale={locale} />
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
