import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ar, en, type DictKey } from "./i18n-dict";

export type Lang = "en" | "ar";
const STORAGE_KEY = "tamora-lang";

type Vars = Record<string, string | number>;

export function translate(lang: Lang, key: DictKey, vars?: Vars): string {
  const template = (lang === "ar" ? ar : en)[key] ?? en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

type I18nValue = {
  lang: Lang;
  dir: "ltr" | "rtl";
  setLang: (lang: Lang) => void;
  toggle: () => void;
  t: (key: DictKey, vars?: Vars) => string;
  locale: string;
  formatDate: (value: string | Date | null | undefined) => string;
  formatRelative: (value: string | Date) => string;
  formatMoney: (amount: number | string | null | undefined, currency?: string) => string;
  formatNumber: (n: number, digits?: number) => string;
};

function buildValue(lang: Lang, setLang: (l: Lang) => void): I18nValue {
    const locale = lang === "ar" ? "ar-EG-u-nu-latn" : "en-US";
    return {
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      setLang,
      toggle: () => setLang(lang === "ar" ? "en" : "ar"),
      t: (key, vars) => translate(lang, key, vars),
      locale,
      formatDate: (value) => {
        if (!value) return "";
        const d = typeof value === "string" ? new Date(value) : value;
        return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(d);
      },
      formatRelative: (value) => {
        const d = typeof value === "string" ? new Date(value) : value;
        const diff = (d.getTime() - Date.now()) / 1000;
        const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
        const abs = Math.abs(diff);
        if (abs < 60) return rtf.format(Math.round(diff), "second");
        if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
        if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
        if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
        return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(d);
      },
      formatMoney: (amount, currency = "USD") => {
        const n = Number(amount ?? 0);
        try {
          return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n);
        } catch {
          return `${n} ${currency}`;
        }
      },
      formatNumber: (n, digits = 0) =>
        new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n),
    };
}

const fallbackValue = buildValue("en", () => {});

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "ar" || stored === "en") setLangState(stored);
    else if (navigator.language?.toLowerCase().startsWith("ar")) setLangState("ar");
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18nValue>(() => buildValue(lang, setLang), [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext) ?? fallbackValue;
}

export type { DictKey };
