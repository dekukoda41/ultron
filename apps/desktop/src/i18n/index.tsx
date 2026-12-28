import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import en, { type TranslationKey } from "./en";
import fr from "./fr";
import ar from "./ar";
import type { Lang } from "../types";

export type { TranslationKey };
export type TranslateVars = Record<string, string | number>;
export type Translate = (key: TranslationKey, vars?: TranslateVars) => string;

const dictionaries: Record<Lang, Record<TranslationKey, string>> = { en, fr, ar };

export const LANGUAGES: { id: Lang; label: string; native: string; dir: "ltr" | "rtl" }[] = [
  { id: "en", label: "English", native: "English", dir: "ltr" },
  { id: "fr", label: "French", native: "Français", dir: "ltr" },
  { id: "ar", label: "Arabic", native: "العربية", dir: "rtl" },
];

export function directionOf(lang: Lang): "ltr" | "rtl" {
  return lang === "ar" ? "rtl" : "ltr";
}

const STORAGE_KEY = "ultron.language";

function isLang(value: string | null): value is Lang {
  return value === "en" || value === "fr" || value === "ar";
}

export function initialLanguage(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    // localStorage may be unavailable; fall through to browser language.
  }
  const nav = typeof navigator !== "undefined" ? navigator.language.toLowerCase() : "en";
  if (nav.startsWith("fr")) return "fr";
  if (nav.startsWith("ar")) return "ar";
  return "en";
}

export function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

interface I18nContextValue {
  lang: Lang;
  dir: "ltr" | "rtl";
  isRtl: boolean;
  setLang: (lang: Lang) => void;
  t: Translate;
  formatDate: (value: string | number | Date, withTime?: boolean) => string;
  formatNumber: (value: number, digits?: number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const intlLocale: Record<Lang, string> = { en: "en-GB", fr: "fr-FR", ar: "ar" };

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => initialLanguage());

  useEffect(() => {
    const dir = directionOf(lang);
    const root = document.documentElement;
    root.lang = lang;
    root.dir = dir;
    root.dataset.lang = lang;
    root.classList.toggle("rtl", dir === "rtl");
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage failures (private mode)
    }
  }, [lang]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);

  const t = useCallback<Translate>(
    (key, vars) => {
      const dict = dictionaries[lang];
      const text = dict[key] ?? en[key] ?? key;
      return interpolate(text, vars);
    },
    [lang],
  );

  const formatDate = useCallback(
    (value: string | number | Date, withTime = false) => {
      const date = value instanceof Date ? value : new Date(value);
      if (Number.isNaN(date.getTime())) return String(value);
      try {
        return new Intl.DateTimeFormat(intlLocale[lang], {
          year: "numeric",
          month: "short",
          day: "2-digit",
          ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
        }).format(date);
      } catch {
        return date.toLocaleString();
      }
    },
    [lang],
  );

  const formatNumber = useCallback(
    (value: number, digits = 0) => {
      try {
        return new Intl.NumberFormat(intlLocale[lang], {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }).format(value);
      } catch {
        return String(value);
      }
    },
    [lang],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      dir: directionOf(lang),
      isRtl: lang === "ar",
      setLang,
      t,
      formatDate,
      formatNumber,
    }),
    [lang, setLang, t, formatDate, formatNumber],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

export type { Lang };
