import type { MenuItem, Restaurant } from "@/data/restaurants";
import { formatPrice, type Locale } from "@/lib/i18n";

export type AssistantAnswer = {
  intent:
    "greeting" | "prices" | "cheapest" | "priciest" | "item" | "options" | "suggestion" | "help";
  text: string;
};

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const GREETING_WORDS = ["مرحبا", "اهلا", "هلا", "السلام", "hello", "hi", "hey"];
const PRICE_WORDS = ["سعر", "بكم", "كم", "تكلفه", "غالي", "رخيص", "price", "cost", "how much"];
const CHEAPEST_WORDS = ["ارخص", "اقل", "cheapest", "cheap"];
const PRICIEST_WORDS = ["اغلي", "اغلى", "اكثر", "priciest", "expensive"];
const OPTION_WORDS = [
  "خيارات",
  "اضافات",
  "اضافه",
  "تعديل",
  "مكونات",
  "بدون",
  "options",
  "modifier",
  "remove",
  "add",
];
const SUGGEST_WORDS = [
  "تنصح",
  "اقترح",
  "اقتراح",
  "افضل",
  "ماذا اطلب",
  "suggest",
  "recommend",
  "best",
];

function hasAny(text: string, words: string[]): boolean {
  return words.some((word) => text.includes(word));
}

function itemLine(item: MenuItem, restaurant: Restaurant, locale: Locale): string {
  return `${item.name[locale]} — ${formatPrice(item.price, restaurant.currency, locale)}`;
}

function findMentionedItem(text: string, menu: MenuItem[]): MenuItem | null {
  const words = text.split(" ").filter((word) => word.length >= 3);
  let best: { item: MenuItem; score: number } | null = null;
  for (const item of menu) {
    const nameAr = normalize(item.name.ar);
    const nameEn = normalize(item.name.en);
    let score = 0;
    if (text.includes(nameAr) || text.includes(nameEn)) score += 5;
    for (const word of words) {
      if (nameAr.includes(word) || nameEn.includes(word)) score += 1;
    }
    if (score > 0 && (!best || score > best.score)) best = { item, score };
  }
  return best && best.score >= 2 ? best.item : null;
}

export function answerMenuQuestion(
  question: string,
  restaurant: Restaurant,
  locale: Locale,
): AssistantAnswer {
  const isArabic = locale === "ar";
  const text = normalize(question);
  const menu = restaurant.menu;

  if (!text) {
    return {
      intent: "help",
      text: isArabic
        ? "اسألني عن الأسعار أو المكونات أو الخيارات المتاحة في القائمة."
        : "Ask me about prices, ingredients or available options on the menu.",
    };
  }

  if (hasAny(text, GREETING_WORDS) && text.split(" ").length <= 3) {
    return {
      intent: "greeting",
      text: isArabic
        ? `أهلًا بك في ${restaurant.name.ar}. أقدر أشرح لك الأسعار والخيارات من القائمة التجريبية.`
        : `Welcome to ${restaurant.name.en}. I can explain prices and options from the sample menu.`,
    };
  }

  const mentioned = findMentionedItem(text, menu);
  const optionsKeywords =
    hasAny(text, OPTION_WORDS) ||
    (mentioned !== null && /خيار|اضاف|مكون|option|modifier|ingredient/.test(text));

  if (mentioned) {
    const lines = [itemLine(mentioned, restaurant, locale), mentioned.description[locale]];
    if (mentioned.modifiers.length > 0) {
      lines.push(
        isArabic
          ? `الخيارات المتاحة: ${mentioned.modifiers.map((modifier) => modifier.ar).join("، ")}.`
          : `Available options: ${mentioned.modifiers.map((modifier) => modifier.en).join(", ")}.`,
      );
    } else {
      lines.push(
        isArabic ? "لا توجد خيارات إضافية لهذا الصنف." : "This item has no extra options.",
      );
    }
    if (!isArabic && /سعر|بكم|price/.test(text))
      lines.unshift(itemLine(mentioned, restaurant, locale));
    return { intent: optionsKeywords ? "options" : "item", text: lines.join("\n") };
  }

  if (optionsKeywords) {
    const withOptions = menu.filter((item) => item.modifiers.length > 0);
    return {
      intent: "options",
      text: withOptions.length
        ? withOptions
            .map(
              (item) =>
                `${item.name[locale]}: ${item.modifiers.map((modifier) => modifier[locale]).join(isArabic ? "، " : ", ")}`,
            )
            .join("\n")
        : isArabic
          ? "لا توجد خيارات مضافة في هذه القائمة."
          : "No extra options are listed on this menu.",
    };
  }

  if (hasAny(text, CHEAPEST_WORDS)) {
    const cheapest = [...menu].sort((a, b) => a.price - b.price)[0];
    return cheapest
      ? {
          intent: "cheapest",
          text: isArabic
            ? `أرخص صنف هو: ${itemLine(cheapest, restaurant, locale)}.`
            : `The cheapest item is: ${itemLine(cheapest, restaurant, locale)}.`,
        }
      : { intent: "help", text: isArabic ? "القائمة فارغة حاليًا." : "The menu is empty." };
  }

  if (hasAny(text, PRICIEST_WORDS)) {
    const priciest = [...menu].sort((a, b) => b.price - a.price)[0];
    return priciest
      ? {
          intent: "priciest",
          text: isArabic
            ? `أعلى صنف سعرًا هو: ${itemLine(priciest, restaurant, locale)}.`
            : `The highest-priced item is: ${itemLine(priciest, restaurant, locale)}.`,
        }
      : { intent: "help", text: isArabic ? "القائمة فارغة حاليًا." : "The menu is empty." };
  }

  if (hasAny(text, PRICE_WORDS)) {
    return {
      intent: "prices",
      text: menu.map((item) => itemLine(item, restaurant, locale)).join("\n"),
    };
  }

  if (hasAny(text, SUGGEST_WORDS)) {
    const suggestion = [...menu].sort((a, b) => b.modifiers.length - a.modifiers.length)[0];
    return suggestion
      ? {
          intent: "suggestion",
          text: isArabic
            ? `اقتراح من القائمة: ${itemLine(suggestion, restaurant, locale)}. ${suggestion.description.ar}`
            : `A menu suggestion: ${itemLine(suggestion, restaurant, locale)}. ${suggestion.description.en}`,
        }
      : { intent: "help", text: isArabic ? "القائمة فارغة حاليًا." : "The menu is empty." };
  }

  if (/مكون|طبق|خلط|ingredient|dish|contains/.test(text)) {
    const words = text.split(" ").filter((word) => word.length >= 4);
    const matches = menu.filter((item) => {
      const haystack = normalize(
        `${item.name.ar} ${item.name.en} ${item.description.ar} ${item.description.en}`,
      );
      return words.some((word) => haystack.includes(word));
    });
    if (matches.length > 0) {
      return {
        intent: "item",
        text: matches
          .map((item) => `${itemLine(item, restaurant, locale)} — ${item.description[locale]}`)
          .join("\n"),
      };
    }
  }

  return {
    intent: "help",
    text: isArabic
      ? "لم أجد إجابة في بيانات القائمة. جرّب: «بكم التشكيلة؟» أو «ما الخيارات المتاحة؟» أو اكتب اسم طبق."
      : "I could not find that in the menu data. Try: “How much is the mixed grill?”, “What options are available?”, or type a dish name.",
  };
}
