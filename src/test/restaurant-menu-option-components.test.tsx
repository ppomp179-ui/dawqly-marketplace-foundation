import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createWorkspaceModifierGroup: vi.fn(),
  updateWorkspaceModifierGroup: vi.fn(),
  createWorkspaceModifierOption: vi.fn(),
  updateWorkspaceModifierOption: vi.fn(),
  createWorkspaceMenuItemModifierGroup: vi.fn(),
  updateWorkspaceMenuItemModifierGroup: vi.fn(),
  deleteWorkspaceModifierGroup: vi.fn(),
  createWorkspaceIngredient: vi.fn(),
  updateWorkspaceIngredient: vi.fn(),
  createWorkspaceMenuItemIngredient: vi.fn(),
  updateWorkspaceMenuItemIngredient: vi.fn(),
  deleteWorkspaceMenuItemIngredient: vi.fn(),
}));

vi.mock("@/lib/restaurant-workspace", () => ({
  createWorkspaceModifierGroup: mocks.createWorkspaceModifierGroup,
  updateWorkspaceModifierGroup: mocks.updateWorkspaceModifierGroup,
  createWorkspaceModifierOption: mocks.createWorkspaceModifierOption,
  updateWorkspaceModifierOption: mocks.updateWorkspaceModifierOption,
  createWorkspaceMenuItemModifierGroup: mocks.createWorkspaceMenuItemModifierGroup,
  updateWorkspaceMenuItemModifierGroup: mocks.updateWorkspaceMenuItemModifierGroup,
  deleteWorkspaceModifierGroup: mocks.deleteWorkspaceModifierGroup,
  createWorkspaceIngredient: mocks.createWorkspaceIngredient,
  updateWorkspaceIngredient: mocks.updateWorkspaceIngredient,
  createWorkspaceMenuItemIngredient: mocks.createWorkspaceMenuItemIngredient,
  updateWorkspaceMenuItemIngredient: mocks.updateWorkspaceMenuItemIngredient,
  deleteWorkspaceMenuItemIngredient: mocks.deleteWorkspaceMenuItemIngredient,
}));

import { RestaurantMenuItemModifiers } from "@/components/restaurant/restaurant-menu-item-modifiers";
import { RestaurantMenuItemIngredients } from "@/components/restaurant/restaurant-menu-item-ingredients";
import type {
  RestaurantWorkspaceConfig,
  WorkspaceIngredient,
  WorkspaceMenuItem,
  WorkspaceMenuItemIngredient,
  WorkspaceMenuItemModifierGroup,
  WorkspaceModifierGroup,
  WorkspaceModifierOption,
} from "@/lib/restaurant-workspace";

const RESTAURANT_ID = "a5100000-0000-4000-8000-000000000001";
const ITEM_ID = "a5100000-0000-4000-8000-000000000002";
const GROUP_ID = "a5100000-0000-4000-8000-000000000003";
const ASSIGNMENT_ID = "a5100000-0000-4000-8000-000000000004";
const OPTION_ID = "a5100000-0000-4000-8000-000000000005";
const INGREDIENT_ID = "a5100000-0000-4000-8000-000000000006";
const INGREDIENT_LINK_ID = "a5100000-0000-4000-8000-000000000007";
const USER_ID = "a5100000-0000-4000-8000-000000000008";
const CONFIG: RestaurantWorkspaceConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test",
  accessToken: "synthetic-access-token",
  userId: USER_ID,
};

const OPTION: WorkspaceModifierOption = {
  id: OPTION_ID,
  restaurant_id: RESTAURANT_ID,
  modifier_group_id: GROUP_ID,
  name_ar: "جبنة إضافية",
  name_en: "Extra cheese",
  price_delta: "3.00",
  is_available: true,
  is_published: true,
};

const GROUP: WorkspaceModifierGroup = {
  id: GROUP_ID,
  restaurant_id: RESTAURANT_ID,
  name_ar: "الإضافات",
  name_en: "Extras",
  min_selections: 0,
  max_selections: 2,
  is_published: true,
  options: [OPTION],
};

const ASSIGNMENT: WorkspaceMenuItemModifierGroup = {
  id: ASSIGNMENT_ID,
  restaurant_id: RESTAURANT_ID,
  menu_item_id: ITEM_ID,
  modifier_group_id: GROUP_ID,
  sort_order: 0,
  is_published: false,
  group: GROUP,
};

const INGREDIENT: WorkspaceIngredient = {
  id: INGREDIENT_ID,
  restaurant_id: RESTAURANT_ID,
  name_ar: "طماطم",
  name_en: "Tomato",
  allergen_code: null,
  is_published: true,
};

const INGREDIENT_ASSIGNMENT: WorkspaceMenuItemIngredient = {
  id: INGREDIENT_LINK_ID,
  restaurant_id: RESTAURANT_ID,
  menu_item_id: ITEM_ID,
  ingredient_id: INGREDIENT_ID,
  is_removable: true,
  is_published: false,
  ingredient: INGREDIENT,
};

const NEW_INGREDIENT: WorkspaceIngredient = {
  id: "a5100000-0000-4000-8000-000000000009",
  restaurant_id: RESTAURANT_ID,
  name_ar: "خيار",
  name_en: "Cucumber",
  allergen_code: null,
  is_published: true,
};

function makeItem(
  overrides: Partial<WorkspaceMenuItem> = {},
): WorkspaceMenuItem {
  return {
    id: ITEM_ID,
    restaurant_id: RESTAURANT_ID,
    category_id: "a5100000-0000-4000-8000-000000000010",
    name_ar: "برغر غزة",
    name_en: "Gaza burger",
    description_ar: "",
    description_en: "",
    image_path: null,
    price: "25.00",
    is_available: true,
    sort_order: 0,
    is_published: true,
    modifier_groups: [],
    ingredients: [],
    ...overrides,
  };
}

function renderModifiers(
  item: WorkspaceMenuItem = makeItem(),
  onRefresh = vi.fn().mockResolvedValue(undefined),
) {
  render(
    <RestaurantMenuItemModifiers
      config={CONFIG}
      restaurantId={RESTAURANT_ID}
      item={item}
      currencyCode="ILS"
      minorUnits={2}
      isArabic
      onRefresh={onRefresh}
    />,
  );
  return { onRefresh };
}

function renderIngredients(
  item: WorkspaceMenuItem = makeItem(),
  ingredients: WorkspaceIngredient[] = [INGREDIENT],
  onRefresh = vi.fn().mockResolvedValue(undefined),
) {
  render(
    <RestaurantMenuItemIngredients
      config={CONFIG}
      restaurantId={RESTAURANT_ID}
      item={item}
      ingredients={ingredients}
      isArabic
      onRefresh={onRefresh}
    />,
  );
  return { onRefresh };
}

describe("RestaurantMenuItemModifiers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createWorkspaceModifierGroup.mockResolvedValue(GROUP);
    mocks.updateWorkspaceModifierGroup.mockResolvedValue(GROUP);
    mocks.createWorkspaceModifierOption.mockResolvedValue(OPTION);
    mocks.updateWorkspaceModifierOption.mockResolvedValue(OPTION);
    mocks.createWorkspaceMenuItemModifierGroup.mockResolvedValue(ASSIGNMENT);
    mocks.updateWorkspaceMenuItemModifierGroup.mockResolvedValue(ASSIGNMENT);
    mocks.deleteWorkspaceModifierGroup.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it("creates a modifier group, links it to the item and refreshes the workspace", async () => {
    const { onRefresh } = renderModifiers();

    fireEvent.click(screen.getByRole("button", { name: "إدارة خيارات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة مجموعة" }));
    fireEvent.change(screen.getByLabelText("اسم المجموعة بالعربية"), {
      target: { value: "درجة التحميص" },
    });
    fireEvent.change(screen.getByLabelText("اسم المجموعة بالإنجليزية"), {
      target: { value: "Doneness" },
    });
    fireEvent.change(screen.getByLabelText("الحد الأدنى للاختيارات"), {
      target: { value: "1" },
    });
    fireEvent.change(screen.getByLabelText("الحد الأقصى للاختيارات"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ المجموعة وربطها بالوجبة" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceModifierGroup).toHaveBeenCalledWith(CONFIG, RESTAURANT_ID, {
        name_ar: "درجة التحميص",
        name_en: "Doneness",
        min_selections: 1,
        max_selections: 2,
      });
    });
    expect(mocks.createWorkspaceMenuItemModifierGroup).toHaveBeenCalledWith(
      CONFIG,
      RESTAURANT_ID,
      ITEM_ID,
      GROUP,
      0,
    );
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ خيارات الوجبة.");
  });

  it("rejects invalid group limits before creating anything", async () => {
    renderModifiers();

    fireEvent.click(screen.getByRole("button", { name: "إدارة خيارات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة مجموعة" }));
    fireEvent.change(screen.getByLabelText("اسم المجموعة بالعربية"), {
      target: { value: "إضافات" },
    });
    fireEvent.change(screen.getByLabelText("اسم المجموعة بالإنجليزية"), {
      target: { value: "Extras" },
    });
    fireEvent.change(screen.getByLabelText("الحد الأدنى للاختيارات"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("الحد الأقصى للاختيارات"), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ المجموعة وربطها بالوجبة" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "تأكد أن الحد الأدنى لا يتجاوز الحد الأقصى، وأن القيم بين 0 و50.",
    );
    expect(mocks.createWorkspaceModifierGroup).not.toHaveBeenCalled();
    expect(mocks.createWorkspaceMenuItemModifierGroup).not.toHaveBeenCalled();
  });

  it("removes an orphan group if linking it to a menu item fails", async () => {
    mocks.createWorkspaceMenuItemModifierGroup.mockRejectedValueOnce(new Error("link failed"));
    const { onRefresh } = renderModifiers();

    fireEvent.click(screen.getByRole("button", { name: "إدارة خيارات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة مجموعة" }));
    fireEvent.change(screen.getByLabelText("اسم المجموعة بالعربية"), {
      target: { value: "الحجم" },
    });
    fireEvent.change(screen.getByLabelText("اسم المجموعة بالإنجليزية"), {
      target: { value: "Size" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ المجموعة وربطها بالوجبة" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "تعذر حفظ الخيارات. تحقق من صلاحيات المطعم والبيانات ثم حاول مجددًا.",
    );
    expect(mocks.deleteWorkspaceModifierGroup).toHaveBeenCalledWith(
      CONFIG,
      RESTAURANT_ID,
      GROUP_ID,
    );
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("shows the specific validation message when a group has too few published options", async () => {
    const requiredGroup = { ...GROUP, min_selections: 1, options: [] };
    const requiredAssignment = { ...ASSIGNMENT, group: requiredGroup };
    renderModifiers(makeItem({ modifier_groups: [requiredAssignment] }));

    fireEvent.click(screen.getByRole("button", { name: "إدارة خيارات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "نشر المجموعة" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "انشر عددًا كافيًا من الخيارات المتاحة قبل نشر المجموعة؛ يجب أن يساوي العدد الحد الأدنى للاختيار.",
    );
    expect(mocks.updateWorkspaceModifierGroup).not.toHaveBeenCalled();
    expect(mocks.updateWorkspaceMenuItemModifierGroup).not.toHaveBeenCalled();
  });

  it("does not let an option become unavailable when it would violate the published minimum", async () => {
    const requiredGroup = { ...GROUP, min_selections: 1 };
    const publishedAssignment = { ...ASSIGNMENT, is_published: true, group: requiredGroup };
    renderModifiers(makeItem({ modifier_groups: [publishedAssignment] }));

    fireEvent.click(screen.getByRole("button", { name: "إدارة خيارات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "إيقاف التوفر" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "لا يمكن تعطيل هذا الخيار أو إلغاء نشره؛ لأنه سيجعل عدد الخيارات المتاحة أقل من الحد الأدنى للمجموعة.",
    );
    expect(mocks.updateWorkspaceModifierOption).not.toHaveBeenCalled();
  });

  it("creates an option with the correct currency precision", async () => {
    const { onRefresh } = renderModifiers(makeItem({ modifier_groups: [ASSIGNMENT] }));

    fireEvent.click(screen.getByRole("button", { name: "إدارة خيارات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة خيار" }));
    fireEvent.change(screen.getByLabelText("اسم الخيار بالعربية"), {
      target: { value: "لحم إضافي" },
    });
    fireEvent.change(screen.getByLabelText("اسم الخيار بالإنجليزية"), {
      target: { value: "Extra meat" },
    });
    fireEvent.change(screen.getByLabelText("الزيادة على السعر (ILS)"), {
      target: { value: "5.50" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ الخيار" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceModifierOption).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        GROUP_ID,
        2,
        {
          name_ar: "لحم إضافي",
          name_en: "Extra meat",
          price_delta: "5.50",
        },
      );
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ خيارات الوجبة.");
  });
});

describe("RestaurantMenuItemIngredients", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createWorkspaceIngredient.mockResolvedValue(NEW_INGREDIENT);
    mocks.updateWorkspaceIngredient.mockResolvedValue(INGREDIENT);
    mocks.createWorkspaceMenuItemIngredient.mockResolvedValue(INGREDIENT_ASSIGNMENT);
    mocks.updateWorkspaceMenuItemIngredient.mockResolvedValue(INGREDIENT_ASSIGNMENT);
    mocks.deleteWorkspaceMenuItemIngredient.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it("links an existing ingredient with the selected removable setting", async () => {
    const { onRefresh } = renderIngredients();

    fireEvent.click(screen.getByRole("button", { name: "إدارة مكونات الوجبة" }));
    fireEvent.change(screen.getByLabelText("ربط مكوّن موجود"), {
      target: { value: INGREDIENT_ID },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "يسمح للعميل بإزالته" }));
    fireEvent.click(screen.getByRole("button", { name: "ربط بالوجبة" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceMenuItemIngredient).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        ITEM_ID,
        INGREDIENT,
        { is_removable: false, is_published: false },
      );
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ مكونات الوجبة.");
  });

  it("creates a new ingredient with its allergen code and links it", async () => {
    const { onRefresh } = renderIngredients();

    fireEvent.click(screen.getByRole("button", { name: "إدارة مكونات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "إنشاء مكوّن وربطه" }));
    fireEvent.change(screen.getByLabelText("اسم المكوّن بالعربية"), {
      target: { value: "خيار" },
    });
    fireEvent.change(screen.getByLabelText("اسم المكوّن بالإنجليزية"), {
      target: { value: "Cucumber" },
    });
    fireEvent.change(screen.getByLabelText("رمز مسبّب الحساسية (اختياري)"), {
      target: { value: "TEST-ALLERGEN" },
    });

    fireEvent.click(screen.getByRole("button", { name: "إنشاء وربط" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceIngredient).toHaveBeenCalledWith(CONFIG, RESTAURANT_ID, {
        name_ar: "خيار",
        name_en: "Cucumber",
        allergen_code: "TEST-ALLERGEN",
        is_published: true,
      });
    });
    expect(mocks.createWorkspaceMenuItemIngredient).toHaveBeenCalledWith(
      CONFIG,
      RESTAURANT_ID,
      ITEM_ID,
      NEW_INGREDIENT,
      { is_removable: true, is_published: false },
    );
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("updates the removable flag through the visible ingredient action", async () => {
    const { onRefresh } = renderIngredients(
      makeItem({ ingredients: [INGREDIENT_ASSIGNMENT] }),
    );

    fireEvent.click(screen.getByRole("button", { name: "إدارة مكونات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "تثبيت المكوّن" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceMenuItemIngredient).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        INGREDIENT_ASSIGNMENT,
        { is_removable: false },
      );
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("publishes a linked ingredient and its catalog row before publishing the assignment", async () => {
    const draftIngredient = { ...INGREDIENT, is_published: false };
    const draftAssignment = {
      ...INGREDIENT_ASSIGNMENT,
      ingredient: draftIngredient,
    };
    renderIngredients(makeItem({ ingredients: [draftAssignment] }));

    fireEvent.click(screen.getByRole("button", { name: "إدارة مكونات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "إظهار للعميل" }));

    await waitFor(() => {
      expect(mocks.updateWorkspaceIngredient).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        INGREDIENT_ID,
        { is_published: true },
      );
    });
    expect(mocks.updateWorkspaceMenuItemIngredient).toHaveBeenCalledWith(
      CONFIG,
      RESTAURANT_ID,
      draftAssignment,
      { is_published: true },
    );
  });

  it("removes a linked ingredient assignment and refreshes the workspace", async () => {
    const { onRefresh } = renderIngredients(
      makeItem({ ingredients: [INGREDIENT_ASSIGNMENT] }),
    );

    fireEvent.click(screen.getByRole("button", { name: "إدارة مكونات الوجبة" }));
    fireEvent.click(screen.getByRole("button", { name: "إزالة من الوجبة" }));

    await waitFor(() => {
      expect(mocks.deleteWorkspaceMenuItemIngredient).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        INGREDIENT_ASSIGNMENT,
      );
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ مكونات الوجبة.");
  });
});
