import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  fetchPlatformAdminOperationalOverview,
  type PlatformAdminConfig,
  type PlatformAdminOperationalOverview,
} from "@/lib/platform-admin";

type OverviewMetric = Exclude<keyof PlatformAdminOperationalOverview, "generated_at">;

type PlatformAdminOverviewProps = {
  config: PlatformAdminConfig;
  isArabic: boolean;
  locale: string;
};

export function PlatformAdminOverview({ config, isArabic, locale }: PlatformAdminOverviewProps) {
  const [overview, setOverview] = useState<PlatformAdminOperationalOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const copy = isArabic
    ? {
        title: "التقارير التشغيلية",
        description:
          "ملخص مجمّع لأعداد المستخدمين والمطاعم والطلبات دون أي بيانات شخصية. تُحدَّث الأرقام عند الطلب.",
        refresh: "تحديث الأرقام",
        loading: "جارٍ تحميل الملخص التشغيلي...",
        error: "تعذر تحميل الملخص التشغيلي. راجع صلاحيات المسؤول ثم حاول مجددًا.",
        updated: "آخر تحديث",
        metrics: {
          registered_users: "الحسابات المسجلة",
          guest_accounts: "حسابات الضيف",
          platform_admins: "مسؤولو المنصة",
          restaurants_total: "إجمالي المطاعم",
          restaurants_published: "مطاعم منشورة",
          restaurants_unpublished: "مطاعم غير منشورة",
          restaurants_ready_to_publish: "جاهزة للنشر",
          orders_total: "إجمالي الطلبات",
          orders_pending: "طلبات جديدة",
          orders_in_progress: "قيد التنفيذ",
          orders_completed: "مكتملة",
          orders_cancelled: "ملغاة",
          orders_last_24h: "طلبات آخر 24 ساعة",
          orders_delivery: "طلبات توصيل",
          orders_dine_in: "طلبات داخل المطعم",
        },
      }
    : {
        title: "Operational reports",
        description:
          "Aggregate counters for accounts, restaurants and orders without personal data. Numbers refresh on request.",
        refresh: "Refresh numbers",
        loading: "Loading operational summary...",
        error: "Could not load the operational summary. Check administrator access and retry.",
        updated: "Last updated",
        metrics: {
          registered_users: "Registered accounts",
          guest_accounts: "Guest accounts",
          platform_admins: "Platform admins",
          restaurants_total: "Total restaurants",
          restaurants_published: "Published restaurants",
          restaurants_unpublished: "Unpublished restaurants",
          restaurants_ready_to_publish: "Ready to publish",
          orders_total: "Total orders",
          orders_pending: "New orders",
          orders_in_progress: "In progress",
          orders_completed: "Completed",
          orders_cancelled: "Cancelled",
          orders_last_24h: "Orders in last 24h",
          orders_delivery: "Delivery orders",
          orders_dine_in: "Dine-in orders",
        },
      };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void fetchPlatformAdminOperationalOverview(config)
      .then((result) => {
        if (active) setOverview(result);
      })
      .catch(() => {
        if (active) {
          setOverview(null);
          setError(copy.error);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [config, copy.error, refreshKey]);

  const keys = overview ? (Object.keys(copy.metrics) as OverviewMetric[]) : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{copy.title}</CardTitle>
        <CardDescription className="leading-7">{copy.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
          >
            {copy.refresh}
          </Button>
          {overview ? (
            <span className="text-xs text-muted-foreground">
              {copy.updated}: {new Date(overview.generated_at).toLocaleString(locale)}
            </span>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}

        {loading && !overview ? (
          <p className="text-sm text-muted-foreground">{copy.loading}</p>
        ) : overview ? (
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
            {keys.map((key) => (
              <div key={key} className="rounded-xl border border-border p-4">
                <dt className="text-xs text-muted-foreground">{copy.metrics[key]}</dt>
                <dd className="mt-1 text-2xl font-bold text-primary">
                  {overview[key].toLocaleString(locale)}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </CardContent>
    </Card>
  );
}
