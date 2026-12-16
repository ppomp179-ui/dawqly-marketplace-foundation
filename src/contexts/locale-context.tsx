import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  getTranslation,
  isLocationId,
  type Locale,
  type LocationId,
  type LocalizedText,
  type Translation,
} from "@/lib/i18n";

type LocaleContextValue = {
  locale: Locale;
  dir: "rtl" | "ltr";
  t: Translation;
  locationId: LocationId;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setLocationId: (id: LocationId) => void;
  localize: (text: LocalizedText) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>("ar");
  const [locationId, setLocationId] = useState<LocationId>("gaza");

  useEffect(() => {
    const savedLocale = window.localStorage.getItem("dawqly-locale");
    const savedLocation = window.localStorage.getItem("dawqly-location");
    if (savedLocale === "ar" || savedLocale === "en") setLocale(savedLocale);
    if (savedLocation && isLocationId(savedLocation)) {
      setLocationId(savedLocation);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    window.localStorage.setItem("dawqly-locale", locale);
  }, [locale]);

  useEffect(() => {
    window.localStorage.setItem("dawqly-location", locationId);
  }, [locationId]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      dir: locale === "ar" ? "rtl" : "ltr",
      t: getTranslation(locale),
      locationId,
      setLocale,
      toggleLocale: () => setLocale((current) => (current === "ar" ? "en" : "ar")),
      setLocationId,
      localize: (text) => text[locale],
    }),
    [locale, locationId],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const context = useContext(LocaleContext);
  if (!context) throw new Error("useLocale must be used within LocaleProvider");
  return context;
}
