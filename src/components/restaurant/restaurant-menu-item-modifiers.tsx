import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrencyAmount } from "@/lib/money";
import {
  createWorkspaceMenuItemModifierGroup,
  createWorkspaceModifierGroup,
  deleteWorkspaceModifierGroup,
  createWorkspaceModifierOption,
  updateWorkspaceMenuItemModifierGroup,
  updateWorkspaceModifierGroup,
  updateWorkspaceModifierOption,
  type RestaurantWorkspaceConfig,
  type WorkspaceMenuItem,
  type WorkspaceMenuItemModifierGroup,
} from "@/lib/restaurant-workspace";

type Props = {
  config: RestaurantWorkspaceConfig;
  restaurantId: string;
  item: WorkspaceMenuItem;
  currencyCode: string;
  minorUnits: number;
  isArabic: boolean;
  onRefresh: () => Promise<void>;
};

type Feedback = { kind: "success" | "error"; message: string } | null;

const EMPTY_GROUP = {
  name_ar: "",
  name_en: "",
  min_selections: "0",
  max_selections: "1",
};

const EMPTY_OPTION = {
  name_ar: "",
  name_en: "",
  price_delta: "0",
};

export function RestaurantMenuItemModifiers({
  config,
  restaurantId,
  item,
  currencyCode,
  minorUnits,
  isArabic,
  onRefresh,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [groupForm, setGroupForm] = useState(EMPTY_GROUP);
  const [addingOptionTo, setAddingOptionTo] = useState<string | null>(null);
  const [optionForm, setOptionForm] = useState(EMPTY_OPTION);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupForm, setEditingGroupForm] = useState(EMPTY_GROUP);
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [editingOptionForm, setEditingOptionForm] = useState(EMPTY_OPTION);

  const copy = isArabic
    ? {
        manage: "إدارة خيارات الوجبة",
        group: "مجموعة خيارات",
        noGroups: "لا توجد خيارات مخصصة لهذه الوجبة.",
        addGroup: "إضافة مجموعة",
        groupAr: "اسم المجموعة بالعربية",
        groupEn: "اسم المجموعة بالإنجليزية",
        minimum: "الحد الأدنى للاختيارات",
        maximum: "الحد الأقصى للاختيارات",
        saveGroup: "حفظ المجموعة وربطها بالوجبة",
        cancel: "إلغاء",
        options: "الخيارات",
        addOption: "إضافة خيار",
        optionAr: "اسم الخيار بالعربية",
        optionEn: "اسم الخيار بالإنجليزية",
        priceDelta: "الزيادة على السعر",
        saveOption: "حفظ الخيار",
        publish: "نشر المجموعة",
        unpublish: "إيقاف ربط المجموعة",
        published: "منشور",
        draft: "مسودة",
        available: "متاح",
        unavailable: "غير متاح",
        publishOption: "نشر الخيار",
        unpublishOption: "إلغاء نشر الخيار",
        makeUnavailable: "إيقاف التوفر",
        makeAvailable: "تفعيل التوفر",
        requiredOptionsMissing:
          "انشر عددًا كافيًا من الخيارات المتاحة قبل نشر المجموعة؛ يجب أن يساوي العدد الحد الأدنى للاختيار.",
        saved: "تم حفظ خيارات الوجبة.",
        error: "تعذر حفظ الخيارات. تحقق من صلاحيات المطعم والبيانات ثم حاول مجددًا.",
        saving: "جارٍ الحفظ...",
        edit: "تعديل",
        saveChanges: "حفظ التعديلات",
        invalidLimits: "تأكد أن الحد الأدنى لا يتجاوز الحد الأقصى، وأن القيم بين 0 و50.",
        optionMinimumViolation:
          "لا يمكن تعطيل هذا الخيار أو إلغاء نشره؛ لأنه سيجعل عدد الخيارات المتاحة أقل من الحد الأدنى للمجموعة.",
        savedRefreshError: "تم حفظ التغيير، لكن تعذر تحديث البيانات. أعد تحميل لوحة المطعم.",
      }
    : {
        manage: "Manage meal options",
        group: "Option group",
        noGroups: "No custom option groups are linked to this menu item.",
        addGroup: "Add option group",
        groupAr: "Group name in Arabic",
        groupEn: "Group name in English",
        minimum: "Minimum selections",
        maximum: "Maximum selections",
        saveGroup: "Save group and link to meal",
        cancel: "Cancel",
        options: "Options",
        addOption: "Add option",
        optionAr: "Option name in Arabic",
        optionEn: "Option name in English",
        priceDelta: "Price increase",
        saveOption: "Save option",
        publish: "Publish group",
        unpublish: "Unlink group",
        published: "Published",
        draft: "Draft",
        available: "Available",
        unavailable: "Unavailable",
        publishOption: "Publish option",
        unpublishOption: "Unpublish option",
        makeUnavailable: "Disable availability",
        makeAvailable: "Enable availability",
        requiredOptionsMissing:
          "Publish enough available options before publishing this group. The count must meet the minimum selection requirement.",
        saved: "Meal options saved.",
        error:
          "Could not save options. Check restaurant permissions and the supplied values, then retry.",
        saving: "Saving...",
        edit: "Edit",
        saveChanges: "Save changes",
        invalidLimits:
          "The minimum must not exceed the maximum; both values must be between 0 and 50.",
        optionMinimumViolation:
          "This option cannot be disabled or unpublished because the group would have fewer available options than its minimum.",
        savedRefreshError:
          "The change was saved, but the workspace could not refresh. Reload the restaurant dashboard.",
      };

  async function runMutation(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await work();
    } catch {
      setFeedback({ kind: "error", message: copy.error });
      setBusy(false);
      return;
    }

    try {
      await onRefresh();
      setFeedback({ kind: "success", message: copy.saved });
    } catch {
      setFeedback({ kind: "error", message: copy.savedRefreshError });
    } finally {
      setBusy(false);
    }
  }

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const min = Number(groupForm.min_selections);
    const max = Number(groupForm.max_selections);
    if (
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      min < 0 ||
      max < 1 ||
      max > 50 ||
      min > max
    ) {
      setFeedback({ kind: "error", message: copy.invalidLimits });
      return;
    }
    await runMutation(async () => {
      const group = await createWorkspaceModifierGroup(config, restaurantId, {
        name_ar: groupForm.name_ar,
        name_en: groupForm.name_en,
        min_selections: min,
        max_selections: max,
      });
      try {
        await createWorkspaceMenuItemModifierGroup(
          config,
          restaurantId,
          item.id,
          group,
          item.modifier_groups.length,
        );
      } catch (error) {
        // Do not leave an unlinked group behind when the second half of creation fails.
        // A cleanup failure is tolerated; the tenant-scoped row remains unpublished.
        await deleteWorkspaceModifierGroup(config, restaurantId, group.id).catch(() => undefined);
        throw error;
      }
      setGroupForm(EMPTY_GROUP);
      setShowGroupForm(false);
    });
  }

  async function saveOption(event: FormEvent<HTMLFormElement>, groupId: string) {
    event.preventDefault();
    await runMutation(async () => {
      await createWorkspaceModifierOption(config, restaurantId, groupId, minorUnits, {
        name_ar: optionForm.name_ar,
        name_en: optionForm.name_en,
        price_delta: optionForm.price_delta,
      });
      setOptionForm(EMPTY_OPTION);
      setAddingOptionTo(null);
    });
  }

  async function toggleGroup(assignment: WorkspaceMenuItemModifierGroup) {
    const nextPublished = !assignment.is_published;
    await runMutation(async () => {
      if (nextPublished) {
        const eligibleOptions = assignment.group.options.filter(
          (option) => option.is_available && option.is_published,
        ).length;
        if (eligibleOptions < assignment.group.min_selections) {
          throw new Error(copy.requiredOptionsMissing);
        }
        if (!assignment.group.is_published) {
          await updateWorkspaceModifierGroup(config, restaurantId, assignment.group.id, {
            is_published: true,
          });
        }
      }
      await updateWorkspaceMenuItemModifierGroup(config, restaurantId, assignment, nextPublished);
    });
  }

  async function toggleOption(
    groupId: string,
    optionId: string,
    patch: { is_available?: boolean; is_published?: boolean },
  ) {
    const assignment = item.modifier_groups.find((entry) => entry.group.id === groupId);
    const currentOption = assignment?.group.options.find((entry) => entry.id === optionId);
    if (
      assignment?.is_published &&
      assignment.group.is_published &&
      currentOption &&
      (patch.is_available === false || patch.is_published === false)
    ) {
      const nextAvailableCount = assignment.group.options.filter((option) => {
        const isTarget = option.id === optionId;
        const isAvailable = isTarget
          ? (patch.is_available ?? option.is_available)
          : option.is_available;
        const isPublished = isTarget
          ? (patch.is_published ?? option.is_published)
          : option.is_published;
        return isAvailable && isPublished;
      }).length;
      if (nextAvailableCount < assignment.group.min_selections) {
        setFeedback({ kind: "error", message: copy.optionMinimumViolation });
        return;
      }
    }

    await runMutation(async () => {
      await updateWorkspaceModifierOption(
        config,
        restaurantId,
        groupId,
        optionId,
        minorUnits,
        patch,
      );
    });
  }

  function beginEditGroup(assignment: WorkspaceMenuItemModifierGroup) {
    setEditingGroupId(assignment.group.id);
    setEditingGroupForm({
      name_ar: assignment.group.name_ar,
      name_en: assignment.group.name_en,
      min_selections: String(assignment.group.min_selections),
      max_selections: String(assignment.group.max_selections),
    });
  }

  async function saveGroupEdit(
    event: FormEvent<HTMLFormElement>,
    assignment: WorkspaceMenuItemModifierGroup,
  ) {
    event.preventDefault();
    const min = Number(editingGroupForm.min_selections);
    const max = Number(editingGroupForm.max_selections);
    if (
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      min < 0 ||
      max < 1 ||
      max > 50 ||
      min > max
    ) {
      setFeedback({ kind: "error", message: copy.invalidLimits });
      return;
    }
    const eligibleOptions = assignment.group.options.filter(
      (option) => option.is_available && option.is_published,
    ).length;
    if (assignment.is_published && assignment.group.is_published && min > eligibleOptions) {
      setFeedback({ kind: "error", message: copy.requiredOptionsMissing });
      return;
    }
    await runMutation(async () => {
      await updateWorkspaceModifierGroup(config, restaurantId, assignment.group.id, {
        name_ar: editingGroupForm.name_ar,
        name_en: editingGroupForm.name_en,
        min_selections: min,
        max_selections: max,
      });
      setEditingGroupId(null);
    });
  }

  function beginEditOption(option: WorkspaceMenuItemModifierGroup["group"]["options"][number]) {
    setEditingOptionId(option.id);
    setEditingOptionForm({
      name_ar: option.name_ar,
      name_en: option.name_en,
      price_delta: option.price_delta,
    });
  }

  async function saveOptionEdit(
    event: FormEvent<HTMLFormElement>,
    groupId: string,
    optionId: string,
  ) {
    event.preventDefault();
    await runMutation(async () => {
      await updateWorkspaceModifierOption(config, restaurantId, groupId, optionId, minorUnits, {
        name_ar: editingOptionForm.name_ar,
        name_en: editingOptionForm.name_en,
        price_delta: editingOptionForm.price_delta,
      });
      setEditingOptionId(null);
    });
  }

  return (
    <div className="mt-3 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">
          {item.modifier_groups.length} · {copy.group}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setExpanded((value) => !value)}
          disabled={busy}
        >
          {copy.manage}
        </Button>
      </div>

      {expanded ? (
        <div className="mt-3 space-y-3">
          {item.modifier_groups.length === 0 ? (
            <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
              {copy.noGroups}
            </p>
          ) : (
            item.modifier_groups.map((assignment) => (
              <section key={assignment.id} className="rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold">
                      {isArabic ? assignment.group.name_ar : assignment.group.name_en}
                    </h4>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {assignment.group.min_selections}–{assignment.group.max_selections}
                      {" · "}
                      {assignment.is_published && assignment.group.is_published
                        ? copy.published
                        : copy.draft}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => beginEditGroup(assignment)}
                      disabled={busy || editingGroupId === assignment.group.id}
                    >
                      {copy.edit}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={assignment.is_published ? "outline" : "default"}
                      onClick={() => void toggleGroup(assignment)}
                      disabled={busy}
                    >
                      {assignment.is_published ? copy.unpublish : copy.publish}
                    </Button>
                  </div>
                </div>

                {editingGroupId === assignment.group.id ? (
                  <form
                    onSubmit={(event) => void saveGroupEdit(event, assignment)}
                    className="mt-3 grid gap-2 rounded-lg bg-secondary/30 p-3 sm:grid-cols-2"
                  >
                    <div>
                      <Label htmlFor={`modifier-group-edit-ar-${assignment.id}`}>
                        {copy.groupAr}
                      </Label>
                      <Input
                        id={`modifier-group-edit-ar-${assignment.id}`}
                        value={editingGroupForm.name_ar}
                        onChange={(event) =>
                          setEditingGroupForm((current) => ({
                            ...current,
                            name_ar: event.target.value,
                          }))
                        }
                        maxLength={160}
                        required
                        dir="rtl"
                      />
                    </div>
                    <div>
                      <Label htmlFor={`modifier-group-edit-en-${assignment.id}`}>
                        {copy.groupEn}
                      </Label>
                      <Input
                        id={`modifier-group-edit-en-${assignment.id}`}
                        value={editingGroupForm.name_en}
                        onChange={(event) =>
                          setEditingGroupForm((current) => ({
                            ...current,
                            name_en: event.target.value,
                          }))
                        }
                        maxLength={160}
                        required
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <Label htmlFor={`modifier-group-edit-min-${assignment.id}`}>
                        {copy.minimum}
                      </Label>
                      <Input
                        id={`modifier-group-edit-min-${assignment.id}`}
                        type="number"
                        min={0}
                        max={50}
                        value={editingGroupForm.min_selections}
                        onChange={(event) =>
                          setEditingGroupForm((current) => ({
                            ...current,
                            min_selections: event.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor={`modifier-group-edit-max-${assignment.id}`}>
                        {copy.maximum}
                      </Label>
                      <Input
                        id={`modifier-group-edit-max-${assignment.id}`}
                        type="number"
                        min={1}
                        max={50}
                        value={editingGroupForm.max_selections}
                        onChange={(event) =>
                          setEditingGroupForm((current) => ({
                            ...current,
                            max_selections: event.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      <Button type="submit" size="sm" disabled={busy}>
                        {busy ? copy.saving : copy.saveChanges}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingGroupId(null)}
                        disabled={busy}
                      >
                        {copy.cancel}
                      </Button>
                    </div>
                  </form>
                ) : null}

                <div className="mt-3 space-y-2">
                  {assignment.group.options.map((option) => (
                    <div key={option.id} className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/40 p-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {isArabic ? option.name_ar : option.name_en}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {formatCurrencyAmount(
                              option.price_delta,
                              currencyCode,
                              minorUnits,
                              isArabic ? "ar" : "en",
                            )}
                            {" · "}
                            {option.is_published ? copy.published : copy.draft}
                            {" · "}
                            {option.is_available ? copy.available : copy.unavailable}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => beginEditOption(option)}
                            disabled={busy || editingOptionId === option.id}
                          >
                            {copy.edit}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void toggleOption(assignment.group.id, option.id, {
                                is_published: !option.is_published,
                              })
                            }
                            disabled={busy}
                          >
                            {option.is_published ? copy.unpublishOption : copy.publishOption}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void toggleOption(assignment.group.id, option.id, {
                                is_available: !option.is_available,
                              })
                            }
                            disabled={busy}
                          >
                            {option.is_available ? copy.makeUnavailable : copy.makeAvailable}
                          </Button>
                        </div>
                      </div>
                      {editingOptionId === option.id ? (
                        <form
                          onSubmit={(event) =>
                            void saveOptionEdit(event, assignment.group.id, option.id)
                          }
                          className="mt-2 grid gap-2 rounded-lg bg-background p-3 sm:grid-cols-2"
                        >
                          <div>
                            <Label htmlFor={`modifier-option-edit-ar-${option.id}`}>
                              {copy.optionAr}
                            </Label>
                            <Input
                              id={`modifier-option-edit-ar-${option.id}`}
                              value={editingOptionForm.name_ar}
                              onChange={(event) =>
                                setEditingOptionForm((current) => ({
                                  ...current,
                                  name_ar: event.target.value,
                                }))
                              }
                              maxLength={160}
                              required
                              dir="rtl"
                            />
                          </div>
                          <div>
                            <Label htmlFor={`modifier-option-edit-en-${option.id}`}>
                              {copy.optionEn}
                            </Label>
                            <Input
                              id={`modifier-option-edit-en-${option.id}`}
                              value={editingOptionForm.name_en}
                              onChange={(event) =>
                                setEditingOptionForm((current) => ({
                                  ...current,
                                  name_en: event.target.value,
                                }))
                              }
                              maxLength={160}
                              required
                              dir="ltr"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <Label htmlFor={`modifier-option-edit-price-${option.id}`}>
                              {copy.priceDelta} ({currencyCode})
                            </Label>
                            <Input
                              id={`modifier-option-edit-price-${option.id}`}
                              inputMode="decimal"
                              value={editingOptionForm.price_delta}
                              onChange={(event) =>
                                setEditingOptionForm((current) => ({
                                  ...current,
                                  price_delta: event.target.value,
                                }))
                              }
                              maxLength={20}
                              required
                              dir="ltr"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2 sm:col-span-2">
                            <Button type="submit" size="sm" disabled={busy}>
                              {busy ? copy.saving : copy.saveChanges}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setEditingOptionId(null)}
                              disabled={busy}
                            >
                              {copy.cancel}
                            </Button>
                          </div>
                        </form>
                      ) : null}
                    </div>
                  ))}
                </div>

                {addingOptionTo                {addingOptionTo === assignment.group.id ? (
                  <form
                    onSubmit={(event) => void saveOption(event, assignment.group.id)}
                    className="mt-3 grid gap-2 rounded-lg bg-secondary/30 p-3 sm:grid-cols-2"
                  >
                    <div>
                      <Label htmlFor={`modifier-option-ar-${assignment.id}`}>{copy.optionAr}</Label>
                      <Input
                        id={`modifier-option-ar-${assignment.id}`}
                        value={optionForm.name_ar}
                        onChange={(event) =>
                          setOptionForm((current) => ({ ...current, name_ar: event.target.value }))
                        }
                        maxLength={160}
                        required
                        dir="rtl"
                      />
                    </div>
                    <div>
                      <Label htmlFor={`modifier-option-en-${assignment.id}`}>{copy.optionEn}</Label>
                      <Input
                        id={`modifier-option-en-${assignment.id}`}
                        value={optionForm.name_en}
                        onChange={(event) =>
                          setOptionForm((current) => ({ ...current, name_en: event.target.value }))
                        }
                        maxLength={160}
                        required
                        dir="ltr"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label htmlFor={`modifier-option-price-${assignment.id}`}>
                        {copy.priceDelta} ({currencyCode})
                      </Label>
                      <Input
                        id={`modifier-option-price-${assignment.id}`}
                        inputMode="decimal"
                        value={optionForm.price_delta}
                        onChange={(event) =>
                          setOptionForm((current) => ({
                            ...current,
                            price_delta: event.target.value,
                          }))
                        }
                        maxLength={20}
                        required
                        dir="ltr"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      <Button type="submit" size="sm" disabled={busy}>
                        {busy ? copy.saving : copy.saveOption}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAddingOptionTo(null);
                          setOptionForm(EMPTY_OPTION);
                        }}
                      >
                        {copy.cancel}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => {
                      setAddingOptionTo(assignment.group.id);
                      setOptionForm(EMPTY_OPTION);
                    }}
                    disabled={busy}
                  >
                    {copy.addOption}
                  </Button>
                )}
              </section>
            ))
          )}

          {showGroupForm ? (
            <form
              onSubmit={(event) => void saveGroup(event)}
              className="grid gap-2 rounded-xl border border-border bg-secondary/30 p-3 sm:grid-cols-2"
            >
              <div>
                <Label htmlFor={`modifier-group-ar-${item.id}`}>{copy.groupAr}</Label>
                <Input
                  id={`modifier-group-ar-${item.id}`}
                  value={groupForm.name_ar}
                  onChange={(event) =>
                    setGroupForm((current) => ({ ...current, name_ar: event.target.value }))
                  }
                  maxLength={160}
                  required
                  dir="rtl"
                />
              </div>
              <div>
                <Label htmlFor={`modifier-group-en-${item.id}`}>{copy.groupEn}</Label>
                <Input
                  id={`modifier-group-en-${item.id}`}
                  value={groupForm.name_en}
                  onChange={(event) =>
                    setGroupForm((current) => ({ ...current, name_en: event.target.value }))
                  }
                  maxLength={160}
                  required
                  dir="ltr"
                />
              </div>
              <div>
                <Label htmlFor={`modifier-group-min-${item.id}`}>{copy.minimum}</Label>
                <Input
                  id={`modifier-group-min-${item.id}`}
                  inputMode="numeric"
                  type="number"
                  min={0}
                  max={50}
                  value={groupForm.min_selections}
                  onChange={(event) =>
                    setGroupForm((current) => ({
                      ...current,
                      min_selections: event.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div>
                <Label htmlFor={`modifier-group-max-${item.id}`}>{copy.maximum}</Label>
                <Input
                  id={`modifier-group-max-${item.id}`}
                  inputMode="numeric"
                  type="number"
                  min={1}
                  max={50}
                  value={groupForm.max_selections}
                  onChange={(event) =>
                    setGroupForm((current) => ({
                      ...current,
                      max_selections: event.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? copy.saving : copy.saveGroup}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowGroupForm(false);
                    setGroupForm(EMPTY_GROUP);
                  }}
                >
                  {copy.cancel}
                </Button>
              </div>
            </form>
          ) : null}

          {!showGroupForm ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowGroupForm(true)}
              disabled={busy}
            >
              {copy.addGroup}
            </Button>
          ) : null}

          {feedback ? (
            <p
              role={feedback.kind === "error" ? "alert" : "status"}
              className={
                feedback.kind === "error"
                  ? "rounded-lg bg-destructive/10 p-3 text-xs text-destructive"
                  : "rounded-lg bg-secondary/60 p-3 text-xs text-muted-foreground"
              }
            >
              {feedback.message}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
