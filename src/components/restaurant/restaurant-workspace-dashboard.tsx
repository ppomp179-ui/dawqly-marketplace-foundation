import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, ChevronDown, Edit3, Plus, RefreshCw, Store } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import { getLocation, isLocationId, locations, type LocationId } from "@/lib/i18n";
import { RestaurantOrderQueue } from "@/components/restaurant/restaurant-order-queue";
import { RestaurantPaymentMethodSettings } from "@/components/restaurant/restaurant-payment-method-settings";
import { RestaurantPaymentReviewQueue } from "@/components/restaurant/restaurant-payment-review-queue";
import { RestaurantMenuItemModifiers } from "@/components/restaurant/restaurant-menu-item-modifiers";
import { RestaurantMenuItemIngredients } from "@/components/restaurant/restaurant-menu-item-ingredients";
import { RestaurantOnboardingForm } from "@/components/restaurant/restaurant-onboarding-form";
import { RestaurantServiceSettings } from "@/components/restaurant/restaurant-service-settings";
import { RestaurantCatalogImageUploader } from "@/components/restaurant/restaurant-catalog-image-uploader";
import { formatCurrencyAmount } from "@/lib/money";
import {
  createWorkspaceBranch,
  createWorkspaceCategory,
  createWorkspaceMenuItem,
  fetchRestaurantWorkspace,
  isRestaurantOnboardingEnabled,
  updateWorkspaceBranch,
  updateWorkspaceCategory,
  updateWorkspaceMenuItem,
  updateWorkspaceRestaurantCoverImage,
  type RestaurantRole,
  type RestaurantWorkspaceConfig,
  type WorkspaceBranch,
  type WorkspaceCategory,
  type WorkspaceData,
  type WorkspaceMenuItem,
} from "@/lib/restaurant-workspace";

const RESTAURANT_ONBOARDING_ENABLED = isRestaurantOnboardingEnabled({
  VITE_DAWQLY_RESTAURANT_ONBOARDING_MODE: import.meta.env["VITE_DAWQLY_RESTAURANT_ONBOARDING_MODE"],
});

type Feedback = { kind: "success" | "error"; message: string } | null;

type BranchForm = {
  name_ar: string;
  name_en: string;
  public_address_ar: string;
  public_address_en: string;
  timezone: string;
  service_area: LocationId | "";
  accepts_dine_in: boolean;
};

type MenuForm = {
  category_id: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  price: string;
};

const EMPTY_MENU_FORM: MenuForm = {
  category_id: "",
  name_ar: "",
  name_en: "",
  description_ar: "",
  description_en: "",
  price: "",
};

export function RestaurantWorkspaceDashboard() {
  const { locale, localize } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const isArabic = locale === "ar";
  const userId = user?.id;
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [showBranchForm, setShowBranchForm] = useState(false);
  const [editingBranch, setEditingBranch] = useState<WorkspaceBranch | null>(null);
  const [branchForm, setBranchForm] = useState<BranchForm>({
    name_ar: "",
    name_en: "",
    public_address_ar: "",
    public_address_en: "",
    timezone: "Asia/Gaza",
    service_area: "",
    accepts_dine_in: false,
  });
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [categoryAr, setCategoryAr] = useState("");
  const [categoryEn, setCategoryEn] = useState("");
  const [editingCategory, setEditingCategory] = useState<WorkspaceCategory | null>(null);
  const [editingItem, setEditingItem] = useState<WorkspaceMenuItem | null>(null);
  const [menuForm, setMenuForm] = useState<MenuForm>(EMPTY_MENU_FORM);

  const copy = isArabic
    ? {
        eyebrow: "بوابة المطعم",
        title: "إدارة المطعم",
        description: "أدر قوائم المطعم المنشورة وبيانات الفروع ضمن الصلاحيات الممنوحة لحسابك.",
        signIn: "سجّل الدخول بحساب عضو المطعم للوصول إلى لوحة التشغيل.",
        authDisabled:
          "تسجيل الدخول غير مفعّل في إعدادات التطبيق. تبقى لوحة المطعم مغلقة في وضع العرض التجريبي.",
        loading: "جارٍ تحميل المطاعم والصلاحيات...",
        retry: "إعادة المحاولة",
        loadError: "تعذر تحميل مساحة عمل المطعم. تحقق من جلسة الحساب وصلاحيات العضوية.",
        noRestaurants: "لا توجد عضويات مطاعم مرتبطة بهذا الحساب.",
        noRestaurantsHint:
          "تُضاف عضوية المالك أو المدير أو المحرر عبر إجراء موثوق؛ لا يمكن منح صلاحية المطعم من الواجهة.",
        choose: "اختر المطعم",
        role: "دورك",
        owner: "مالك",
        manager: "مدير",
        editor: "محرر",
        published: "منشور للعامة",
        draft: "غير منشور",
        branches: "الفروع",
        addBranch: "إضافة فرع",
        editBranch: "تعديل الفرع",
        branchNameAr: "اسم الفرع بالعربية",
        branchNameEn: "اسم الفرع بالإنجليزية",
        branchAddressAr: "العنوان بالعربية",
        branchAddressEn: "العنوان بالإنجليزية",
        branchTimezone: "المنطقة الزمنية",
        branchServiceArea: "منطقة خدمة الفرع",
        chooseServiceArea: "اختر منطقة الخدمة",
        branchServiceAreaMissing: "لم تُحدد منطقة خدمة لهذا الفرع بعد. حدّد المنطقة قبل نشره.",
        serviceAreaRequired: "حدد منطقة الخدمة قبل حفظ الفرع.",
        acceptsDineIn: "استقبال طلبات داخل المطعم",
        dineInEnabled: "داخل المطعم متاح",
        dineInDisabled: "داخل المطعم متوقف",
        saveBranch: "حفظ الفرع",
        categories: "الأقسام",
        menuItems: "عناصر القائمة",
        addCategory: "إضافة قسم",
        editCategory: "تعديل القسم",
        categoryAr: "اسم القسم بالعربية",
        categoryEn: "اسم القسم بالإنجليزية",
        saveCategory: "حفظ القسم",
        cancel: "إلغاء",
        addItem: "إضافة وجبة",
        editItem: "تعديل الوجبة",
        category: "القسم",
        chooseCategory: "اختر القسم",
        itemAr: "اسم الوجبة بالعربية",
        itemEn: "اسم الوجبة بالإنجليزية",
        descriptionAr: "الوصف بالعربية",
        descriptionEn: "الوصف بالإنجليزية",
        price: "السعر",
        saveItem: "حفظ الوجبة",
        noCategories: "لا توجد أقسام بعد. أضف قسماً أولاً.",
        noItems: "لا توجد وجبات في هذا القسم.",
        all: "كل الأقسام",
        available: "متاحة",
        unavailable: "غير متاحة",
        makeAvailable: "تفعيل التوفر",
        makeUnavailable: "إيقاف التوفر",
        publish: "نشر",
        unpublish: "إلغاء النشر",
        publishedCategoryRequired: "انشر القسم أولاً قبل نشر الوجبة.",
        saved: "تم حفظ التغييرات.",
        saveError: "تعذر حفظ التغييرات. قد لا تسمح صلاحيات حسابك بهذه العملية.",
        publishedNote:
          "تغيير حالة النشر يؤثر في ظهور البيانات للزوار، وتتحقق قاعدة البيانات من الصلاحية.",
        branchAddress: "العنوان",
        noAddress: "لم يُحدد عنوان عام لهذا الفرع.",
        noBranches: "لا توجد فروع مسجلة.",
        menuEmpty: "قائمة المطعم فارغة حالياً.",
        currency: "العملة",
        refresh: "تحديث البيانات",
        loadingSave: "جارٍ الحفظ...",
        management: "إدارة المحتوى",
        accessReadOnly: "لا تتوفر صلاحية تعديل قائمة المطعم لهذا الدور.",
        branchesOwnerReadOnly: "يمكن للمالك والمدير إضافة الفروع وتعديلها وتحديد ظهورها للزوار.",
        branchesEditorReadOnly: "يمكن للمحرر مراجعة بيانات الفروع دون إدارتها.",
      }
    : {
        eyebrow: "Restaurant portal",
        title: "Restaurant workspace",
        description:
          "Manage published menu content and review branch information within your account role.",
        signIn: "Sign in with a restaurant member account to open the workspace.",
        authDisabled:
          "Authentication is disabled in app settings. The restaurant workspace stays closed in demo mode.",
        loading: "Loading restaurants and membership roles...",
        retry: "Retry",
        loadError:
          "Could not load the restaurant workspace. Check your session and membership permissions.",
        noRestaurants: "No restaurant memberships are linked to this account.",
        noRestaurantsHint:
          "Owner, manager or editor membership must be provisioned through a trusted workflow. The browser cannot grant itself restaurant access.",
        choose: "Choose restaurant",
        role: "Your role",
        owner: "Owner",
        manager: "Manager",
        editor: "Editor",
        published: "Published",
        draft: "Unpublished",
        branches: "Branches",
        addBranch: "Add branch",
        editBranch: "Edit branch",
        branchNameAr: "Branch name in Arabic",
        branchNameEn: "Branch name in English",
        branchAddressAr: "Address in Arabic",
        branchAddressEn: "Address in English",
        branchTimezone: "Timezone",
        branchServiceArea: "Branch service area",
        chooseServiceArea: "Choose a service area",
        branchServiceAreaMissing:
          "No service area has been assigned. Choose one before publishing this branch.",
        serviceAreaRequired: "Choose a service area before saving this branch.",
        acceptsDineIn: "Accept dine-in orders",
        dineInEnabled: "Dine-in enabled",
        dineInDisabled: "Dine-in disabled",
        saveBranch: "Save branch",
        categories: "Categories",
        menuItems: "Menu items",
        addCategory: "Add category",
        editCategory: "Edit category",
        categoryAr: "Category name in Arabic",
        categoryEn: "Category name in English",
        saveCategory: "Save category",
        cancel: "Cancel",
        addItem: "Add menu item",
        editItem: "Edit menu item",
        category: "Category",
        chooseCategory: "Choose a category",
        itemAr: "Item name in Arabic",
        itemEn: "Item name in English",
        descriptionAr: "Description in Arabic",
        descriptionEn: "Description in English",
        price: "Price",
        saveItem: "Save item",
        noCategories: "No categories yet. Add a category first.",
        noItems: "No menu items in this category.",
        all: "All categories",
        available: "Available",
        unavailable: "Unavailable",
        makeAvailable: "Mark available",
        makeUnavailable: "Mark unavailable",
        publish: "Publish",
        unpublish: "Unpublish",
        publishedCategoryRequired: "Publish the category before publishing this item.",
        saved: "Changes saved.",
        saveError: "Could not save changes. Your account role may not permit this operation.",
        publishedNote:
          "Publishing changes visitor visibility. The database rechecks authorization for every write.",
        branchAddress: "Address",
        noAddress: "No public address has been set for this branch.",
        noBranches: "No branches are registered.",
        menuEmpty: "The restaurant menu is currently empty.",
        currency: "Currency",
        refresh: "Refresh data",
        loadingSave: "Saving...",
        management: "Content management",
        accessReadOnly: "Menu editing is not available for this role.",
        branchesOwnerReadOnly:
          "Owners and managers can add branches, edit their details and control public visibility.",
        branchesEditorReadOnly: "Editors can review branch details but cannot manage branches.",
      };

  const roleName = (role: RestaurantRole) =>
    role === "owner" ? copy.owner : role === "manager" ? copy.manager : copy.editor;

  const loadWorkspace = useCallback(
    async (signal: AbortSignal) => {
      if (status !== "signed-in" || !userId || !authConfig || !accessToken) {
        setWorkspace(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setFeedback(null);
      try {
        const next = await fetchRestaurantWorkspace(
          { ...authConfig, accessToken, userId },
          { signal },
        );
        if (signal.aborted) return;
        setWorkspace(next);
        setSelectedRestaurantId((current) =>
          next.restaurants.some((restaurant) => restaurant.id === current)
            ? current
            : (next.restaurants[0]?.id ?? ""),
        );
        setSelectedCategoryId("all");
      } catch {
        if (!signal.aborted) {
          setWorkspace(null);
          setFeedback({ kind: "error", message: copy.loadError });
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [accessToken, authConfig, copy.loadError, status, userId],
  );

  useEffect(() => {
    if (status !== "signed-in") {
      setWorkspace(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadWorkspace(controller.signal);
    return () => controller.abort();
  }, [loadWorkspace, retry, status]);

  const restaurant = useMemo(
    () => workspace?.restaurants.find((item) => item.id === selectedRestaurantId) ?? null,
    [selectedRestaurantId, workspace],
  );

  const canManageMenu =
    restaurant?.role === "owner" || restaurant?.role === "manager" || restaurant?.role === "editor";

  const filteredItems = useMemo(() => {
    if (!restaurant) return [];
    if (selectedCategoryId === "all") return restaurant.menuItems;
    return restaurant.menuItems.filter((item) => item.category_id === selectedCategoryId);
  }, [restaurant, selectedCategoryId]);

  function getConfig(): RestaurantWorkspaceConfig | null {
    if (!authConfig || !accessToken || !userId) return null;
    return { ...authConfig, accessToken, userId };
  }

  const modifierConfig = getConfig();

  async function saveRestaurantCoverImage(path: string) {
    const config = getConfig();
    if (!config || !restaurant) throw new Error(copy.saveError);
    setSaving(true);
    try {
      await updateWorkspaceRestaurantCoverImage(config, restaurant.id, path);
      void reloadAfterMutation().catch(() => {
        setFeedback({ kind: "error", message: copy.saveError });
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveMenuItemImage(item: WorkspaceMenuItem, path: string) {
    const config = getConfig();
    if (!config || !restaurant) throw new Error(copy.saveError);
    setSaving(true);
    try {
      await updateWorkspaceMenuItem(
        config,
        restaurant.id,
        item.id,
        { image_path: path },
        restaurant.currency_minor_units,
      );
      void reloadAfterMutation().catch(() => {
        setFeedback({ kind: "error", message: copy.saveError });
      });
    } finally {
      setSaving(false);
    }
  }

  async function reloadAfterMutation(message = copy.saved) {
    const config = getConfig();
    if (!config) return;
    const next = await fetchRestaurantWorkspace(config);
    setWorkspace(next);
    setSelectedRestaurantId((current) =>
      next.restaurants.some((item) => item.id === current)
        ? current
        : (next.restaurants[0]?.id ?? ""),
    );
    setFeedback({ kind: "success", message });
  }

  function closeBranchForm() {
    setEditingBranch(null);
    setBranchForm({
      name_ar: "",
      name_en: "",
      public_address_ar: "",
      public_address_en: "",
      timezone: "Asia/Gaza",
      service_area: "",
      accepts_dine_in: true,
    });
    setShowBranchForm(false);
  }

  function beginEditBranch(branch: WorkspaceBranch) {
    setEditingBranch(branch);
    setBranchForm({
      name_ar: branch.name_ar,
      name_en: branch.name_en,
      public_address_ar: branch.public_address_ar,
      public_address_en: branch.public_address_en,
      timezone: branch.timezone,
      service_area: branch.service_area ?? "",
      accepts_dine_in: branch.accepts_dine_in,
    });
    setShowBranchForm(true);
    setFeedback(null);
  }

  async function onSaveBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = getConfig();
    if (!config || !restaurant || !canManageBranches) return;
    const serviceArea = branchForm.service_area;
    if (!isLocationId(serviceArea)) {
      setFeedback({ kind: "error", message: copy.serviceAreaRequired });
      return;
    }
    const branchInput = { ...branchForm, service_area: serviceArea };
    setSaving(true);
    setFeedback(null);
    try {
      if (editingBranch) {
        await updateWorkspaceBranch(config, restaurant.id, editingBranch.id, branchInput);
      } else {
        await createWorkspaceBranch(config, restaurant.id, branchInput);
      }
      closeBranchForm();
      await reloadAfterMutation();
    } catch {
      setFeedback({ kind: "error", message: copy.saveError });
    } finally {
      setSaving(false);
    }
  }

  async function toggleBranchPublication(branch: WorkspaceBranch) {
    const config = getConfig();
    if (!config || !restaurant || !canManageBranches) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateWorkspaceBranch(config, restaurant.id, branch.id, {
        is_published: !branch.is_published,
      });
      await reloadAfterMutation();
    } catch {
      setFeedback({ kind: "error", message: copy.saveError });
    } finally {
      setSaving(false);
    }
  }

  async function onSaveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = getConfig();
    if (!config || !restaurant) return;
    setSaving(true);
    setFeedback(null);
    try {
      if (editingCategory) {
        await updateWorkspaceCategory(config, restaurant.id, editingCategory.id, {
          name_ar: categoryAr,
          name_en: categoryEn,
        });
      } else {
        await createWorkspaceCategory(config, restaurant.id, {
          name_ar: categoryAr,
          name_en: categoryEn,
          sort_order: restaurant.categories.length,
          is_published: false,
        });
      }
      setCategoryAr("");
      setCategoryEn("");
      setEditingCategory(null);
      setShowCategoryForm(false);
      await reloadAfterMutation();
    } catch {
      setFeedback({ kind: "error", message: copy.saveError });
    } finally {
      setSaving(false);
    }
  }

  function beginEditCategory(category: WorkspaceCategory) {
    setEditingCategory(category);
    setCategoryAr(category.name_ar);
    setCategoryEn(category.name_en);
    setShowCategoryForm(true);
    setFeedback(null);
  }

  function closeCategoryForm() {
    setEditingCategory(null);
    setCategoryAr("");
    setCategoryEn("");
    setShowCategoryForm(false);
  }

  function beginCreateItem() {
    setEditingItem(null);
    setMenuForm({
      ...EMPTY_MENU_FORM,
      category_id:
        selectedCategoryId !== "all" ? selectedCategoryId : (restaurant?.categories[0]?.id ?? ""),
    });
    setFeedback(null);
  }

  function beginEditItem(item: WorkspaceMenuItem) {
    setEditingItem(item);
    setMenuForm({
      category_id: item.category_id,
      name_ar: item.name_ar,
      name_en: item.name_en,
      description_ar: item.description_ar,
      description_en: item.description_en,
      price: item.price,
    });
    setFeedback(null);
  }

  function closeItemForm() {
    setEditingItem(null);
    setMenuForm(EMPTY_MENU_FORM);
  }

  async function onSaveMenuItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = getConfig();
    if (!config || !restaurant) return;
    setSaving(true);
    setFeedback(null);
    try {
      if (editingItem) {
        await updateWorkspaceMenuItem(
          config,
          restaurant.id,
          editingItem.id,
          menuForm,
          restaurant.currency_minor_units,
        );
      } else {
        await createWorkspaceMenuItem(
          config,
          restaurant.id,
          restaurant.currency_minor_units,
          menuForm,
        );
      }
      closeItemForm();
      await reloadAfterMutation();
    } catch {
      setFeedback({ kind: "error", message: copy.saveError });
    } finally {
      setSaving(false);
    }
  }

  async function toggleMenuItem(item: WorkspaceMenuItem, field: "is_available" | "is_published") {
    const config = getConfig();
    if (!config || !restaurant) return;
    if (field === "is_published") {
      const category = restaurant.categories.find((entry) => entry.id === item.category_id);
      if (!item.is_published && (!category?.is_published || !restaurant.is_published)) {
        setFeedback({ kind: "error", message: copy.publishedCategoryRequired });
        return;
      }
    }
    setSaving(true);
    setFeedback(null);
    try {
      await updateWorkspaceMenuItem(
        config,
        restaurant.id,
        item.id,
        { [field]: !item[field] },
        restaurant.currency_minor_units,
      );
      await reloadAfterMutation();
    } catch {
      setFeedback({ kind: "error", message: copy.saveError });
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategory(category: WorkspaceCategory) {
    const config = getConfig();
    if (!config || !restaurant) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateWorkspaceCategory(config, restaurant.id, category.id, {
        is_published: !category.is_published,
      });
      await reloadAfterMutation();
    } catch {
      setFeedback({ kind: "error", message: copy.saveError });
    } finally {
      setSaving(false);
    }
  }

  const canManageBranches = restaurant?.role === "owner" || restaurant?.role === "manager";

  return (
    <main className="container-shell min-h-[60vh] py-10 md:py-16">
      <header className="max-w-3xl">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1 className="mt-3 text-3xl font-bold leading-tight text-primary md:text-5xl">
          {copy.title}
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted-foreground md:text-base">
          {copy.description}
        </p>
      </header>

      {status === "disabled" ? (
        <section className="mt-8 rounded-2xl border border-border bg-card p-6">
          <p className="font-semibold text-foreground">{copy.authDisabled}</p>
        </section>
      ) : null}

      {status === "loading" || loading ? (
        <p role="status" className="mt-8 rounded-2xl border border-border bg-card p-6 text-sm">
          {copy.loading}
        </p>
      ) : null}

      {status === "signed-out" ? (
        <section className="mt-8 rounded-2xl border border-border bg-card p-6">
          <p className="font-semibold text-foreground">{copy.signIn}</p>
        </section>
      ) : null}

      {feedback ? (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "error"
              ? "mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
              : "mt-6 rounded-xl border border-primary/20 bg-secondary p-4 text-sm text-primary"
          }
        >
          {feedback.message}
        </p>
      ) : null}

      {status === "signed-in" && !loading && workspace?.restaurants.length === 0 ? (
        <section className="mt-8 rounded-2xl border border-dashed border-input bg-card p-7 text-center">
          <Store className="mx-auto size-8 text-accent" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-bold text-primary">{copy.noRestaurants}</h2>
          {RESTAURANT_ONBOARDING_ENABLED ? (
            <RestaurantOnboardingForm onCreated={() => setRetry((value) => value + 1)} />
          ) : (
            <>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-muted-foreground">
                {copy.noRestaurantsHint}
              </p>
              <Button
                className="mt-5"
                variant="outline"
                onClick={() => setRetry((value) => value + 1)}
              >
                <RefreshCw aria-hidden="true" /> {copy.refresh}
              </Button>
            </>
          )}
        </section>
      ) : null}

      {restaurant ? (
        <section className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 md:p-5">
            <div className="min-w-0 flex-1">
              <Label htmlFor="workspace-restaurant">{copy.choose}</Label>
              <select
                id="workspace-restaurant"
                value={restaurant.id}
                onChange={(event) => {
                  setSelectedRestaurantId(event.target.value);
                  setSelectedCategoryId("all");
                  closeBranchForm();
                  closeCategoryForm();
                  closeItemForm();
                }}
                className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm font-semibold text-foreground md:max-w-xl"
              >
                {workspace?.restaurants.map((item) => (
                  <option key={item.id} value={item.id}>
                    {isArabic ? item.name_ar : item.name_en}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-secondary px-3 py-2 text-xs font-semibold">
                {copy.role}: {roleName(restaurant.role)}
              </span>
              <span className="rounded-full bg-secondary px-3 py-2 text-xs font-semibold">
                {restaurant.is_published ? copy.published : copy.draft}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetry((value) => value + 1)}
                disabled={loading || saving}
              >
                <RefreshCw aria-hidden="true" /> {copy.refresh}
              </Button>
            </div>
          </div>

          {canManageBranches && modifierConfig ? (
            <RestaurantCatalogImageUploader
              config={modifierConfig}
              restaurantId={restaurant.id}
              kind="restaurant-cover"
              currentPath={restaurant.cover_image_path}
              isArabic={isArabic}
              disabled={saving}
              onSaved={saveRestaurantCoverImage}
            />
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: copy.branches, value: restaurant.branches.length },
              { label: copy.categories, value: restaurant.categories.length },
              { label: copy.menuItems, value: restaurant.menuItems.length },
              { label: copy.currency, value: restaurant.currency_code },
            ].map((stat) => (
              <article key={stat.label} className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs text-muted-foreground">{stat.label}</p>
                <p className="mt-2 text-2xl font-bold text-primary" dir="auto">
                  {stat.value}
                </p>
              </article>
            ))}
          </div>

          <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-primary">{copy.branches}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {canManageBranches ? copy.branchesOwnerReadOnly : copy.branchesEditorReadOnly}
                </p>
              </div>
              {canManageBranches ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingBranch(null);
                    setBranchForm({
                      name_ar: "",
                      name_en: "",
                      public_address_ar: "",
                      public_address_en: "",
                      timezone: "Asia/Gaza",
                      service_area: "",
                      accepts_dine_in: true,
                    });
                    setShowBranchForm((current) => !current);
                  }}
                  disabled={saving}
                >
                  <Plus aria-hidden="true" /> {copy.addBranch}
                </Button>
              ) : null}
            </div>
            {showBranchForm ? (
              <form
                onSubmit={onSaveBranch}
                className="mt-5 grid gap-3 rounded-xl border border-border bg-secondary/30 p-4 md:grid-cols-2"
              >
                <div>
                  <Label htmlFor="workspace-branch-ar">{copy.branchNameAr}</Label>
                  <Input
                    id="workspace-branch-ar"
                    value={branchForm.name_ar}
                    onChange={(event) =>
                      setBranchForm((current) => ({ ...current, name_ar: event.target.value }))
                    }
                    required
                    maxLength={160}
                    dir="rtl"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="workspace-branch-en">{copy.branchNameEn}</Label>
                  <Input
                    id="workspace-branch-en"
                    value={branchForm.name_en}
                    onChange={(event) =>
                      setBranchForm((current) => ({ ...current, name_en: event.target.value }))
                    }
                    required
                    maxLength={160}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="workspace-branch-address-ar">{copy.branchAddressAr}</Label>
                  <Input
                    id="workspace-branch-address-ar"
                    value={branchForm.public_address_ar}
                    onChange={(event) =>
                      setBranchForm((current) => ({
                        ...current,
                        public_address_ar: event.target.value,
                      }))
                    }
                    maxLength={500}
                    dir="rtl"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="workspace-branch-address-en">{copy.branchAddressEn}</Label>
                  <Input
                    id="workspace-branch-address-en"
                    value={branchForm.public_address_en}
                    onChange={(event) =>
                      setBranchForm((current) => ({
                        ...current,
                        public_address_en: event.target.value,
                      }))
                    }
                    maxLength={500}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div className="md:col-span-2">
                  <Label htmlFor="workspace-branch-service-area">{copy.branchServiceArea}</Label>
                  <select
                    id="workspace-branch-service-area"
                    value={branchForm.service_area}
                    onChange={(event) =>
                      setBranchForm((current) => ({
                        ...current,
                        service_area: isLocationId(event.target.value) ? event.target.value : "",
                      }))
                    }
                    required
                    disabled={saving}
                    className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">{copy.chooseServiceArea}</option>
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {localize(location.label)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <Label htmlFor="workspace-branch-timezone">{copy.branchTimezone}</Label>
                  <Input
                    id="workspace-branch-timezone"
                    value={branchForm.timezone}
                    onChange={(event) =>
                      setBranchForm((current) => ({ ...current, timezone: event.target.value }))
                    }
                    required
                    maxLength={64}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div className="md:col-span-2 flex items-start gap-3 rounded-lg bg-background p-3">
                  <input
                    id="workspace-branch-dine-in"
                    type="checkbox"
                    checked={branchForm.accepts_dine_in}
                    onChange={(event) =>
                      setBranchForm((current) => ({
                        ...current,
                        accepts_dine_in: event.target.checked,
                      }))
                    }
                    className="mt-1 size-4 accent-primary"
                  />
                  <Label htmlFor="workspace-branch-dine-in" className="font-medium">
                    {copy.acceptsDineIn}
                  </Label>
                </div>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? copy.loadingSave : copy.saveBranch}
                  </Button>
                  <Button type="button" variant="outline" onClick={closeBranchForm}>
                    {copy.cancel}
                  </Button>
                </div>
              </form>
            ) : null}
            {restaurant.branches.length === 0 ? (
              <p className="mt-4 rounded-xl bg-secondary/50 p-4 text-sm text-muted-foreground">
                {copy.noBranches}
              </p>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {restaurant.branches.map((branch) => (
                  <article key={branch.id} className="rounded-xl border border-border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold">
                        {isArabic ? branch.name_ar : branch.name_en}
                      </h3>
                      <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold">
                        {branch.is_published ? copy.published : copy.draft}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {copy.branchAddress}:{" "}
                      {(isArabic ? branch.public_address_ar : branch.public_address_en) ||
                        copy.noAddress}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {copy.branchServiceArea}:{" "}
                      {branch.service_area
                        ? localize(getLocation(branch.service_area).label)
                        : copy.branchServiceAreaMissing}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {branch.accepts_dine_in ? copy.dineInEnabled : copy.dineInDisabled}
                    </p>
                    {canManageBranches ? (
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => beginEditBranch(branch)}
                          disabled={saving}
                        >
                          {copy.editBranch}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void toggleBranchPublication(branch)}
                          disabled={saving || (!branch.service_area && !branch.is_published)}
                        >
                          {branch.is_published ? copy.unpublish : copy.publish}
                        </Button>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>

          <RestaurantServiceSettings
            restaurant={restaurant}
            onRefresh={() => reloadAfterMutation()}
          />

          <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-primary">{copy.categories}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{copy.publishedNote}</p>
              </div>
              {canManageMenu ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingCategory(null);
                    setCategoryAr("");
                    setCategoryEn("");
                    setShowCategoryForm((current) => !current);
                  }}
                  disabled={saving}
                >
                  <Plus aria-hidden="true" /> {copy.addCategory}
                </Button>
              ) : null}
            </div>

            {showCategoryForm ? (
              <form
                onSubmit={onSaveCategory}
                className="mt-5 grid gap-3 rounded-xl border border-border bg-secondary/30 p-4 md:grid-cols-2"
              >
                <div>
                  <Label htmlFor="workspace-category-ar">{copy.categoryAr}</Label>
                  <Input
                    id="workspace-category-ar"
                    value={categoryAr}
                    onChange={(event) => setCategoryAr(event.target.value)}
                    required
                    maxLength={160}
                    dir="rtl"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="workspace-category-en">{copy.categoryEn}</Label>
                  <Input
                    id="workspace-category-en"
                    value={categoryEn}
                    onChange={(event) => setCategoryEn(event.target.value)}
                    required
                    maxLength={160}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? copy.loadingSave : copy.saveCategory}
                  </Button>
                  <Button type="button" variant="outline" onClick={closeCategoryForm}>
                    {copy.cancel}
                  </Button>
                </div>
              </form>
            ) : null}

            {restaurant.categories.length === 0 ? (
              <p className="mt-4 rounded-xl bg-secondary/50 p-4 text-sm text-muted-foreground">
                {copy.noCategories}
              </p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId("all")}
                  className={
                    selectedCategoryId === "all"
                      ? "rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                      : "rounded-full bg-secondary px-4 py-2 text-xs font-semibold"
                  }
                >
                  {copy.all}
                </button>
                {restaurant.categories.map((category) => (
                  <div
                    key={category.id}
                    className="flex items-center gap-1 rounded-full border border-border bg-background p-1"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId(category.id)}
                      aria-pressed={selectedCategoryId === category.id}
                      className={
                        selectedCategoryId === category.id
                          ? "rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                          : "rounded-full px-3 py-1.5 text-xs font-semibold"
                      }
                    >
                      {isArabic ? category.name_ar : category.name_en}
                    </button>
                    <span
                      title={category.is_published ? copy.published : copy.draft}
                      className={
                        category.is_published
                          ? "size-2 rounded-full bg-primary"
                          : "size-2 rounded-full bg-muted-foreground/50"
                      }
                    />
                    {canManageMenu ? (
                      <>
                        <button
                          type="button"
                          className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary"
                          aria-label={copy.editCategory}
                          onClick={() => beginEditCategory(category)}
                          disabled={saving}
                        >
                          <Edit3 className="size-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary"
                          aria-label={category.is_published ? copy.unpublish : copy.publish}
                          onClick={() => void toggleCategory(category)}
                          disabled={saving}
                        >
                          {category.is_published ? (
                            <ChevronDown className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Check className="size-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-primary">{copy.menuItems}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{copy.publishedNote}</p>
              </div>
              {canManageMenu && restaurant.categories.length > 0 ? (
                <Button size="sm" onClick={beginCreateItem} disabled={saving}>
                  <Plus aria-hidden="true" /> {copy.addItem}
                </Button>
              ) : null}
            </div>

            {editingItem !== null || menuForm.category_id !== "" ? (
              <form
                onSubmit={onSaveMenuItem}
                className="mt-5 grid gap-3 rounded-xl border border-border bg-secondary/30 p-4 md:grid-cols-2"
              >
                <div className="md:col-span-2">
                  <Label htmlFor="workspace-item-category">{copy.category}</Label>
                  <select
                    id="workspace-item-category"
                    className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={menuForm.category_id}
                    onChange={(event) =>
                      setMenuForm((current) => ({ ...current, category_id: event.target.value }))
                    }
                    required
                  >
                    <option value="">{copy.chooseCategory}</option>
                    {restaurant.categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {isArabic ? category.name_ar : category.name_en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="workspace-item-ar">{copy.itemAr}</Label>
                  <Input
                    id="workspace-item-ar"
                    value={menuForm.name_ar}
                    onChange={(event) =>
                      setMenuForm((current) => ({ ...current, name_ar: event.target.value }))
                    }
                    required
                    maxLength={160}
                    dir="rtl"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="workspace-item-en">{copy.itemEn}</Label>
                  <Input
                    id="workspace-item-en"
                    value={menuForm.name_en}
                    onChange={(event) =>
                      setMenuForm((current) => ({ ...current, name_en: event.target.value }))
                    }
                    required
                    maxLength={160}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="workspace-item-price">
                    {copy.price} {restaurant.currency_code}
                  </Label>
                  <Input
                    id="workspace-item-price"
                    inputMode="decimal"
                    value={menuForm.price}
                    onChange={(event) =>
                      setMenuForm((current) => ({ ...current, price: event.target.value }))
                    }
                    required
                    maxLength={20}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="workspace-item-description-ar">{copy.descriptionAr}</Label>
                  <Textarea
                    id="workspace-item-description-ar"
                    value={menuForm.description_ar}
                    onChange={(event) =>
                      setMenuForm((current) => ({ ...current, description_ar: event.target.value }))
                    }
                    maxLength={2000}
                    dir="rtl"
                    className="mt-1 bg-background"
                  />
                </div>
                <div>
                  <Label htmlFor="workspace-item-description-en">{copy.descriptionEn}</Label>
                  <Textarea
                    id="workspace-item-description-en"
                    value={menuForm.description_en}
                    onChange={(event) =>
                      setMenuForm((current) => ({ ...current, description_en: event.target.value }))
                    }
                    maxLength={2000}
                    dir="ltr"
                    className="mt-1 bg-background"
                  />
                </div>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? copy.loadingSave : copy.saveItem}
                  </Button>
                  <Button type="button" variant="outline" onClick={closeItemForm}>
                    {copy.cancel}
                  </Button>
                </div>
              </form>
            ) : null}

            {restaurant.categories.length === 0 ? (
              <p className="mt-4 rounded-xl bg-secondary/50 p-4 text-sm text-muted-foreground">
                {copy.noCategories}
              </p>
            ) : filteredItems.length === 0 ? (
              <p className="mt-4 rounded-xl bg-secondary/50 p-4 text-sm text-muted-foreground">
                {copy.noItems}
              </p>
            ) : (
              <div className="mt-5 grid gap-3 lg:grid-cols-2">
                {filteredItems.map((item) => {
                  const category = restaurant.categories.find(
                    (entry) => entry.id === item.category_id,
                  );
                  return (
                    <article key={item.id} className="rounded-xl border border-border p-4">
                      {canManageMenu && modifierConfig ? (
                        <RestaurantCatalogImageUploader
                          config={modifierConfig}
                          restaurantId={restaurant.id}
                          kind="menu-item"
                          currentPath={item.image_path}
                          isArabic={isArabic}
                          disabled={saving}
                          onSaved={(path) => saveMenuItemImage(item, path)}
                        />
                      ) : null}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-bold text-foreground">
                            {isArabic ? item.name_ar : item.name_en}
                          </h3>
                          {(isArabic ? item.description_ar : item.description_en) ? (
                            <p className="mt-1 text-xs leading-6 text-muted-foreground">
                              {isArabic ? item.description_ar : item.description_en}
                            </p>
                          ) : null}
                        </div>
                        <b dir="ltr" className="shrink-0 text-sm text-primary">
                          {formatCurrencyAmount(
                            item.price,
                            restaurant.currency_code,
                            restaurant.currency_minor_units,
                            locale,
                          )}
                        </b>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px]">
                          {item.is_available ? copy.available : copy.unavailable}
                        </span>
                        <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px]">
                          {item.is_published ? copy.published : copy.draft}
                        </span>
                        {canManageMenu ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => beginEditItem(item)}
                              disabled={saving}
                            >
                              {copy.editItem}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void toggleMenuItem(item, "is_available")}
                              disabled={saving}
                            >
                              {item.is_available ? copy.makeUnavailable : copy.makeAvailable}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void toggleMenuItem(item, "is_published")}
                              disabled={
                                saving ||
                                (!item.is_published &&
                                  (!restaurant.is_published || !category?.is_published))
                              }
                            >
                              {item.is_published ? copy.unpublish : copy.publish}
                            </Button>
                          </>
                        ) : null}
                      </div>
                      {canManageMenu && modifierConfig ? (
                        <RestaurantMenuItemModifiers
                          config={modifierConfig}
                          restaurantId={restaurant.id}
                          item={item}
                          currencyCode={restaurant.currency_code}
                          minorUnits={restaurant.currency_minor_units}
                          isArabic={isArabic}
                          onRefresh={() => reloadAfterMutation()}
                        />
                      ) : null}
                      {canManageMenu && modifierConfig ? (
                        <RestaurantMenuItemIngredients
                          config={modifierConfig}
                          restaurantId={restaurant.id}
                          item={item}
                          ingredients={restaurant.ingredients}
                          isArabic={isArabic}
                          onRefresh={() => reloadAfterMutation()}
                        />
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}

            {!canManageMenu ? (
              <p className="mt-4 text-xs text-muted-foreground">{copy.accessReadOnly}</p>
            ) : null}
            <p className="mt-5 text-xs leading-6 text-muted-foreground">{copy.publishedNote}</p>
          </section>

          <RestaurantPaymentMethodSettings restaurant={restaurant} />
          <RestaurantPaymentReviewQueue restaurant={restaurant} />
          <RestaurantOrderQueue restaurant={restaurant} />
        </section>
      ) : null}
    </main>
  );
}
