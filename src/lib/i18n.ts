export type Locale = "ar" | "en";
// Must match the ISO currency codes seeded in db/migrations/202612160001_phase2_foundation.sql.
export type CurrencyCode =
  | "ILS"
  | "USD"
  | "EUR"
  | "GBP"
  | "JOD"
  | "AED"
  | "SAR"
  | "EGP"
  | "QAR"
  | "KWD"
  | "BHD"
  | "OMR"
  | "JPY"
  | "CLF";

export const CURRENCY_MINOR_UNITS = {
  ILS: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  JOD: 3,
  AED: 2,
  SAR: 2,
  EGP: 2,
  QAR: 2,
  KWD: 3,
  BHD: 3,
  OMR: 3,
  JPY: 0,
  CLF: 4,
} as const satisfies Record<CurrencyCode, number>;

export function getCurrencyMinorUnits(currency: CurrencyCode): number {
  return CURRENCY_MINOR_UNITS[currency];
}

export type LocalizedText = {
  ar: string;
  en: string;
};

// Use the five official Gaza Strip governorates for branch-level service-area filtering.
// Neighborhood and locality coverage remains restaurant-managed through each branch's delivery zones.
export const locations = [
  { id: "north-gaza", label: { ar: "شمال غزة", en: "North Gaza" } },
  { id: "gaza", label: { ar: "غزة", en: "Gaza" } },
  { id: "deir-al-balah", label: { ar: "دير البلح", en: "Deir al-Balah" } },
  { id: "khan-yunis", label: { ar: "خان يونس", en: "Khan Yunis" } },
  { id: "rafah", label: { ar: "رفح", en: "Rafah" } },
] as const satisfies ReadonlyArray<{ id: string; label: LocalizedText }>;

export type LocationId = (typeof locations)[number]["id"];

export function isLocationId(value: string): value is LocationId {
  return locations.some((location) => location.id === value);
}

export function getLocation(id: LocationId) {
  return locations.find((location) => location.id === id) ?? locations[0]!;
}

export function formatPrice(amount: number, currency: CurrencyCode, locale: Locale): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-PS" : "en-PS", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: getCurrencyMinorUnits(currency),
  }).format(amount);
}

const translations = {
  ar: {
    brandTagline: "اكتشف. خصّص. اطلب.",
    demoRibbon: "نموذج بصري تجريبي — لا توجد طلبات أو توفر أو مدفوعات حقيقية",
    navHome: "الرئيسية",
    navRestaurants: "المطاعم",
    navHow: "كيف يعمل ذوقلي؟",
    navPartners: "للمطاعم",
    location: "الموقع",
    accountDemo: "الدخول · تجريبي",
    accountUnavailable: "تسجيل الدخول غير متاح في هذا النموذج",
    openMenu: "فتح القائمة",
    closeMenu: "إغلاق القائمة",
    language: "English",
    heroEyebrow: "سوق مطاعم متعدد",
    heroTitleA: "وجبتك،",
    heroTitleB: "على ذوقك.",
    heroBody:
      "اكتشف المطاعم، خصّص وجبتك، واطلب بطريقتك. توصيل أو داخل المطعم — تجربة واحدة واضحة من القائمة إلى المائدة.",
    searchPlaceholder: "ابحث عن مطعم أو طبق…",
    searchLabel: "ابحث في المطاعم والأطباق التجريبية",
    searchAction: "بحث",
    explore: "استكشف المطاعم",
    howItWorks: "كيف يعمل ذوقلي؟",
    sampleVisual: "صورة وبيانات توضيحية",
    sampleMenu: "من قائمة تجريبية",
    sampleDish: "تشكيلة أطباق · نموذج بصري",
    categoriesEyebrow: "ما الذي تشتهيه اليوم؟",
    categoriesTitle: "ابدأ من ذوقك",
    categoriesBody: "فئات تجريبية تساعدك على استكشاف تجربة الاكتشاف.",
    featuredEyebrow: "مختارات النموذج",
    featuredTitle: "مطاعم تستحق الاكتشاف",
    featuredBody: "ستة مطاعم افتراضية بأسماء وبيانات تجريبية، وليست مشاريع حقيقية أو عروضاً متاحة.",
    viewAll: "عرض كل المطاعم",
    viewMenu: "عرض القائمة",
    sample: "نموذج",
    illustrativeTime: "وقت تحضير توضيحي",
    minutes: "دقيقة",
    stepsEyebrow: "من الفكرة إلى المائدة",
    stepsTitle: "ثلاث خطوات، على طريقتك",
    steps: [
      { title: "اكتشف", body: "تصفّح المطاعم والقوائم والفئات دون تسجيل، واختر ما يناسب ذوقك." },
      { title: "خصّص", body: "استكشف خيارات المكونات والإضافات بوضوح قبل أن تبني وجبتك." },
      {
        title: "اطلب",
        body: "في النسخة التشغيلية لاحقاً: اختر توصيلاً أو داخل المطعم، ثم تابع طلبك.",
      },
    ],
    benefitsEyebrow: "مصمم حول اختيارك",
    benefitsTitle: "وضوح أكثر. وجبة أقرب لذوقك.",
    benefitsBody: "هذه قدرات مخططة توضح اتجاه المنتج، وليست خدمات تشغيلية في هذا النموذج.",
    benefits: [
      {
        title: "تخصيص المكونات",
        body: "خيارات واضحة للإضافات والتعديلات، مع رؤية أثرها على الطلب قبل تأكيده.",
      },
      {
        title: "توصيل من المطعم مباشرة",
        body: "كل مطعم يدير التوصيل الخاص به في النموذج التشغيلي المستقبلي.",
      },
      {
        title: "قائمة وأسعار واضحة",
        body: "بنية قائمة مرتبة وأسعار مفهومة، دون مفاجآت عند الانتقال للطلب.",
      },
    ],
    plannedCapability: "قدرة مستقبلية",
    partnerEyebrow: "ذوقلي للشركاء",
    partnerTitle: "مطعمك يستحق مساحة تعبّر عنه.",
    partnerBody:
      "استكشف كيف سيعرض ذوقلي قائمتك ويمنحك أدوات لإدارة طلباتك وتوصيلك بنفسك. التسجيل والربط التشغيلي غير متاحين بعد.",
    partnerAction: "استكشف نموذج الشراكة",
    footerBody: "سوق مطاعم عربي يبدأ بنموذج بصري في غزة، ويُبنى للتوسع بعناية.",
    footerExplore: "استكشف",
    footerProduct: "المنتج",
    footerContact: "التواصل",
    footerContactPlaceholder: "تُضاف بيانات التواصل الرسمية بعد اعتمادها.",
    footerDemo: "جميع الأسماء والأطباق والأوقات والأسعار في هذا النموذج بيانات توضيحية فقط.",
    footerRights: "DAWQLY · نموذج أولي غير تجاري",
    listingEyebrow: "دليل تجريبي",
    listingTitle: "اكتشف مطعمك التالي",
    listingBody: "تصفّح مطاعم افتراضية وجرّب البحث والتصفية. لا يوجد توفر مباشر أو طلب حقيقي.",
    all: "الكل",
    results: "مطاعم تجريبية",
    noResultsTitle: "لا توجد نتائج بهذا البحث",
    noResultsBody: "جرّب كلمة أخرى أو اعرض جميع الفئات التجريبية.",
    otherAreasHint:
      "لا توجد نتائج في منطقتك المختارة، لكن توجد نتائج في مناطق أخرى. اختر منطقة لعرضها:",
    clearFilters: "مسح البحث والتصفية",
    backToRestaurants: "العودة إلى المطاعم",
    demoRestaurant: "مطعم افتراضي للعرض",
    menuTitle: "قائمة توضيحية",
    menuBody: "أطباق وأسعار ومكونات تجريبية. لا يمكن إرسال طلب أو الدفع من هذه الصفحة.",
    deliveryNote: "التوصيل المباشر من المطعم وتتبع الطلب قدرات مستقبلية غير مفعّلة.",
    deliveryFuture: "التوصيل: قدرة مستقبلية",
    customize: "تخصيص تجريبي",
    customizeTitle: "جرّب تخصيص وجبتك",
    customizeBody:
      "اختياراتك هنا للعرض التجريبي وتُحفظ في سلتك المحلية عند الضغط على الزر. لن يُنشأ طلب حقيقي.",
    options: "خيارات المكونات",
    samplePrice: "سعر توضيحي",
    close: "إغلاق",
    doneDemo: "حفظ العرض التجريبي",
    selectionSaved: "تم تحديث المعاينة وحفظها في السلة المحلية — لم يُنشأ طلب.",
    saveFailed: "تعذّر حفظ التغيير على هذا الجهاز. تحقق من إعدادات التخزين وحاول مرة أخرى.",
    decreaseQuantity: "تقليل الكمية",
    increaseQuantity: "زيادة الكمية",
    notFoundTitle: "هذا المطعم التجريبي غير موجود",
    notFoundBody: "قد يكون الرابط غير صحيح. يمكنك العودة إلى دليل المطاعم التجريبي.",
    howEyebrow: "تجربة ذوقلي",
    howTitle: "الاكتشاف أولاً. الاختيار دائماً بيدك.",
    howBody:
      "هذه الصفحة تشرح رؤية المنتج من خلال نموذج بصري. الطلب والتتبع والتواصل خدمات مخططة وليست مفعّلة.",
    howStepAction: "ابدأ الاستكشاف",
    futureTitle: "ما الذي سيأتي لاحقاً؟",
    futureBody:
      "بعد اعتماد البنية والبيانات، ستُضاف الحسابات والطلبات ولوحات المطاعم والإدارة على مراحل، مع اختبارات واضحة للصلاحيات والخصوصية.",
    futureItems: [
      "طلبات توصيل أو داخل المطعم",
      "تتبع حالة الطلب والتواصل مع المطعم",
      "لوحة مطعم لإدارة القائمة والتوصيل",
      "تكامل هاتف وواتساب بعد اعتماد المزود والأهلية",
    ],
    partnerHowTitle: "شراكة واضحة من البداية",
    partnerHowBody:
      "سيُبنى حساب الشريك حول ملكية المطعم لقائمته وطلباته وفريقه، مع صلاحيات مستقلة لكل مطعم. لا يجمع هذا النموذج بيانات انضمام ولا يرسل طلبات شراكة.",
    partnerDisabled: "نموذج الانضمام غير متاح في النموذج التجريبي",
    liveCatalogRibbon: "كتالوج منشور للقراءة فقط — الطلبات والدفع غير مفعّلين",
    liveCatalogTitle: "المطاعم المنشورة",
    liveCatalogDescription: "تعرض هذه الصفحة بيانات المطاعم المنشورة في كتالوج ذوقلي مباشرة.",
    liveCatalogSearch: "ابحث باسم المطعم أو وصفه",
    liveCatalogLoading: "جارٍ تحميل بيانات المطاعم...",
    liveCatalogConfigurationError:
      "لم يتم إعداد اتصال الكتالوج. أضف عنوان Supabase ومفتاح النشر العام.",
    liveCatalogError: "تعذر تحميل الكتالوج. تحقق من الاتصال ثم أعد المحاولة.",
    liveCatalogRetry: "إعادة المحاولة",
    liveCatalogEmpty: "لا توجد مطاعم منشورة حاليًا.",
    liveCatalogNoSearchResults: "لا توجد نتائج تطابق البحث.",
    liveCatalogLoadMore: "عرض المزيد",
    liveCatalogCurrency: "العملة",
    liveCatalogBack: "العودة إلى المطاعم",
    liveCatalogBranches: "الفروع المنشورة",
    liveCatalogNoBranches: "لم تُنشر فروع لهذا المطعم بعد.",
    liveCatalogHours: "ساعات العمل",
    liveCatalogNoHours: "لم تُنشر ساعات عمل لهذه الفروع بعد.",
    liveCatalogDeliveryZones: "مناطق التوصيل",
    liveCatalogNoDeliveryZones: "لم تُنشر مناطق توصيل بعد.",
    liveCatalogDeliveryFee: "رسوم التوصيل",
    liveCatalogMinimumOrder: "الحد الأدنى للطلب",
    liveCatalogNextDay: "في اليوم التالي",
    liveCatalogWeekdays: ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
    liveCatalogCategories: "الأقسام",
    liveCatalogNoCategories: "لا توجد أقسام منشورة حتى الآن.",
    liveCatalogMenu: "القائمة",
    liveCatalogNoMenu: "لا توجد أصناف منشورة حتى الآن.",
    liveCatalogUnavailable: "غير متاح حاليًا",
    liveCatalogAvailable: "متاح",
    liveCatalogModifiers: "خيارات الإضافة",
    liveCatalogNotFound: "المطعم غير موجود أو لم يُنشر للعامة.",
    liveCatalogReadOnlyNotice:
      "هذا الكتالوج للعرض والقراءة فقط. السلة والطلبات والدفع لم تُفعّل بعد.",
    liveCartTitle: "الطلبات غير متاحة بعد",
    liveCartBody:
      "تستعرض الآن الكتالوج المنشور. إنشاء السلة وإرسال الطلبات سيُفعّلان بعد اكتمال التحقق التشغيلي.",
    liveCatalogFooterBody:
      "سوق مطاعم متعدد يعرض بيانات الكتالوج المنشورة. الطلبات والدفع والخدمات التشغيلية لم تُفعّل بعد.",
    liveCatalogFooterNote:
      "البيانات المعروضة هي بيانات المطاعم المنشورة فقط؛ لا توجد طلبات أو مدفوعات مفعّلة.",
  },
  en: {
    brandTagline: "Discover. Customize. Order.",
    demoRibbon: "Visual demo only — no real orders, availability, or payments",
    navHome: "Home",
    navRestaurants: "Restaurants",
    navHow: "How it works",
    navPartners: "For restaurants",
    location: "Location",
    accountDemo: "Sign in · Demo",
    accountUnavailable: "Sign in is unavailable in this prototype",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    language: "العربية",
    heroEyebrow: "Multi-restaurant marketplace",
    heroTitleA: "Your meal,",
    heroTitleB: "your way.",
    heroBody:
      "Discover restaurants, customize your meal, and order your way. Delivery or dine-in — one clear experience from menu to table.",
    searchPlaceholder: "Search restaurants or dishes…",
    searchLabel: "Search demo restaurants and dishes",
    searchAction: "Search",
    explore: "Explore restaurants",
    howItWorks: "How DAWQLY works",
    sampleVisual: "Illustrative image and data",
    sampleMenu: "From a sample menu",
    sampleDish: "Food selection · Visual demo",
    categoriesEyebrow: "What are you craving?",
    categoriesTitle: "Start with your taste",
    categoriesBody: "Demo categories to explore the discovery experience.",
    featuredEyebrow: "Prototype selection",
    featuredTitle: "Restaurants worth discovering",
    featuredBody:
      "Six fictional restaurants with sample names and data, not real businesses or available offers.",
    viewAll: "View all restaurants",
    viewMenu: "View menu",
    sample: "Sample",
    illustrativeTime: "Illustrative prep time",
    minutes: "min",
    stepsEyebrow: "From idea to table",
    stepsTitle: "Three steps, your way",
    steps: [
      {
        title: "Discover",
        body: "Browse restaurants, menus, and categories without signing up, and find what suits your taste.",
      },
      {
        title: "Customize",
        body: "Explore ingredient and add-on options clearly before building your meal.",
      },
      {
        title: "Order",
        body: "In the future operational version: choose delivery or dine-in, then follow your order.",
      },
    ],
    benefitsEyebrow: "Designed around your choice",
    benefitsTitle: "More clarity. A meal closer to your taste.",
    benefitsBody:
      "These planned capabilities show the product direction; they are not operational services in this demo.",
    benefits: [
      {
        title: "Ingredient customization",
        body: "Clear add-ons and modifications, with their impact visible before an order is confirmed.",
      },
      {
        title: "Restaurant-direct delivery",
        body: "Each restaurant manages its own delivery in the future operational model.",
      },
      {
        title: "Clear menus and pricing",
        body: "Structured menus and understandable prices, without surprises at checkout.",
      },
    ],
    plannedCapability: "Future capability",
    partnerEyebrow: "DAWQLY for partners",
    partnerTitle: "Your restaurant deserves a space of its own.",
    partnerBody:
      "Explore how DAWQLY will present your menu and give you tools to manage your orders and delivery. Onboarding and operations are not available yet.",
    partnerAction: "Explore the partnership model",
    footerBody:
      "An Arab restaurant marketplace starting with a visual prototype in Gaza, built to expand with care.",
    footerExplore: "Explore",
    footerProduct: "Product",
    footerContact: "Contact",
    footerContactPlaceholder: "Official contact details will be added once approved.",
    footerDemo: "All names, dishes, times, and prices in this prototype are illustrative only.",
    footerRights: "DAWQLY · Non-commercial early prototype",
    listingEyebrow: "Demo directory",
    listingTitle: "Discover your next restaurant",
    listingBody:
      "Browse fictional restaurants and try search and filters. There is no live availability or real ordering.",
    all: "All",
    results: "sample restaurants",
    noResultsTitle: "No results for this search",
    noResultsBody: "Try another term or show all demo categories.",
    otherAreasHint:
      "No results in your selected area, but other areas have matches. Choose an area to show them:",
    clearFilters: "Clear search and filters",
    backToRestaurants: "Back to restaurants",
    demoRestaurant: "Fictional demo restaurant",
    menuTitle: "Illustrative menu",
    menuBody:
      "Sample dishes, prices, and ingredients. You cannot submit an order or pay from this page.",
    deliveryNote:
      "Restaurant-direct delivery and order tracking are future capabilities and are not enabled.",
    deliveryFuture: "Delivery: future capability",
    customize: "Demo customize",
    customizeTitle: "Try customizing your meal",
    customizeBody:
      "These choices are saved to your local demo cart when you press the button. No real order is created.",
    options: "Ingredient options",
    samplePrice: "Illustrative price",
    close: "Close",
    doneDemo: "Save demo preview",
    selectionSaved: "Preview updated and saved to your local cart — no order was created.",
    saveFailed:
      "Could not save this change on this device. Check your storage settings and try again.",
    decreaseQuantity: "Decrease quantity",
    increaseQuantity: "Increase quantity",
    notFoundTitle: "This demo restaurant does not exist",
    notFoundBody: "The link may be incorrect. Return to the demo restaurant directory.",
    howEyebrow: "The DAWQLY experience",
    howTitle: "Discovery first. The choice is always yours.",
    howBody:
      "This page explains the product vision through a visual demo. Ordering, tracking, and communication are planned services, not enabled features.",
    howStepAction: "Start exploring",
    futureTitle: "What comes next?",
    futureBody:
      "After the architecture and data are approved, accounts, orders, restaurant dashboards, and administration will be added in phases with clear permission and privacy testing.",
    futureItems: [
      "Delivery or dine-in orders",
      "Order status tracking and restaurant communication",
      "Restaurant dashboard for menus and delivery",
      "Phone and WhatsApp integration after provider eligibility and approval",
    ],
    partnerHowTitle: "A clear partnership from day one",
    partnerHowBody:
      "Each partner account will be built around the restaurant's ownership of its menu, orders, and team, with independent permissions for every restaurant. This demo does not collect onboarding data or send partnership requests.",
    partnerDisabled: "Onboarding form unavailable in this demo",
    liveCatalogRibbon: "Published catalogue · Read only · No orders or payments",
    liveCatalogTitle: "Published restaurants",
    liveCatalogDescription:
      "This page reads published restaurant records directly from the DAWQLY catalogue.",
    liveCatalogSearch: "Search by restaurant name or description",
    liveCatalogLoading: "Loading restaurant catalogue...",
    liveCatalogConfigurationError:
      "The catalogue connection is not configured. Add the Supabase URL and public publishable key.",
    liveCatalogError: "The catalogue could not be loaded. Check the connection and try again.",
    liveCatalogRetry: "Try again",
    liveCatalogEmpty: "There are no published restaurants yet.",
    liveCatalogNoSearchResults: "No restaurants match this search.",
    liveCatalogLoadMore: "Load more",
    liveCatalogCurrency: "Currency",
    liveCatalogBack: "Back to restaurants",
    liveCatalogBranches: "Published branches",
    liveCatalogNoBranches: "No branches have been published for this restaurant yet.",
    liveCatalogHours: "Business hours",
    liveCatalogNoHours: "No business hours have been published for these branches yet.",
    liveCatalogDeliveryZones: "Delivery zones",
    liveCatalogNoDeliveryZones: "No delivery zones have been published yet.",
    liveCatalogDeliveryFee: "Delivery fee",
    liveCatalogMinimumOrder: "Minimum order",
    liveCatalogNextDay: "Next day",
    liveCatalogWeekdays: [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ],
    liveCatalogCategories: "Categories",
    liveCatalogNoCategories: "No categories have been published yet.",
    liveCatalogMenu: "Menu",
    liveCatalogNoMenu: "No menu items have been published yet.",
    liveCatalogUnavailable: "Currently unavailable",
    liveCatalogAvailable: "Available",
    liveCatalogModifiers: "Add-on options",
    liveCatalogNotFound: "This restaurant does not exist or is not publicly published.",
    liveCatalogReadOnlyNotice:
      "This catalogue is read-only. Cart, ordering, and payments are not enabled yet.",
    liveCartTitle: "Ordering is not available yet",
    liveCartBody:
      "You are viewing the published catalogue. Cart creation and order submission will be enabled after operational validation.",
    liveCatalogFooterBody:
      "A multi-restaurant marketplace showing published catalogue data. Ordering, payments, and operational services are not enabled yet.",
    liveCatalogFooterNote:
      "Only published restaurant data is displayed; no orders or payments are enabled.",
  },
};

export type Translation = (typeof translations)["ar"];

export function getTranslation(locale: Locale): Translation {
  return translations[locale];
}
