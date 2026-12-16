import type { LocalizedText } from "@/lib/i18n";

type PageMeta = {
  title: string | LocalizedText;
  description: string | LocalizedText;
  image?: string;
};

function localizeMeta(value: string | LocalizedText) {
  return typeof value === "string" ? { ar: value, en: value } : value;
}

export function createPageHead({ title, description, image }: PageMeta) {
  const localizedTitle = localizeMeta(title);
  const localizedDescription = localizeMeta(description);

  return {
    meta: [
      { title: localizedTitle.ar },
      { name: "description", content: localizedDescription.ar },
      { name: "description:en", content: localizedDescription.en },
      { property: "og:title", content: localizedTitle.ar },
      { property: "og:title:en", content: localizedTitle.en },
      { property: "og:description", content: localizedDescription.ar },
      { property: "og:description:en", content: localizedDescription.en },
      { property: "og:locale", content: "ar_PS" },
      { property: "og:locale:alternate", content: "en_US" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      ...(image
        ? [
            { property: "og:image", content: image },
            { name: "twitter:image", content: image },
          ]
        : []),
    ],
  };
}
