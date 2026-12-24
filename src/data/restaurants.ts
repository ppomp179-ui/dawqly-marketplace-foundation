import type { CurrencyCode, LocalizedText, LocationId } from "@/lib/i18n";

export const categoryIds = ["burgers", "pizza", "grills", "sweets", "coffee", "healthy"] as const;
export type CategoryId = (typeof categoryIds)[number];

export type MenuItem = {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  price: number;
  modifiers: LocalizedText[];
};

export type Restaurant = {
  slug: string;
  name: LocalizedText;
  category: CategoryId;
  cuisine: LocalizedText;
  description: LocalizedText;
  currency: CurrencyCode;
  serviceArea: LocationId;
  image: string;
  imageAlt: LocalizedText;
  prepMin: number;
  prepMax: number;
  menu: MenuItem[];
};

export const categories: Array<{
  id: CategoryId;
  name: LocalizedText;
  description: LocalizedText;
}> = [
  {
    id: "burgers",
    name: { ar: "برجر", en: "Burgers" },
    description: { ar: "خبز، صوص، ونكهة", en: "Buns, sauces, and flavor" },
  },
  {
    id: "pizza",
    name: { ar: "بيتزا", en: "Pizza" },
    description: { ar: "من العجينة إلى الفرن", en: "From dough to oven" },
  },
  {
    id: "grills",
    name: { ar: "مشاوي", en: "Grills" },
    description: { ar: "نكهات على النار", en: "Flame-grilled flavors" },
  },
  {
    id: "sweets",
    name: { ar: "حلويات", en: "Sweets" },
    description: { ar: "لمسة حلوة ليومك", en: "A sweet note for your day" },
  },
  {
    id: "coffee",
    name: { ar: "قهوة", en: "Coffee" },
    description: { ar: "رشفة ولحظة هدوء", en: "A sip and a quiet moment" },
  },
  {
    id: "healthy",
    name: { ar: "طعام صحي", en: "Healthy food" },
    description: { ar: "مكونات طازجة ومتوازنة", en: "Fresh, balanced ingredients" },
  },
];

export const restaurants: Restaurant[] = [
  {
    slug: "sofrat-al-balad",
    serviceArea: "gaza",
    name: { ar: "سُفرة البلد", en: "Sofrat Al Balad" },
    category: "grills",
    cuisine: { ar: "مشاوي ومازة", en: "Grills & mezze" },
    description: {
      ar: "مفهوم افتراضي لأطباق مشوية ومشاركات جانبية بنكهات محلية.",
      en: "A fictional concept for grilled dishes and shared sides with local flavors.",
    },
    currency: "ILS",
    image:
      "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1200&h=630&q=80",
    imageAlt: {
      ar: "أطباق مشوية وخضار، صورة توضيحية",
      en: "Grilled dishes and vegetables, illustrative image",
    },
    prepMin: 25,
    prepMax: 40,
    menu: [
      {
        id: "mixed-grill",
        name: { ar: "مشاوي السفرة", en: "Sofra mixed grill" },
        description: {
          ar: "تشكيلة لحم ودجاج مع خضار مشوية وخبز.",
          en: "Meat and chicken selection with grilled vegetables and bread.",
        },
        price: 68,
        modifiers: [
          { ar: "بدون بصل", en: "No onion" },
          { ar: "صوص جانبي", en: "Sauce on the side" },
          { ar: "إضافة خضار", en: "Extra vegetables" },
        ],
      },
      {
        id: "chicken-plate",
        name: { ar: "صحن دجاج متبل", en: "Marinated chicken plate" },
        description: {
          ar: "دجاج متبل مع أرز وسلطة موسمية.",
          en: "Marinated chicken with rice and seasonal salad.",
        },
        price: 42,
        modifiers: [
          { ar: "أرز إضافي", en: "Extra rice" },
          { ar: "بدون ثوم", en: "No garlic" },
          { ar: "سلطة جانبية", en: "Salad on the side" },
        ],
      },
      {
        id: "mezze",
        name: { ar: "مازة للمشاركة", en: "Sharing mezze" },
        description: { ar: "حمص ومتبل ومخللات وخبز.", en: "Hummus, moutabal, pickles, and bread." },
        price: 30,
        modifiers: [
          { ar: "بدون مخلل", en: "No pickles" },
          { ar: "خبز إضافي", en: "Extra bread" },
          { ar: "زيت أقل", en: "Less oil" },
        ],
      },
    ],
  },
  {
    slug: "ajeena",
    serviceArea: "north-gaza",
    name: { ar: "عجينة", en: "Ajeena" },
    category: "pizza",
    cuisine: { ar: "بيتزا وفرن", en: "Pizza & oven" },
    description: {
      ar: "مطعم افتراضي يدور حول العجينة والمكونات الموسمية.",
      en: "A fictional restaurant centered on dough and seasonal ingredients.",
    },
    currency: "ILS",
    image:
      "https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=1200&h=630&q=80",
    imageAlt: { ar: "بيتزا بالخضار، صورة توضيحية", en: "Vegetable pizza, illustrative image" },
    prepMin: 20,
    prepMax: 35,
    menu: [
      {
        id: "garden-pizza",
        name: { ar: "بيتزا الحديقة", en: "Garden pizza" },
        description: {
          ar: "صلصة طماطم وجبنة وفلفل وزيتون وريحان.",
          en: "Tomato sauce, cheese, peppers, olives, and basil.",
        },
        price: 38,
        modifiers: [
          { ar: "بدون زيتون", en: "No olives" },
          { ar: "جبنة إضافية", en: "Extra cheese" },
          { ar: "حار", en: "Spicy" },
        ],
      },
      {
        id: "mushroom-pizza",
        name: { ar: "بيتزا الفطر", en: "Mushroom pizza" },
        description: { ar: "فطر وجبنة موزاريلا وزعتر.", en: "Mushrooms, mozzarella, and thyme." },
        price: 42,
        modifiers: [
          { ar: "بدون بصل", en: "No onion" },
          { ar: "فطر إضافي", en: "Extra mushrooms" },
          { ar: "عجينة رقيقة", en: "Thin crust" },
        ],
      },
      {
        id: "flatbread",
        name: { ar: "خبز بالأعشاب", en: "Herb flatbread" },
        description: {
          ar: "عجينة مخبوزة مع زيت الزيتون والأعشاب.",
          en: "Baked dough with olive oil and herbs.",
        },
        price: 18,
        modifiers: [
          { ar: "جبنة إضافية", en: "Extra cheese" },
          { ar: "بدون سمسم", en: "No sesame" },
          { ar: "زيت أقل", en: "Less oil" },
        ],
      },
    ],
  },
  {
    slug: "dukan-burger",
    serviceArea: "deir-al-balah",
    name: { ar: "برجر دكان", en: "Dukan Burger" },
    category: "burgers",
    cuisine: { ar: "برجر وبطاطا", en: "Burgers & fries" },
    description: {
      ar: "علامة افتراضية لبرجر واضح المكونات وخيارات صوص متعددة.",
      en: "A fictional brand for clear-ingredient burgers and sauce options.",
    },
    currency: "ILS",
    image:
      "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1200&h=630&q=80",
    imageAlt: {
      ar: "ساندويتش برجر وبطاطا، صورة توضيحية",
      en: "Burger and fries, illustrative image",
    },
    prepMin: 15,
    prepMax: 30,
    menu: [
      {
        id: "dukan-classic",
        name: { ar: "دكان كلاسيك", en: "Dukan classic" },
        description: {
          ar: "لحم وجبنة وخس وطماطم وصوص البيت.",
          en: "Beef, cheese, lettuce, tomato, and house sauce.",
        },
        price: 34,
        modifiers: [
          { ar: "بدون بصل", en: "No onion" },
          { ar: "بدون صوص", en: "No sauce" },
          { ar: "جبنة إضافية", en: "Extra cheese" },
        ],
      },
      {
        id: "chicken-burger",
        name: { ar: "برجر دجاج", en: "Chicken burger" },
        description: {
          ar: "دجاج متبل وخس ومخلل وصوص خفيف.",
          en: "Marinated chicken, lettuce, pickles, and a light sauce.",
        },
        price: 29,
        modifiers: [
          { ar: "بدون مخلل", en: "No pickles" },
          { ar: "حار", en: "Spicy" },
          { ar: "صوص جانبي", en: "Sauce on the side" },
        ],
      },
      {
        id: "loaded-fries",
        name: { ar: "بطاطا بالأعشاب", en: "Herbed fries" },
        description: {
          ar: "بطاطا مع بهارات وأعشاب وصوص منفصل.",
          en: "Fries with spices, herbs, and a separate sauce.",
        },
        price: 16,
        modifiers: [
          { ar: "بدون ملح", en: "No salt" },
          { ar: "صوص إضافي", en: "Extra sauce" },
          { ar: "حار", en: "Spicy" },
        ],
      },
    ],
  },
  {
    slug: "sugar-and-sesame",
    serviceArea: "gaza",
    name: { ar: "سكر وسمسم", en: "Sugar & Sesame" },
    category: "sweets",
    cuisine: { ar: "حلويات شرقية ومعاصرة", en: "Eastern & modern sweets" },
    description: {
      ar: "مفهوم افتراضي يجمع القوام الشرقي بتقديم معاصر.",
      en: "A fictional concept pairing eastern textures with contemporary presentation.",
    },
    currency: "ILS",
    image:
      "https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=1200&h=630&q=80",
    imageAlt: { ar: "حلويات مزينة، صورة توضيحية", en: "Decorated desserts, illustrative image" },
    prepMin: 10,
    prepMax: 20,
    menu: [
      {
        id: "sesame-cheesecake",
        name: { ar: "تشيز كيك السمسم", en: "Sesame cheesecake" },
        description: {
          ar: "كريمة خفيفة وطبقة سمسم وفتات بسكويت.",
          en: "Light cream, sesame layer, and biscuit crumb.",
        },
        price: 24,
        modifiers: [
          { ar: "بدون مكسرات", en: "No nuts" },
          { ar: "صوص إضافي", en: "Extra sauce" },
          { ar: "سكر أقل", en: "Less sweet" },
        ],
      },
      {
        id: "pistachio-bites",
        name: { ar: "قطع الفستق", en: "Pistachio bites" },
        description: {
          ar: "حلوى صغيرة بالفستق والقطر، للمشاركة.",
          en: "Small pistachio sweets with syrup, made for sharing.",
        },
        price: 32,
        modifiers: [
          { ar: "بدون قطر إضافي", en: "No extra syrup" },
          { ar: "علبة مشاركة", en: "Sharing box" },
          { ar: "بدون فستق", en: "No pistachio" },
        ],
      },
      {
        id: "date-cake",
        name: { ar: "كيك التمر", en: "Date cake" },
        description: {
          ar: "كيك اسفنجي بالتمر وصوص جانبي.",
          en: "Date sponge cake with sauce on the side.",
        },
        price: 22,
        modifiers: [
          { ar: "بدون صوص", en: "No sauce" },
          { ar: "تسخين", en: "Warm" },
          { ar: "بدون مكسرات", en: "No nuts" },
        ],
      },
    ],
  },
  {
    slug: "raseef-seven",
    serviceArea: "north-gaza",
    name: { ar: "رصيف ٧", en: "Raseef 7" },
    category: "coffee",
    cuisine: { ar: "قهوة مختصة ومخبوزات", en: "Specialty coffee & bakes" },
    description: {
      ar: "مقهى افتراضي بتجربة هادئة وخيارات تحضير متنوعة.",
      en: "A fictional café with a calm experience and varied brewing choices.",
    },
    currency: "ILS",
    image:
      "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&h=630&q=80",
    imageAlt: {
      ar: "فنجان قهوة على طاولة، صورة توضيحية",
      en: "Coffee cup on a table, illustrative image",
    },
    prepMin: 8,
    prepMax: 15,
    menu: [
      {
        id: "spanish-latte",
        name: { ar: "لاتيه بالحليب", en: "Milk latte" },
        description: { ar: "إسبريسو وحليب، ساخن أو مثلج.", en: "Espresso and milk, hot or iced." },
        price: 16,
        modifiers: [
          { ar: "مثلج", en: "Iced" },
          { ar: "حليب شوفان", en: "Oat milk" },
          { ar: "بدون سكر", en: "No sugar" },
        ],
      },
      {
        id: "v60",
        name: { ar: "قهوة مقطرة", en: "Pour-over coffee" },
        description: {
          ar: "تحضير يدوي بإيحاءات حبوب واضحة.",
          en: "Hand-brewed coffee with clear bean notes.",
        },
        price: 18,
        modifiers: [
          { ar: "ساخن", en: "Hot" },
          { ar: "مثلج", en: "Iced" },
          { ar: "بدون سكر", en: "No sugar" },
        ],
      },
      {
        id: "cinnamon-roll",
        name: { ar: "لفائف القرفة", en: "Cinnamon roll" },
        description: {
          ar: "عجينة هشة بالقرفة وكريمة خفيفة.",
          en: "Soft cinnamon pastry with light cream.",
        },
        price: 14,
        modifiers: [
          { ar: "بدون كريمة", en: "No cream" },
          { ar: "تسخين", en: "Warm" },
          { ar: "سكر أقل", en: "Less sweet" },
        ],
      },
    ],
  },
  {
    slug: "khudar-and-dar",
    serviceArea: "deir-al-balah",
    name: { ar: "خضار ودار", en: "Khudar & Dar" },
    category: "healthy",
    cuisine: { ar: "سلطات وأطباق متوازنة", en: "Salads & balanced plates" },
    description: {
      ar: "مطعم افتراضي للمكونات الطازجة والأطباق المتوازنة.",
      en: "A fictional restaurant for fresh ingredients and balanced plates.",
    },
    currency: "ILS",
    image:
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&h=630&q=80",
    imageAlt: {
      ar: "سلطة خضار طازجة، صورة توضيحية",
      en: "Fresh vegetable salad, illustrative image",
    },
    prepMin: 12,
    prepMax: 25,
    menu: [
      {
        id: "green-bowl",
        name: { ar: "وعاء أخضر", en: "Green bowl" },
        description: {
          ar: "خضار ورقية وحبوب وأفوكادو وصوص ليمون.",
          en: "Leafy greens, grains, avocado, and lemon dressing.",
        },
        price: 32,
        modifiers: [
          { ar: "بدون أفوكادو", en: "No avocado" },
          { ar: "صوص جانبي", en: "Dressing on the side" },
          { ar: "حبوب إضافية", en: "Extra grains" },
        ],
      },
      {
        id: "chicken-bowl",
        name: { ar: "صحن دجاج وخضار", en: "Chicken & vegetable bowl" },
        description: {
          ar: "دجاج مشوي وخضار موسمية وأرز.",
          en: "Grilled chicken, seasonal vegetables, and rice.",
        },
        price: 39,
        modifiers: [
          { ar: "بدون أرز", en: "No rice" },
          { ar: "خضار إضافية", en: "Extra vegetables" },
          { ar: "بدون ثوم", en: "No garlic" },
        ],
      },
      {
        id: "lentil-salad",
        name: { ar: "سلطة العدس", en: "Lentil salad" },
        description: {
          ar: "عدس وخيار وطماطم وأعشاب وليمون.",
          en: "Lentils, cucumber, tomato, herbs, and lemon.",
        },
        price: 26,
        modifiers: [
          { ar: "بدون بصل", en: "No onion" },
          { ar: "ليمون إضافي", en: "Extra lemon" },
          { ar: "حار", en: "Spicy" },
        ],
      },
    ],
  },
];

export const heroImage =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&h=630&q=80";

export function getRestaurant(slug: string): Restaurant | undefined {
  return restaurants.find((restaurant) => restaurant.slug === slug);
}

export function getCategory(id: string): (typeof categories)[number] | undefined {
  return categories.find((category) => category.id === id);
}
