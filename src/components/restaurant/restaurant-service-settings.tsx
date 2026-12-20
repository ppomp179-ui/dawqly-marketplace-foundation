import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import {
  createWorkspaceBusinessHour,
  createWorkspaceDeliveryZone,
  deleteWorkspaceBusinessHour,
  deleteWorkspaceDeliveryZone,
  updateWorkspaceBusinessHour,
  updateWorkspaceDeliveryZone,
  type WorkspaceBusinessHour,
  type WorkspaceDeliveryZone,
  type WorkspaceRestaurant,
} from "@/lib/restaurant-workspace";

type Props = {
  restaurant: WorkspaceRestaurant;
  onRefresh: () => Promise<void>;
};

type Feedback = { kind: "error" | "success"; message: string } | null;

type HourForm = {
  branch_id: string;
  weekday: string;
  opens_at: string;
  closes_at: string;
  closes_next_day: boolean;
};

type ZoneForm = {
  branch_id: string;
  name_ar: string;
  name_en: string;
  delivery_fee: string;
  minimum_order: string;
};

const EMPTY_HOUR: HourForm = {
  branch_id: "",
  weekday: "0",
  opens_at: "09:00",
  closes_at: "17:00",
  closes_next_day: false,
};

const EMPTY_ZONE: ZoneForm = {
  branch_id: "",
  name_ar: "",
  name_en: "",
  delivery_fee: "0",
  minimum_order: "0",
};

export function RestaurantServiceSettings({ restaurant, onRefresh }: Props) {
  const { locale } = useLocale();
  const { user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const canManage = restaurant.role === "owner" || restaurant.role === "manager";
  const [hourForm, setHourForm] = useState<HourForm>(EMPTY_HOUR);
  const [zoneForm, setZoneForm] = useState<ZoneForm>(EMPTY_ZONE);
  const [editingHourId, setEditingHourId] = useState<string | null>(null);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: "hour" | "zone"; id: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const copy = isArabic
    ? {
        hours: "ساعات العمل",
        hoursDescription: "حدد أوقات عمل كل فرع حسب يوم الأسبوع والمنطقة الزمنية للفرع.",
        addHours: "إضافة فترة عمل",
        editHours: "تعديل",
        day: "اليوم",
        opens: "يفتح الساعة",
        closes: "يغلق الساعة",
        nextDay: "الإغلاق في اليوم التالي",
        saveHours: "حفظ أوقات العمل",
        cancel: "إلغاء",
        noHours: "لم تُضف ساعات عمل لهذا المطعم بعد.",
        zones: "مناطق التوصيل",
        zonesDescription: "حدد المناطق ورسوم التوصيل والحد الأدنى للطلب لكل فرع.",
        addZone: "إضافة منطقة",
        zoneAr: "اسم المنطقة بالعربية",
        zoneEn: "اسم المنطقة بالإنجليزية",
        fee: "رسوم التوصيل",
        minimum: "الحد الأدنى للطلب",
        saveZone: "حفظ المنطقة",
        noZones: "لم تُضف مناطق توصيل لهذا المطعم بعد.",
        branch: "الفرع",
        selectBranch: "اختر الفرع",
        published: "منشور",
        draft: "مسودة",
        publish: "نشر",
        unpublish: "إلغاء النشر",
        delete: "حذف",
        confirm: "تأكيد الحذف",
        keep: "إبقاء",
        saving: "جارٍ الحفظ...",
        readOnly: "يمكن للمالك والمدير فقط إدارة ساعات العمل ومناطق التوصيل.",
        signIn: "سجّل الدخول بحساب المطعم لإدارة إعدادات التشغيل.",
        saved: "تم حفظ الإعدادات.",
        error: "تعذر حفظ الإعدادات. تحقق من صلاحيات الحساب والبيانات.",
        chooseBranchFirst: "أضف فرعاً أولاً قبل إعداد ساعات العمل أو مناطق التوصيل.",
        weekdays: ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
        deleteQuestion: "هل تريد حذف هذا السجل؟",
      }
    : {
        hours: "Business hours",
        hoursDescription: "Set opening periods for each branch and weekday using its timezone.",
        addHours: "Add business hours",
        editHours: "Edit",
        day: "Weekday",
        opens: "Opens at",
        closes: "Closes at",
        nextDay: "Closes the next day",
        saveHours: "Save business hours",
        cancel: "Cancel",
        noHours: "No business hours have been added for this restaurant.",
        zones: "Delivery zones",
        zonesDescription: "Set delivery areas, delivery fees and minimum order amounts per branch.",
        addZone: "Add delivery zone",
        zoneAr: "Zone name in Arabic",
        zoneEn: "Zone name in English",
        fee: "Delivery fee",
        minimum: "Minimum order",
        saveZone: "Save zone",
        noZones: "No delivery zones have been added for this restaurant.",
        branch: "Branch",
        selectBranch: "Select a branch",
        published: "Published",
        draft: "Draft",
        publish: "Publish",
        unpublish: "Unpublish",
        delete: "Delete",
        confirm: "Confirm delete",
        keep: "Keep",
        saving: "Saving...",
        readOnly: "Only owners and managers can manage business hours and delivery zones.",
        signIn: "Sign in with a restaurant account to manage operational settings.",
        saved: "Settings saved.",
        error: "Could not save settings. Check account permissions and submitted values.",
        chooseBranchFirst: "Add a branch before configuring business hours or delivery zones.",
        weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        deleteQuestion: "Delete this record?",
      };

  const firstBranchId = restaurant.branches[0]?.id ?? "";

  useEffect(() => {
    setHourForm({ ...EMPTY_HOUR, branch_id: firstBranchId });
    setZoneForm({ ...EMPTY_ZONE, branch_id: firstBranchId });
    setEditingHourId(null);
    setEditingZoneId(null);
    setConfirmDelete(null);
    setFeedback(null);
  }, [restaurant.id, firstBranchId]);

  function getConfig() {
    if (!authConfig || !accessToken || !user?.id) return null;
    return { ...authConfig, accessToken, userId: user.id };
  }

  function resetHourForm() {
    setHourForm({ ...EMPTY_HOUR, branch_id: restaurant.branches[0]?.id ?? "" });
    setEditingHourId(null);
  }

  function resetZoneForm() {
    setZoneForm({ ...EMPTY_ZONE, branch_id: restaurant.branches[0]?.id ?? "" });
    setEditingZoneId(null);
  }

  function editHour(hour: WorkspaceBusinessHour) {
    setEditingHourId(hour.id);
    setHourForm({
      branch_id: hour.branch_id,
      weekday: String(hour.weekday),
      opens_at: hour.opens_at.slice(0, 5),
      closes_at: hour.closes_at.slice(0, 5),
      closes_next_day: hour.closes_next_day,
    });
    setFeedback(null);
  }

  function editZone(zone: WorkspaceDeliveryZone) {
    setEditingZoneId(zone.id);
    setZoneForm({
      branch_id: zone.branch_id,
      name_ar: zone.name_ar,
      name_en: zone.name_en,
      delivery_fee: zone.delivery_fee,
      minimum_order: zone.minimum_order,
    });
    setFeedback(null);
  }

  async function saveHour(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = getConfig();
    if (!config || !canManage || !hourForm.branch_id) return;
    setSaving(true);
    setFeedback(null);
    try {
      const input = {
        branch_id: hourForm.branch_id,
        weekday: Number(hourForm.weekday),
        opens_at: hourForm.opens_at,
        closes_at: hourForm.closes_at,
        closes_next_day: hourForm.closes_next_day,
        is_published: editingHourId
          ? (restaurant.businessHours.find((item) => item.id === editingHourId)?.is_published ??
            false)
          : false,
      };
      if (editingHourId) {
        await updateWorkspaceBusinessHour(config, restaurant.id, editingHourId, input);
      } else {
        await createWorkspaceBusinessHour(config, restaurant.id, input);
      }
      resetHourForm();
      await onRefresh();
      setFeedback({ kind: "success", message: copy.saved });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setSaving(false);
    }
  }

  async function saveZone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = getConfig();
    if (!config || !canManage || !zoneForm.branch_id) return;
    setSaving(true);
    setFeedback(null);
    try {
      const input = {
        ...zoneForm,
        is_published: editingZoneId
          ? (restaurant.deliveryZones.find((item) => item.id === editingZoneId)?.is_published ??
            false)
          : false,
      };
      if (editingZoneId) {
        await updateWorkspaceDeliveryZone(
          config,
          restaurant.id,
          editingZoneId,
          restaurant.currency_minor_units,
          input,
        );
      } else {
        await createWorkspaceDeliveryZone(
          config,
          restaurant.id,
          restaurant.currency_minor_units,
          input,
        );
      }
      resetZoneForm();
      await onRefresh();
      setFeedback({ kind: "success", message: copy.saved });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setSaving(false);
    }
  }

  async function toggleHour(hour: WorkspaceBusinessHour) {
    const config = getConfig();
    if (!config || !canManage || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateWorkspaceBusinessHour(config, restaurant.id, hour.id, {
        branch_id: hour.branch_id,
        weekday: hour.weekday,
        opens_at: hour.opens_at,
        closes_at: hour.closes_at,
        closes_next_day: hour.closes_next_day,
        is_published: !hour.is_published,
      });
      await onRefresh();
      setFeedback({ kind: "success", message: copy.saved });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setSaving(false);
    }
  }

  async function toggleZone(zone: WorkspaceDeliveryZone) {
    const config = getConfig();
    if (!config || !canManage || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateWorkspaceDeliveryZone(
        config,
        restaurant.id,
        zone.id,
        restaurant.currency_minor_units,
        {
          branch_id: zone.branch_id,
          name_ar: zone.name_ar,
          name_en: zone.name_en,
          delivery_fee: zone.delivery_fee,
          minimum_order: zone.minimum_order,
          is_published: !zone.is_published,
        },
      );
      await onRefresh();
      setFeedback({ kind: "success", message: copy.saved });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecord(kind: "hour" | "zone", id: string) {
    const config = getConfig();
    if (!config || !canManage || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      if (kind === "hour") {
        await deleteWorkspaceBusinessHour(config, restaurant.id, id);
      } else {
        await deleteWorkspaceDeliveryZone(config, restaurant.id, id);
      }
      setConfirmDelete(null);
      if (editingHourId === id) resetHourForm();
      if (editingZoneId === id) resetZoneForm();
      await onRefresh();
      setFeedback({ kind: "success", message: copy.saved });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setSaving(false);
    }
  }

  const branchName = (branchId: string) => {
    const branch = restaurant.branches.find((item) => item.id === branchId);
    return branch ? (isArabic ? branch.name_ar : branch.name_en) : "";
  };

  const formatTime = (value: string) => value.slice(0, 5);

  return (
    <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
      <div>
        <h2 className="text-xl font-bold text-primary">
          {isArabic ? "إعدادات التشغيل" : "Service settings"}
        </h2>
        <p className="mt-1 text-xs leading-6 text-muted-foreground">
          {isArabic
            ? "إدارة أوقات العمل ومناطق التوصيل مع الالتزام بصلاحيات المطعم."
            : "Manage business hours and delivery zones within restaurant permissions."}
        </p>
      </div>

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

      {restaurant.branches.length === 0 ? (
        <p className="mt-4 rounded-xl bg-secondary/50 p-4 text-sm text-muted-foreground">
          {copy.chooseBranchFirst}
        </p>
      ) : (
        <>
          <div className="mt-6 border-t border-border pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-primary">{copy.hours}</h3>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">
                  {copy.hoursDescription}
                </p>
              </div>
              {canManage ? (
                <Button size="sm" variant="outline" onClick={resetHourForm} disabled={saving}>
                  {copy.addHours}
                </Button>
              ) : null}
            </div>

            {canManage ? (
              <form
                onSubmit={saveHour}
                className="mt-4 grid gap-3 rounded-xl border border-border bg-secondary/30 p-4 md:grid-cols-2"
              >
                <div>
                  <Label htmlFor="service-hour-branch">{copy.branch}</Label>
                  <select
                    id="service-hour-branch"
                    className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={hourForm.branch_id}
                    onChange={(event) =>
                      setHourForm((current) => ({ ...current, branch_id: event.target.value }))
                    }
                    required
                  >
                    <option value="">{copy.selectBranch}</option>
                    {restaurant.branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {isArabic ? branch.name_ar : branch.name_en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="service-hour-weekday">{copy.day}</Label>
                  <select
                    id="service-hour-weekday"
                    className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={hourForm.weekday}
                    onChange={(event) =>
                      setHourForm((current) => ({ ...current, weekday: event.target.value }))
                    }
                  >
                    {copy.weekdays.map((day, index) => (
                      <option key={day} value={index}>
                        {day}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="service-hour-opens">{copy.opens}</Label>
                  <Input
                    id="service-hour-opens"
                    type="time"
                    value={hourForm.opens_at}
                    onChange={(event) =>
                      setHourForm((current) => ({ ...current, opens_at: event.target.value }))
                    }
                    required
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="service-hour-closes">{copy.closes}</Label>
                  <Input
                    id="service-hour-closes"
                    type="time"
                    value={hourForm.closes_at}
                    onChange={(event) =>
                      setHourForm((current) => ({ ...current, closes_at: event.target.value }))
                    }
                    required
                    className="mt-1 bg-background"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm md:col-span-2">
                  <input
                    type="checkbox"
                    checked={hourForm.closes_next_day}
                    onChange={(event) =>
                      setHourForm((current) => ({
                        ...current,
                        closes_next_day: event.target.checked,
                      }))
                    }
                  />
                  {copy.nextDay}
                </label>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? copy.saving : copy.saveHours}
                  </Button>
                  {editingHourId ? (
                    <Button type="button" variant="outline" onClick={resetHourForm}>
                      {copy.cancel}
                    </Button>
                  ) : null}
                </div>
              </form>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">{copy.readOnly}</p>
            )}

            {restaurant.businessHours.length === 0 ? (
              <p className="mt-4 rounded-xl bg-secondary/50 p-4 text-sm text-muted-foreground">
                {copy.noHours}
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {restaurant.businessHours.map((hour) => (
                  <article
                    key={hour.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {branchName(hour.branch_id)} · {copy.weekdays[hour.weekday]}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                        {formatTime(hour.opens_at)} – {formatTime(hour.closes_at)}
                        {hour.closes_next_day ? " (+1)" : ""}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {hour.is_published ? copy.published : copy.draft}
                      </p>
                    </div>
                    {canManage ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => editHour(hour)}
                          disabled={saving}
                        >
                          {copy.editHours}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void toggleHour(hour)}
                          disabled={saving}
                        >
                          {hour.is_published ? copy.unpublish : copy.publish}
                        </Button>
                        {confirmDelete?.kind === "hour" && confirmDelete.id === hour.id ? (
                          <>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => void deleteRecord("hour", hour.id)}
                              disabled={saving}
                            >
                              {copy.confirm}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setConfirmDelete(null)}
                            >
                              {copy.keep}
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmDelete({ kind: "hour", id: hour.id })}
                            disabled={saving}
                          >
                            {copy.delete}
                          </Button>
                        )}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 border-t border-border pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-primary">{copy.zones}</h3>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">
                  {copy.zonesDescription}
                </p>
              </div>
              {canManage ? (
                <Button size="sm" variant="outline" onClick={resetZoneForm} disabled={saving}>
                  {copy.addZone}
                </Button>
              ) : null}
            </div>

            {canManage ? (
              <form
                onSubmit={saveZone}
                className="mt-4 grid gap-3 rounded-xl border border-border bg-secondary/30 p-4 md:grid-cols-2"
              >
                <div className="md:col-span-2">
                  <Label htmlFor="service-zone-branch">{copy.branch}</Label>
                  <select
                    id="service-zone-branch"
                    className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={zoneForm.branch_id}
                    onChange={(event) =>
                      setZoneForm((current) => ({ ...current, branch_id: event.target.value }))
                    }
                    required
                  >
                    <option value="">{copy.selectBranch}</option>
                    {restaurant.branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {isArabic ? branch.name_ar : branch.name_en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="service-zone-ar">{copy.zoneAr}</Label>
                  <Input
                    id="service-zone-ar"
                    value={zoneForm.name_ar}
                    onChange={(event) =>
                      setZoneForm((current) => ({ ...current, name_ar: event.target.value }))
                    }
                    required
                    maxLength={160}
                    dir="rtl"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="service-zone-en">{copy.zoneEn}</Label>
                  <Input
                    id="service-zone-en"
                    value={zoneForm.name_en}
                    onChange={(event) =>
                      setZoneForm((current) => ({ ...current, name_en: event.target.value }))
                    }
                    required
                    maxLength={160}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="service-zone-fee">
                    {copy.fee} ({restaurant.currency_code})
                  </Label>
                  <Input
                    id="service-zone-fee"
                    inputMode="decimal"
                    value={zoneForm.delivery_fee}
                    onChange={(event) =>
                      setZoneForm((current) => ({ ...current, delivery_fee: event.target.value }))
                    }
                    required
                    maxLength={20}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="service-zone-minimum">
                    {copy.minimum} ({restaurant.currency_code})
                  </Label>
                  <Input
                    id="service-zone-minimum"
                    inputMode="decimal"
                    value={zoneForm.minimum_order}
                    onChange={(event) =>
                      setZoneForm((current) => ({ ...current, minimum_order: event.target.value }))
                    }
                    required
                    maxLength={20}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? copy.saving : copy.saveZone}
                  </Button>
                  {editingZoneId ? (
                    <Button type="button" variant="outline" onClick={resetZoneForm}>
                      {copy.cancel}
                    </Button>
                  ) : null}
                </div>
              </form>
            ) : null}

            {restaurant.deliveryZones.length === 0 ? (
              <p className="mt-4 rounded-xl bg-secondary/50 p-4 text-sm text-muted-foreground">
                {copy.noZones}
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {restaurant.deliveryZones.map((zone) => (
                  <article
                    key={zone.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {isArabic ? zone.name_ar : zone.name_en} · {branchName(zone.branch_id)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {copy.fee}: {zone.delivery_fee} {restaurant.currency_code}
                        {" · "}
                        {copy.minimum}: {zone.minimum_order} {restaurant.currency_code}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {zone.is_published ? copy.published : copy.draft}
                      </p>
                    </div>
                    {canManage ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => editZone(zone)}
                          disabled={saving}
                        >
                          {copy.editHours}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void toggleZone(zone)}
                          disabled={saving}
                        >
                          {zone.is_published ? copy.unpublish : copy.publish}
                        </Button>
                        {confirmDelete?.kind === "zone" && confirmDelete.id === zone.id ? (
                          <>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => void deleteRecord("zone", zone.id)}
                              disabled={saving}
                            >
                              {copy.confirm}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setConfirmDelete(null)}
                            >
                              {copy.keep}
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmDelete({ kind: "zone", id: zone.id })}
                            disabled={saving}
                          >
                            {copy.delete}
                          </Button>
                        )}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {!canManage ? (
        <p className="mt-4 text-xs leading-6 text-muted-foreground">{copy.readOnly}</p>
      ) : null}
    </section>
  );
}
