import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createWorkspaceIngredient,
  createWorkspaceMenuItemIngredient,
  updateWorkspaceIngredient,
  updateWorkspaceMenuItemIngredient,
  type RestaurantWorkspaceConfig,
  type WorkspaceIngredient,
  type WorkspaceMenuItem,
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

const EMPTY_INGREDIENT = {
  name_ar: "",
  name_en: "",
  allergen_code: "",
};

export function RestaurantMenuItemIngredients({
  config,
  restaurantId,
  item,
  ingredients,
  isArabic,
  onRefresh,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [showNewIngredient, setShowNewIngredient] = useState(false);
  const [newIngredient, setNewIngredient] = useState(EMPTY_INGREDIENT);
  const [selectedIngredientId, setSelectedIngredientId] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const copy = isArabic
    ? {
        manage: "إدارة مكونات الوجبة",
        noIngredients: "لا توجد مكونات مرتبطة بهذه الوجبة.",
        ingredientLibrary: "مكتبة مكونات المطعم",
        attach: "ربط مكوّن موجود",
        choose: "اختر مكوّنًا",
        add: "ربط المكوّن",
        create: "إنشاء مكوّن جديد وربطه",
        nameAr: "اسم المكوّن بالعربية",
        nameEn: "اسم المكوّن بالإنجليزية",
        allergen: "رمز مسبّب الحساسية (اختياري)",
        save: "حفظ وربط",
        cancel: "إلغاء",
        removable: "يمكن للعميل إزالة هذا المكوّن",
        publishLink: "نشر المكوّن ضمن هذه الوجبة",
        unpublishLink: "إخفاء المكوّن من هذه الوجبة",
        publishIngredient: "نشر المكوّن في المكتبة",
        unpublishIngredient: "إلغاء نشر المكوّن",
        published: "منشور",
        draft: "مسودة",
        available: "ظاهر للعميل",
        hidden: "مخفي عن العميل",
        saved: "تم حفظ مكونات الوجبة.",
        error: "تعذر حفظ المكونات. تحقق من صلاحيات المطعم والبيانات.",
        noLibrary: "لا توجد مكونات في المكتبة. أنشئ مكوّنًا أولاً.",
        saving: "جارٍ الحفظ...",
      }
    : {
        manage: "Manage meal ingredients",
        noIngredients: "No ingredients are linked to this meal.",
        ingredientLibrary: "Restaurant ingredient library",
        attach: "Attach an existing ingredient",
        choose: "Choose an ingredient",
        add: "Attach ingredient",
        create: "Create and attach ingredient",
        nameAr: "Ingredient name in Arabic",
        nameEn: "Ingredient name in English",
        allergen: "Allergen code (optional)",
        save: "Save and attach",
        cancel: "Cancel",
        removable: "Customer may remove this ingredient",
        publishLink: "Publish ingredient on this meal",
        unpublishLink: "Hide ingredient from this meal",
        publishIngredient: "Publish ingredient in library",
        unpublishIngredient: "Unpublish ingredient",
        published: "Published",
        draft: "Draft",
        available: "Visible to customers",
        hidden: "Hidden from customers",
        saved: "Meal ingredients saved.",
        error: "Could not save ingredients. Check restaurant permissions and the supplied values.",
        noLibrary: "The ingredient library is empty. Create an ingredient first.",
        saving: "Saving...",
      };

  const linkedIds = new Set(item.ingredients.map((assignment) => assignment.ingredient_id));
  const unlinkedIngredients = ingredients.filter(
    (ingredient) => !linkedIds.has(ingredient.id),
  );

  async function runMutation(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await work();
      await onRefresh();
      setFeedback({ kind: "success", message: copy.saved });
    } catch {
      setFeedback({ kind: "error", message: copy.error });
    } finally {
      setBusy(false);
    }
  }

  async function attachExisting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ingredient = ingredients.find((entry) => entry.id === selectedIngredientId);
    if (!ingredient) return;
    await runMutation(async () => {
      await createWorkspaceMenuItemIngredient(config, restaurantId, item.id, ingredient, {
        is_removable: true,
        is_published: false,
      });
      setSelectedIngredientId("");
    });
  }

  async function createAndAttach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runMutation(async () => {
      const ingredient = await createWorkspaceIngredient(config, restaurantId, {
        name_ar: newIngredient.name_ar,
        name_en: newIngredient.name_en,
        allergen_code: newIngredient.allergen_code || null,
      });
      try {
        await createWorkspaceMenuItemIngredient(config, restaurantId, item.id, ingredient, {
          is_removable: true,
          is_published: false,
        });
      } catch (error) {
        // Keep the unpublished library record clean if its first meal assignment fails.
        throw error;
      }
      setNewIngredient(EMPTY_INGREDIENT);
      setShowNewIngredient(false);
    });
  }

  async function toggleAssignment(
    assignment: WorkspaceMenuItem["ingredients"][number],
    patch: { is_removable?: boolean; is_published?: boolean },
  ) {
    await runMutation(async () => {
      if (patch.is_published === true && !assignment.ingredient.is_published) {
        throw new Error("Publish the ingredient in the library first.");
      }
      await updateWorkspaceMenuItemIngredient(config, restaurantId, assignment, {
        is_removable: patch.is_removable ?? assignment.is_removable,
        is_published: patch.is_published ?? assignment.is_published,
      });
    });
  }

  async function toggleIngredient(ingredient: WorkspaceIngredient) {
    await runMutation(async () => {
      await updateWorkspaceIngredient(config, restaurantId, ingredient.id, {
        is_published: !ingredient.is_published,
      });
    });
  }

  return (
    <div className="mt-3 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">
          {item.ingredients.length} · {isArabic ? "مكوّنات" : "ingredients"}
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
              {copy.noIngredients}
            </p>
          ) : (
            item.ingredients.map((assignment) => (
              <section key={assignment.id} className="rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">
                      {isArabic
                        ? assignment.ingredient.name_ar
                        : assignment.ingredient.name_en}
                    </p>
                    {assignment.ingredient.allergen_code ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {assignment.ingredient.allergen_code}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {assignment.is_published && assignment.ingredient.is_published
                        ? copy.published
                        : copy.draft}
                      {" · "}
                      {assignment.is_removable ? copy.removable : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void toggleIngredient(assignment.ingredient)}
                      disabled={busy}
                    >
                      {assignment.ingredient.is_published
                        ? copy.unpublishIngredient
                        : copy.publishIngredient}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void toggleAssignment(assignment, {
                          is_published: !assignment.is_published,
                        })
                      }
                      disabled={busy || (!assignment.is_published && !assignment.ingredient.is_published)}
                    >
                      {assignment.is_published ? copy.unpublishLink : copy.publishLink}
                    </Button>
                  </div>
                </div>
                <label className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-primary"
                    checked={assignment.is_removable}
                    onChange={(event) =>
                      void toggleAssignment(assignment, {
                        is_removable: event.target.checked,
                      })
                    }
                    disabled={busy}
                  />
                  {copy.removable}
                </label>
                <p className="mt-2 text-xs text-muted-foreground">
                  {assignment.is_published && assignment.ingredient.is_published
                    ? copy.available
                    : copy.hidden}
                </p>
              </section>
            ))
          )}

          <section className="rounded-xl border border-border bg-secondary/20 p-3">
            <h4 className="text-sm font-semibold">{copy.ingredientLibrary}</h4>
            {unlinkedIngredients.length > 0 ? (
              <form onSubmit={(event) => void attachExisting(event)} className="mt-3 flex flex-wrap gap-2">
                <select
                  aria-label={copy.choose}
                  value={selectedIngredientId}
                  onChange={(event) => setSelectedIngredientId(event.target.value)}
                  className="min-h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm"
                  required
                >
                  <option value="">{copy.choose}</option>
                  {unlinkedIngredients.map((ingredient) => (
                    <option key={ingredient.id} value={ingredient.id}>
                      {isArabic ? ingredient.name_ar : ingredient.name_en}
                    </option>
                  ))}
                </select>
                <Button type="submit" size="sm" disabled={busy || !selectedIngredientId}>
                  {copy.add}
                </Button>
              </form>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">{copy.noLibrary}</p>
            )}

            {showNewIngredient ? (
              <form
                onSubmit={(event) => void createAndAttach(event)}
                className="mt-3 grid gap-2 rounded-lg bg-background p-3 sm:grid-cols-2"
              >
                <div>
                  <Label htmlFor={`ingredient-ar-${item.id}`}>{copy.nameAr}</Label>
                  <Input
                    id={`ingredient-ar-${item.id}`}
                    value={newIngredient.name_ar}
                    onChange={(event) =>
                      setNewIngredient((current) => ({ ...current, name_ar: event.target.value }))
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
                    value={newIngredient.name_en}
                    onChange={(event) =>
                      setNewIngredient((current) => ({ ...current, name_en: event.target.value }))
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
                    value={newIngredient.allergen_code}
                    onChange={(event) =>
                      setNewIngredient((current) => ({
                        ...current,
                        allergen_code: event.target.value,
                      }))
                    }
                    maxLength={80}
                  />
                </div>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? copy.saving : copy.save}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setShowNewIngredient(false);
                      setNewIngredient(EMPTY_INGREDIENT);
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
                onClick={() => setShowNewIngredient(true)}
                disabled={busy}
              >
                {copy.create}
              </Button>
            )}
          </section>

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
