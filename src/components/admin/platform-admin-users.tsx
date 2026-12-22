import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  fetchPlatformAdminUsers,
  fetchPlatformRoleAudit,
  setPlatformAdminRole,
  type PlatformAdminConfig,
  type PlatformAdminUser,
  type PlatformRoleAuditEntry,
} from "@/lib/platform-admin";

type PlatformAdminUsersProps = {
  config: PlatformAdminConfig;
  isArabic: boolean;
  locale: string;
};

export function PlatformAdminUsers({ config, isArabic, locale }: PlatformAdminUsersProps) {
  const [users, setUsers] = useState<PlatformAdminUser[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [audit, setAudit] = useState<PlatformRoleAuditEntry[]>([]);

  const copy = isArabic
    ? {
        title: "المستخدمون وأدوار المنصة",
        description:
          "منح أو سحب دور مسؤول المنصة للحسابات الدائمة المسجلة. لا يمكن منح الدور لحساب ضيف، ولا يمكنك سحب دورك أنت. كل تغيير يُسجّل في سجل التدقيق.",
        search: "ابحث بالبريد أو الاسم أو معرف المستخدم",
        searchAction: "بحث",
        refresh: "تحديث",
        loading: "جارٍ تحميل المستخدمين...",
        empty: "لا يوجد مستخدمون يطابقون البحث الحالي.",
        grant: "منح دور مسؤول المنصة",
        revoke: "سحب دور مسؤول المنصة",
        saving: "جارٍ الحفظ...",
        adminBadge: "مسؤول منصة",
        anonymousBadge: "حساب ضيف",
        youBadge: "أنت",
        created: "تاريخ الإنشاء",
        page: "الصفحة",
        count: "حسابات في هذه الصفحة",
        previous: "السابق",
        next: "التالي",
        auditTitle: "آخر تغييرات أدوار المنصة",
        auditEmpty: "لا توجد تغييرات مسجلة بعد.",
        auditActionGrant: "منح دور مسؤول المنصة",
        auditActionRevoke: "سحب دور مسؤول المنصة",
        loadError: "تعذر تحميل قائمة المستخدمين. راجع صلاحيات المسؤول ثم حاول مجددًا.",
        actionError: "لم يتم تغيير الدور. قد يكون الحساب غير مؤهل أو لا تملك الصلاحية.",
        saved: "تم تحديث دور المستخدم.",
        unchanged: "الدور المطلوب مطبق بالفعل على هذا الحساب.",
        auditLoadError: "تعذر تحميل سجل التدقيق.",
      }
    : {
        title: "Users and platform roles",
        description:
          "Grant or revoke the platform administrator role for permanent registered accounts. Guest accounts cannot receive the role, you cannot revoke your own role, and every change is written to the audit trail.",
        search: "Search by email, name or user ID",
        searchAction: "Search",
        refresh: "Refresh",
        loading: "Loading users...",
        empty: "No users match the current search.",
        grant: "Grant platform admin",
        revoke: "Revoke platform admin",
        saving: "Saving...",
        adminBadge: "Platform admin",
        anonymousBadge: "Guest account",
        youBadge: "You",
        created: "Created",
        page: "Page",
        count: "Accounts on this page",
        previous: "Previous",
        next: "Next",
        auditTitle: "Recent platform role changes",
        auditEmpty: "No role changes recorded yet.",
        auditActionGrant: "Granted platform admin",
        auditActionRevoke: "Revoked platform admin",
        loadError: "Could not load the user list. Check administrator access and retry.",
        actionError:
          "The role was not changed. The account may not be eligible or you may lack permission.",
        saved: "The user role was updated.",
        unchanged: "The requested role is already set for this account.",
        auditLoadError: "Could not load the audit trail.",
      };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void fetchPlatformAdminUsers(config, { search, limit: 51, offset })
      .then((result) => {
        if (active) setUsers(result);
      })
      .catch(() => {
        if (active) {
          setUsers([]);
          setError(copy.loadError);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [config, copy.loadError, offset, refreshKey, search]);

  useEffect(() => {
    let active = true;
    void fetchPlatformRoleAudit(config, 20)
      .then((result) => {
        if (active) setAudit(result);
      })
      .catch(() => {
        if (active) setAudit([]);
      });
    return () => {
      active = false;
    };
  }, [config, refreshKey]);

  function submitSearch() {
    setOffset(0);
    setSearch(searchInput.trim());
    setFeedback(null);
  }

  async function changeRole(user: PlatformAdminUser) {
    if (busyUserId || user.is_anonymous || user.user_id === config.userId) return;
    const grant = !user.is_platform_admin;
    setBusyUserId(user.user_id);
    setError(null);
    setFeedback(null);
    try {
      const changed = await setPlatformAdminRole(config, user.user_id, grant);
      setFeedback(changed ? copy.saved : copy.unchanged);
      setRefreshKey((value) => value + 1);
    } catch {
      setError(copy.actionError);
    } finally {
      setBusyUserId(null);
    }
  }

  const pageNumber = Math.floor(offset / 50) + 1;
  const pageUsers = users.slice(0, 50);
  const hasNextPage = users.length > 50;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{copy.title}</CardTitle>
        <CardDescription className="leading-7">{copy.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <Input
            aria-label={copy.search}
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
        </div>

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
          <p className="text-sm text-muted-foreground">{copy.loading}</p>
        ) : pageUsers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{copy.empty}</p>
        ) : (
          <ul className="space-y-2">
            {pageUsers.map((user) => {
              const isSelf = user.user_id === config.userId;
              const canChange = !user.is_anonymous && !isSelf;
              return (
                <li
                  key={user.user_id}
                  className="flex flex-col gap-3 rounded-xl border border-border p-4 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold" dir="ltr">
                        {user.email || user.display_name || user.user_id}
                      </span>
                      {user.is_platform_admin ? (
                        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                          {copy.adminBadge}
                        </span>
                      ) : null}
                      {user.is_anonymous ? (
                        <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                          {copy.anonymousBadge}
                        </span>
                      ) : null}
                      {isSelf ? (
                        <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                          {copy.youBadge}
                        </span>
                      ) : null}
                    </div>
                    {user.display_name ? (
                      <p className="mt-1 text-sm text-muted-foreground">{user.display_name}</p>
                    ) : null}
                    <p className="mt-1 break-all text-xs text-muted-foreground" dir="ltr">
                      {user.user_id}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {copy.created}: {new Date(user.created_at).toLocaleDateString(locale)}
                    </p>
                  </div>
                  <Button
                    variant={user.is_platform_admin ? "outline" : "default"}
                    onClick={() => void changeRole(user)}
                    disabled={busyUserId !== null || !canChange}
                    title={!canChange ? copy.description : undefined}
                  >
                    {busyUserId === user.user_id
                      ? copy.saving
                      : user.is_platform_admin
                        ? copy.revoke
                        : copy.grant}
                  </Button>
                </li>
              );
            })}
          </ul>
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
            {copy.page} {pageNumber} · {copy.count}: {pageUsers.length}
          </span>
          <Button
            variant="outline"
            onClick={() => setOffset((value) => value + 50)}
            disabled={loading || !hasNextPage}
          >
            {copy.next}
          </Button>
        </div>

        <div className="border-t border-border pt-4">
          <h3 className="text-sm font-bold">{copy.auditTitle}</h3>
          {audit.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">{copy.auditEmpty}</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
              {audit.map((entry) => (
                <li key={entry.id} className="break-words">
                  <span className="font-semibold text-foreground">
                    {entry.action === "GRANT_ADMIN"
                      ? copy.auditActionGrant
                      : copy.auditActionRevoke}
                  </span>
                  {" · "}
                  <bdi dir="ltr">{entry.actor_user_id}</bdi>
                  {" → "}
                  <bdi dir="ltr">{entry.target_user_id}</bdi>
                  {" · "}
                  {new Date(entry.occurred_at).toLocaleString(locale)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
