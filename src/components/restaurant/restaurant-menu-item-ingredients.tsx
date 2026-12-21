import { useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createWorkspaceIngredient,
  createWorkspaceMenuItemIngredient,
  deleteWorkspaceMenuItemIngredient,
  updateWorkspaceIngredient,
  updateWorkspaceMenuItemIngredient,
  type RestaurantWorkspaceConfig,
  type WorkspaceIngredient,
  type WorkspaceMenuItem,
  type WorkspaceMenuItemIngredient,
} from "@/lib/restaurant-workspace";

type Props = {
  config: RestaurantWorkspaceConfig;
  restaurantId: string;
  item: WorkspaceMenuItem;
  ingredients: WorkspaceIngredient[];
  isArabic: boolean;
  onRefresh: () => Promise<void>;
};

type Feedback = { kind: "success" | "error"; message: string } | null;

const EMPTY_FORM = { name_ar: "", name_en: "", allergen_code: "", is_removable: true };

export function RestaurantMenuItemIngredients({
  config,
  restaurantId,
  item,
  ingredients,
  isArabic,
  onRefresh,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newForm, setNewForm] = useState(EMPTY_FORM);
  const [selectedIngredientId, setSelectedIngredientId] = useState("");
  const [linkRemovable, setLinkRemovable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const copy = isArabic
    ? {
        manage: "إدارة مكونات الوجبة",
        count: "مكوّن",
        empty: "لم تتم إضافة مكونات أساسية لهذه الوجبة بعد.",
        ingredient: "المكوّن",
        addExisting: "ربط مكوّن موجود",
        addNew: "إنشاء مكوّن وربطه",
        newIngredient: "مكوّن جديد",
        nameAr: "اسم المكوّن بالعربية",
        nameEn: "اسم المكوّن بالإنجليزية",
        allergen: "رمز مسبّب الحساسية (اختياري)",
        removable: "يسمح للعميل بإزالته",
        link: "ربط بالوجبة",
        create: "إنشاء وربط",
        cancel: "إلغاء",
        publish: "إظهار للعميل",
        unpublish: "إخفاء عن العميل",
        removeLink: "إزالة من الوجبة",
        removableOn: "قابل للإزالة",
        fixed: "مكوّن أساسي",
        published: "منشور",
        draft: "مسودة",
        saved: "تم حفظ مكونات الوجبة.",
        error: "تعذر حفظ مكونات الوجبة. تحقق من صلاحيات المطعم ثم حاول مجددًا.",
        refreshError: "تم الحفظ، لكن تعذر تحديث لوحة المطعم. أعد تحميل الصفحة.",
        saving: "جارٍ الحفظ...",
        select: "اختر مكوّنًا",
        noneAvailable: "لا توجد مكونات أخرى غير مرتبطة بهذه الوجبة.",
      }
    : {
        manage: "Manage meal ingredients",
        count: "ingredients",
        empty: "No base ingredients have been added to this meal yet.",
        ingredient: "Ingredient",
        addExisting: "Link existing ingredient",
        addNew: "Create and link ingredient",
        newIngredient: "New ingredient",
        nameAr: "Ingredient name in Arabic",
        nameEn: "Ingredient name in English",
        allergen: "Allergen code (optional)",
        removable: "Customer may remove it",
        link: "Link to meal",
        create: "Create and link",
        cancel: "Cancel",
        publish: "Show to customers",
        unpublish: "Hide from customers",
        removeLink: "Remove from meal",
        removableOn: "Removable",
        fixed: "Base ingredient",
        published: "Published",
        draft: "Draft",
        saved: "Meal ingredients saved.",
        error: "Could not save meal ingredients. Check restaurant permissions and retry.",
        refreshError: "Saved, but the restaurant workspace could not refresh. Reload the page.",
        saving: "Saving...",
        select: "Choose an ingredient",
        noneAvailable: "No unlinked ingredients are available for this meal.",
      };

  const linkedIngredientIds = useMemo(
    () => new Set(item.ingredients.map((entry) => entry.ingredient_id)),
    [item.ingredients],
  );
  const availableIngredients = ingredients.filter(
    (ingredient) => !linkedIngredientIds.has(ingredient.id),
  );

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
      setFeedback({ kind: "error", message: copy.refreshError });
    } finally {
      setBusy(false);
    }
  }

  async function linkExisting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ingredient = availableIngredients.find((entry) => entry.id === selectedIngredientId);
    if (!ingredient) return;
    await runMutation(async () => {
      await createWorkspaceMenuItemIngredient(config, restaurantId, item.id, ingredient, {
        is_removable: linkRemovable,
        is_published: false,
      });
      setSelectedIngredientId("");
      setLinkRemovable(true);
    });
  }

  async function createAndLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runMutation(async () => {
      const ingredient = await createWorkspaceIngredient(config, restaurantId, {
        name_ar: newForm.name_ar,
        name_en: newForm.name_en,
        allergen_code: newForm.allergen_code || null,
        is_published: true,
      });
      await createWorkspaceMenuItemIngredient(config, restaurantId, item.id, ingredient, {
        is_removable: newForm.is_removable,
        is_published: false,
      });
      setNewForm(EMPTY_FORM);
      setShowNewForm(false);
    });
  }

  async function togglePublication(assignment: WorkspaceMenuItemIngredient) {
    const next = !assignment.is_published;
    await runMutation(async () => {
      if (next && !assignment.ingredient.is_published) {
        await updateWorkspaceIngredient(config, restaurantId, assignment.ingredient_id, {
          is_published: true,
        });
      }
      await updateWorkspaceMenuItemIngredient(config, restaurantId, assignment, {
        is_published: next,
      });
    });
  }

  async function toggleRemovable(assignment: WorkspaceMenuItemIngredient) {
    await runMutation(async () => {
      await updateWorkspaceMenuItemIngredient(config, restaurantId, assignment, {
        is_removable: !assignment.is_removable,
      });
    });
  }

  async function removeAssignment(assignment: WorkspaceMenuItemIngredient) {
    await runMutation(async () => {
      await deleteWorkspaceMenuItemIngredient(config, restaurantId, assignment);
    });
  }

  return (
    <div className="mt-3 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">
          {item.ingredients.length} · {copy.count}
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
          {item.ingredients.length === 0 ? (
            <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
              {copy.empty}
            </p>
          ) : (
            <div className="space-y-2">
              {item.ingredients.map((assignment) => (
                <div
                  key={assignment.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {isArabic ? assignment.ingredient.name_ar : assignment.ingredient.name_en}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {assignment.is_removable ? copy.removableOn : copy.fixed}
                      {" · "}
                      {assignment.is_published && assignment.ingredient.is_published
                        ? copy.published
                        : copy.draft}
                      {assignment.ingredient.allergen_code
                        ? ` · ${assignment.ingredient.allergen_code}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void toggleRemovable(assignment)}
                      disabled={busy}
                    >
                      {assignment.is_removable
                        ? isArabic
                          ? "تثبيت المكوّن"
                          : "Make fixed"
                        : isArabic
                          ? "السماح بالإزالة"
                          : "Allow removal"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void togglePublication(assignment)}
                      disabled={busy}
                    >
                      {assignment.is_published ? copy.unpublish : copy.publish}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void removeAssignment(assignment)}
                      disabled={busy}
                    >
                      {copy.removeLink}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(event) => void linkExisting(event)}
            className="grid gap-2 rounded-xl border border-border bg-secondary/30 p-3 sm:grid-cols-[1fr_auto]"
          >
            <div>
              <Label htmlFor={`ingredient-existing-${item.id}`}>{copy.addExisting}</Label>
              <select
                id={`ingredient-existing-${item.id}`}
                value={selectedIngredientId}
                onChange={(event) => setSelectedIngredientId(event.target.value)}
                disabled={busy || availableIngredients.length === 0}
                className="mt-2 min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">
                  {availableIngredients.length ? copy.select : copy.noneAvailable}
                </option>
                {availableIngredients.map((ingredient) => (
                  <option key={ingredient.id} value={ingredient.id}>
                    {isArabic ? ingredient.name_ar : ingredient.name_en}
                  </option>
                ))}
              </select>
              <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={linkRemovable}
                  onChange={(event) => setLinkRemovable(event.target.checked)}
                  disabled={busy}
                />
                {copy.removable}
              </label>
            </div>
            <div className="flex items-end">
              <Button type="submit" size="sm" disabled={busy || !selectedIngredientId}>
                {busy ? copy.saving : copy.link}
              </Button>
            </div>
          </form>

          {showNewForm ? (
            <form
              onSubmit={(event) => void createAndLink(event)}
              className="grid gap-2 rounded-xl border border-border bg-secondary/30 p-3 sm:grid-cols-2"
            >
              <p className="text-sm font-semibold sm:col-span-2">{copy.newIngredient}</p>
              <div>
                <Label htmlFor={`ingredient-ar-${item.id}`}>{copy.nameAr}</Label>
                <Input
                  id={`ingredient-ar-${item.id}`}
                  value={newForm.name_ar}
                  onChange={(event) =>
                    setNewForm((current) => ({ ...current, name_ar: event.target.value }))
                  }
                  maxLength={160}
                  required
                  dir="rtl"
                />
              </div>
              <div>
                <Label htmlFor={`ingredient-en-${item.id}`}>{copy.nameEn}</Label>
                <Input
                  id={`ingredient-en-${item.id}`}
                  value={newForm.name_en}
                  onChange={(event) =>
                    setNewForm((current) => ({ ...current, name_en: event.target.value }))
                  }
                  maxLength={160}
                  required
                  dir="ltr"
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor={`ingredient-allergen-${item.id}`}>{copy.allergen}</Label>
                <Input
                  id={`ingredient-allergen-${item.id}`}
                  value={newForm.allergen_code}
                  onChange={(event) =>
                    setNewForm((current) => ({ ...current, allergen_code: event.target.value }))
                  }
                  maxLength={80}
                  dir="ltr"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-2">
                <input
                  type="checkbox"
                  checked={newForm.is_removable}
                  onChange={(event) =>
                    setNewForm((current) => ({ ...current, is_removable: event.target.checked }))
                  }
                />
                {copy.removable}
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? copy.saving : copy.create}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowNewForm(false);
                    setNewForm(EMPTY_FORM);
                  }}
                  disabled={busy}
                >
                  {copy.cancel}
                </Button>
              </div>
            </form>
          ) : null}

          {!showNewForm ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowNewForm(true)}
              disabled={busy}
            >
              {copy.addNew}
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
