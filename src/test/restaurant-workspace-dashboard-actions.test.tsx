import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  fetchRestaurantWorkspace: vi.fn(),
  isRestaurantOnboardingEnabled: vi.fn(() => false),
  createWorkspaceBranch: vi.fn(),
  updateWorkspaceBranch: vi.fn(),
  createWorkspaceCategory: vi.fn(),
  updateWorkspaceCategory: vi.fn(),
  createWorkspaceMenuItem: vi.fn(),
  updateWorkspaceMenuItem: vi.fn(),
  updateWorkspaceRestaurantCoverImage: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({ useAuth: mocks.useAuth }));
vi.mock("@/lib/restaurant-workspace", () => ({
  fetchRestaurantWorkspace: mocks.fetchRestaurantWorkspace,
  isRestaurantOnboardingEnabled: mocks.isRestaurantOnboardingEnabled,
  createWorkspaceBranch: mocks.createWorkspaceBranch,
  updateWorkspaceBranch: mocks.updateWorkspaceBranch,
  createWorkspaceCategory: mocks.createWorkspaceCategory,
  updateWorkspaceCategory: mocks.updateWorkspaceCategory,
  createWorkspaceMenuItem: mocks.createWorkspaceMenuItem,
  updateWorkspaceMenuItem: mocks.updateWorkspaceMenuItem,
  updateWorkspaceRestaurantCoverImage: mocks.updateWorkspaceRestaurantCoverImage,
}));
vi.mock("@/components/restaurant/restaurant-order-queue", () => ({
  RestaurantOrderQueue: () => null,
}));
vi.mock("@/components/restaurant/restaurant-payment-method-settings", () => ({
  RestaurantPaymentMethodSettings: () => null,
}));
vi.mock("@/components/restaurant/restaurant-payment-review-queue", () => ({
  RestaurantPaymentReviewQueue: () => null,
}));
vi.mock("@/components/restaurant/restaurant-menu-item-modifiers", () => ({
  RestaurantMenuItemModifiers: () => null,
}));
vi.mock("@/components/restaurant/restaurant-menu-item-ingredients", () => ({
  RestaurantMenuItemIngredients: () => null,
}));
vi.mock("@/components/restaurant/restaurant-onboarding-form", () => ({
  RestaurantOnboardingForm: () => null,
}));
vi.mock("@/components/restaurant/restaurant-service-settings", () => ({
  RestaurantServiceSettings: () => null,
}));
vi.mock("@/components/restaurant/restaurant-catalog-image-uploader", () => ({
  RestaurantCatalogImageUploader: () => null,
}));

import { LocaleProvider } from "@/contexts/locale-context";
import { RestaurantWorkspaceDashboard } from "@/components/restaurant/restaurant-workspace-dashboard";
import type {
  WorkspaceBranch,
  WorkspaceCategory,
  WorkspaceData,
  WorkspaceMenuItem,
  WorkspaceRestaurant,
} from "@/lib/restaurant-workspace";

const USER_ID = "a3100000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "a3100000-0000-4000-8000-000000000002";
const BRANCH_ID = "a3100000-0000-4000-8000-000000000003";
const CATEGORY_ID = "a3100000-0000-4000-8000-000000000004";
const ITEM_ID = "a3100000-0000-4000-8000-000000000005";
const CONFIG = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test",
  accessToken: "signed-in-access-token",
  userId: USER_ID,
};

const BRANCH: WorkspaceBranch = {
  id: BRANCH_ID,
  restaurant_id: RESTAURANT_ID,
  name_ar: "الفرع الرئيسي",
  name_en: "Main branch",
  public_address_ar: "غزة",
  public_address_en: "Gaza",
  timezone: "Asia/Gaza",
  service_area: "gaza",
  is_published: false,
  accepts_dine_in: true,
};

const CATEGORY: WorkspaceCategory = {
  id: CATEGORY_ID,
  restaurant_id: RESTAURANT_ID,
  name_ar: "الوجبات الرئيسية",
  name_en: "Main meals",
  sort_order: 0,
  is_published: true,
};

const ITEM: WorkspaceMenuItem = {
  id: ITEM_ID,
  restaurant_id: RESTAURANT_ID,
  category_id: CATEGORY_ID,
  name_ar: "برغر غزة",
  name_en: "Gaza burger",
  description_ar: "وصف تجريبي",
  description_en: "Test description",
  image_path: null,
  price: "25.00",
  is_available: true,
  sort_order: 0,
  is_published: true,
  modifier_groups: [],
  ingredients: [],
};

function makeRestaurant(overrides: Partial<WorkspaceRestaurant> = {}): WorkspaceRestaurant {
  return {
    id: RESTAURANT_ID,
    slug: "gaza-kitchen",
    name_ar: "مطبخ غزة",
    name_en: "Gaza Kitchen",
    description_ar: "",
    description_en: "",
    currency_code: "ILS",
    cover_image_path: null,
    currency_minor_units: 2,
    is_published: true,
    role: "owner",
    branches: [BRANCH],
    businessHours: [],
    deliveryZones: [],
    categories: [],
    ingredients: [],
    menuItems: [],
    ...overrides,
  };
}

function renderWorkspace(workspace: WorkspaceData, role: WorkspaceRestaurant["role"] = "owner") {
  const restaurant = { ...workspace.restaurants[0]!, role };
  mocks.fetchRestaurantWorkspace.mockResolvedValue({ restaurants: [restaurant] });
  return render(
    <LocaleProvider>
      <RestaurantWorkspaceDashboard />
    </LocaleProvider>,
  );
}

describe("RestaurantWorkspaceDashboard content actions", () => {
  beforeEach(() => {
    mocks.useAuth.mockReturnValue({
      status: "signed-in",
      user: { id: USER_ID, is_anonymous: false },
      authConfig: { url: CONFIG.url, publishableKey: CONFIG.publishableKey },
      accessToken: CONFIG.accessToken,
    });
    mocks.fetchRestaurantWorkspace.mockReset();
    mocks.createWorkspaceBranch.mockReset().mockResolvedValue(undefined);
    mocks.updateWorkspaceBranch.mockReset().mockResolvedValue(undefined);
    mocks.createWorkspaceCategory.mockReset().mockResolvedValue(undefined);
    mocks.updateWorkspaceCategory.mockReset().mockResolvedValue(undefined);
    mocks.createWorkspaceMenuItem.mockReset().mockResolvedValue(undefined);
    mocks.updateWorkspaceMenuItem.mockReset().mockResolvedValue(undefined);
    mocks.updateWorkspaceRestaurantCoverImage.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("creates a branch with a selected governorate and refreshes the workspace", async () => {
    renderWorkspace({ restaurants: [makeRestaurant({ branches: [] })] });

    fireEvent.click(await screen.findByRole("button", { name: "إضافة فرع" }));
    fireEvent.change(screen.getByLabelText("اسم الفرع بالعربية"), {
      target: { value: "فرع النصيرات" },
    });
    fireEvent.change(screen.getByLabelText("اسم الفرع بالإنجليزية"), {
      target: { value: "Nuseirat branch" },
    });
    fireEvent.change(screen.getByLabelText("منطقة خدمة الفرع"), {
      target: { value: "deir-al-balah" },
    });

    fireEvent.click(screen.getByRole("button", { name: "حفظ الفرع" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceBranch).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        expect.objectContaining({
          name_ar: "فرع النصيرات",
          name_en: "Nuseirat branch",
          service_area: "deir-al-balah",
          timezone: "Asia/Gaza",
          accepts_dine_in: true,
        }),
      );
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("blocks saving a branch until a supported service area is selected", async () => {
    renderWorkspace({ restaurants: [makeRestaurant({ branches: [] })] });

    fireEvent.click(await screen.findByRole("button", { name: "إضافة فرع" }));
    fireEvent.change(screen.getByLabelText("اسم الفرع بالعربية"), {
      target: { value: "فرع جديد" },
    });
    fireEvent.change(screen.getByLabelText("اسم الفرع بالإنجليزية"), {
      target: { value: "New branch" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ الفرع" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("حدد منطقة الخدمة قبل حفظ الفرع.");
    expect(mocks.createWorkspaceBranch).not.toHaveBeenCalled();
  });

  it("creates a menu category and refreshes the workspace", async () => {
    renderWorkspace({ restaurants: [makeRestaurant()] });

    fireEvent.click(await screen.findByRole("button", { name: "إضافة قسم" }));
    fireEvent.change(screen.getByLabelText("اسم القسم بالعربية"), {
      target: { value: "المشروبات" },
    });
    fireEvent.change(screen.getByLabelText("اسم القسم بالإنجليزية"), {
      target: { value: "Drinks" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ القسم" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceCategory).toHaveBeenCalledWith(CONFIG, RESTAURANT_ID, {
        name_ar: "المشروبات",
        name_en: "Drinks",
        sort_order: 0,
        is_published: false,
      });
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("creates a menu item in the selected category and refreshes the workspace", async () => {
    renderWorkspace({ restaurants: [makeRestaurant({ categories: [CATEGORY] })] });

    fireEvent.click(await screen.findByRole("button", { name: "إضافة وجبة" }));
    fireEvent.change(screen.getByLabelText("اسم الوجبة بالعربية"), {
      target: { value: "شاورما غزة" },
    });
    fireEvent.change(screen.getByLabelText("اسم الوجبة بالإنجليزية"), {
      target: { value: "Gaza shawarma" },
    });
    fireEvent.change(screen.getByLabelText("السعر ILS"), {
      target: { value: "32.50" },
    });
    fireEvent.change(screen.getByLabelText("الوصف بالعربية"), {
      target: { value: "شاورما مع الخضار" },
    });

    fireEvent.click(screen.getByRole("button", { name: "حفظ الوجبة" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceMenuItem).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        2,
        expect.objectContaining({
          category_id: CATEGORY_ID,
          name_ar: "شاورما غزة",
          name_en: "Gaza shawarma",
          price: "32.50",
          description_ar: "شاورما مع الخضار",
        }),
      );
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("edits an existing branch and saves its updated service information", async () => {
    renderWorkspace({ restaurants: [makeRestaurant()] });

    const branchTitle = await screen.findByRole("heading", { name: "الفرع الرئيسي" });
    const branchCard = branchTitle.closest("article");
    expect(branchCard).not.toBeNull();
    fireEvent.click(within(branchCard as HTMLElement).getByRole("button", { name: "تعديل الفرع" }));

    fireEvent.change(screen.getByLabelText("اسم الفرع بالعربية"), {
      target: { value: "فرع الرمال" },
    });
    fireEvent.change(screen.getByLabelText("منطقة خدمة الفرع"), {
      target: { value: "gaza" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ الفرع" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceBranch).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        BRANCH_ID,
        expect.objectContaining({
          name_ar: "فرع الرمال",
          name_en: "Main branch",
          service_area: "gaza",
          timezone: "Asia/Gaza",
          accepts_dine_in: true,
        }),
      );
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("publishes an eligible branch and refreshes the workspace", async () => {
    renderWorkspace({ restaurants: [makeRestaurant()] });

    const branchTitle = await screen.findByRole("heading", { name: "الفرع الرئيسي" });
    const branchCard = branchTitle.closest("article");
    expect(branchCard).not.toBeNull();
    fireEvent.click(within(branchCard as HTMLElement).getByRole("button", { name: "نشر" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceBranch).toHaveBeenCalledWith(CONFIG, RESTAURANT_ID, BRANCH_ID, {
        is_published: true,
      });
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("edits a category and persists both localized names", async () => {
    renderWorkspace({ restaurants: [makeRestaurant({ categories: [CATEGORY] })] });

    const categoryButton = await screen.findByRole("button", { name: "الوجبات الرئيسية" });
    const categoryPill = categoryButton.parentElement;
    expect(categoryPill).not.toBeNull();
    fireEvent.click(
      within(categoryPill as HTMLElement).getByRole("button", { name: "تعديل القسم" }),
    );
    fireEvent.change(screen.getByLabelText("اسم القسم بالعربية"), {
      target: { value: "الأطباق الرئيسية" },
    });
    fireEvent.change(screen.getByLabelText("اسم القسم بالإنجليزية"), {
      target: { value: "Main dishes" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ القسم" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceCategory).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        CATEGORY_ID,
        { name_ar: "الأطباق الرئيسية", name_en: "Main dishes" },
      );
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("publishes a category through its icon action and refreshes the workspace", async () => {
    const draftCategory = { ...CATEGORY, is_published: false };
    renderWorkspace({ restaurants: [makeRestaurant({ categories: [draftCategory] })] });

    const categoryButton = await screen.findByRole("button", { name: "الوجبات الرئيسية" });
    const categoryPill = categoryButton.parentElement;
    expect(categoryPill).not.toBeNull();
    fireEvent.click(within(categoryPill as HTMLElement).getByRole("button", { name: "نشر" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceCategory).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        CATEGORY_ID,
        { is_published: true },
      );
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("edits a menu item and saves updated content using the restaurant currency precision", async () => {
    renderWorkspace({
      restaurants: [makeRestaurant({ categories: [CATEGORY], menuItems: [ITEM] })],
    });

    const itemTitle = await screen.findByRole("heading", { name: "برغر غزة" });
    const card = itemTitle.closest("article");
    expect(card).not.toBeNull();
    fireEvent.click(within(card as HTMLElement).getByRole("button", { name: "تعديل الوجبة" }));

    fireEvent.change(screen.getByLabelText("اسم الوجبة بالعربية"), {
      target: { value: "برغر الدار" },
    });
    fireEvent.change(screen.getByLabelText("السعر ILS"), { target: { value: "27.50" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ الوجبة" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceMenuItem).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        ITEM_ID,
        expect.objectContaining({ name_ar: "برغر الدار", price: "27.50" }),
        2,
      );
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("blocks publishing a menu item while its restaurant or category is unpublished", async () => {
    const unpublishedCategory = { ...CATEGORY, is_published: false };
    const unpublishedItem = { ...ITEM, is_published: false };
    renderWorkspace({
      restaurants: [
        makeRestaurant({
          is_published: false,
          categories: [unpublishedCategory],
          menuItems: [unpublishedItem],
        }),
      ],
    });

    const itemTitle = await screen.findByRole("heading", { name: "برغر غزة" });
    const card = itemTitle.closest("article");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByRole("button", { name: "نشر" })).toBeDisabled();
    expect(mocks.updateWorkspaceMenuItem).not.toHaveBeenCalled();
  });

  it("publishes an eligible menu item and refreshes the workspace", async () => {
    const unpublishedItem = { ...ITEM, is_published: false };
    renderWorkspace({
      restaurants: [
        makeRestaurant({
          is_published: true,
          categories: [CATEGORY],
          menuItems: [unpublishedItem],
        }),
      ],
    });

    const itemTitle = await screen.findByRole("heading", { name: "برغر غزة" });
    const card = itemTitle.closest("article");
    expect(card).not.toBeNull();
    fireEvent.click(within(card as HTMLElement).getByRole("button", { name: "نشر" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceMenuItem).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        ITEM_ID,
        { is_published: true },
        2,
      );
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });

  it("marks an existing menu item unavailable through its visible action", async () => {
    renderWorkspace({
      restaurants: [makeRestaurant({ categories: [CATEGORY], menuItems: [ITEM] })],
    });

    const itemTitle = await screen.findByRole("heading", { name: "برغر غزة" });
    const card = itemTitle.closest("article");
    expect(card).not.toBeNull();
    fireEvent.click(within(card as HTMLElement).getByRole("button", { name: "إيقاف التوفر" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceMenuItem).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        ITEM_ID,
        { is_available: false },
        2,
      );
    });
    await waitFor(() => expect(mocks.fetchRestaurantWorkspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ التغييرات.");
  });
});
