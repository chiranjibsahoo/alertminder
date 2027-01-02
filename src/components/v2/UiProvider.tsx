"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { isOn, type UiMode, type V2Feature } from "@/lib/v2/flags";
import { fetchV2Bootstrap } from "@/lib/v2/client-cache";
import { translateV2, type V2I18nKey } from "@/lib/v2/i18n";
import type { V2Language, V2ThemeMode } from "@/lib/v2/store";

export const V2_THEME_STORAGE_KEY = "am_v2_theme";
export const V2_LANG_STORAGE_KEY = "am_v2_lang";

export function resolveThemeForClock(
  mode: V2ThemeMode,
  hour = new Date().getHours()
): "light" | "dark" {
  if (mode === "dark") return "dark";
  if (mode === "clock") {
    return hour >= 19 || hour < 6 ? "dark" : "light";
  }
  return "light";
}

interface V2PrefsContextValue {
  themeMode: V2ThemeMode;
  resolvedTheme: "light" | "dark";
  setThemeMode: (mode: V2ThemeMode) => void;
  language: V2Language;
  setLanguage: (lang: V2Language) => void;
  t: (key: V2I18nKey) => string;
}

const UiContext = createContext<UiMode>("classic");
const V2PrefsContext = createContext<V2PrefsContextValue>({
  themeMode: "light",
  resolvedTheme: "light",
  setThemeMode: () => {},
  language: "en",
  setLanguage: () => {},
  t: (key) => translateV2("en", key),
});

export function UiProvider({
  mode,
  children,
}: {
  mode: UiMode;
  children: ReactNode;
}) {
  const fThemes = isOn(mode, "themes");
  const fLanguages = isOn(mode, "languages");

  const [themeMode, setThemeModeState] = useState<V2ThemeMode>("light");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");
  const [language, setLanguageState] = useState<V2Language>("en");

  // Sync data-ui attribute
  useEffect(() => {
    document.documentElement.setAttribute("data-ui", mode);
  }, [mode]);

  // Hydrate theme & language from localStorage + server preferences (when signed in)
  useEffect(() => {
    if (mode !== "v2") {
      document.documentElement.removeAttribute("data-theme");
      return;
    }

    let initialTheme: V2ThemeMode = "light";
    let initialLang: V2Language = "en";
    try {
      const savedTheme = window.localStorage.getItem(V2_THEME_STORAGE_KEY);
      if (
        savedTheme === "light" ||
        savedTheme === "dark" ||
        savedTheme === "clock"
      ) {
        initialTheme = savedTheme;
      }
      const savedLang = window.localStorage.getItem(V2_LANG_STORAGE_KEY);
      if (savedLang === "en" || savedLang === "hi") {
        initialLang = savedLang;
      }
    } catch {
      // ignore storage errors
    }

    const activeTheme = fThemes ? initialTheme : "light";
    const activeLang = fLanguages ? initialLang : "en";
    const computed = resolveThemeForClock(activeTheme);
    document.documentElement.setAttribute("data-theme", computed);
    document.documentElement.lang = activeLang;

    Promise.resolve().then(() => {
      setThemeModeState(activeTheme);
      setResolvedTheme(computed);
      setLanguageState(activeLang);
    });

    // Share the single parallel V2 bootstrap call instead of firing an extra /api/v2/preferences request
    let alive = true;
    fetchV2Bootstrap(false)
      .then((snap) => {
        const p = snap?.preferences;
        if (!alive || !p) return;
        if (
          fThemes &&
          (p.theme_mode === "light" ||
            p.theme_mode === "dark" ||
            p.theme_mode === "clock")
        ) {
          const nextResolved = resolveThemeForClock(p.theme_mode);
          setThemeModeState(p.theme_mode);
          setResolvedTheme(nextResolved);
          document.documentElement.setAttribute("data-theme", nextResolved);
          try {
            window.localStorage.setItem(V2_THEME_STORAGE_KEY, p.theme_mode);
          } catch {
            // ignore
          }
        }
        if (fLanguages && (p.language === "en" || p.language === "hi")) {
          setLanguageState(p.language);
          document.documentElement.lang = p.language;
          try {
            window.localStorage.setItem(V2_LANG_STORAGE_KEY, p.language);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [mode, fThemes, fLanguages]);

  // Keep "Follow the clock" updated every minute
  useEffect(() => {
    if (mode !== "v2" || !fThemes || themeMode !== "clock") return;
    const tick = () => {
      const next = resolveThemeForClock("clock");
      setResolvedTheme(next);
      document.documentElement.setAttribute("data-theme", next);
    };
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [mode, fThemes, themeMode]);

  const setThemeMode = useCallback(
    (nextMode: V2ThemeMode) => {
      if (!fThemes) return;
      const computed = resolveThemeForClock(nextMode);
      setThemeModeState(nextMode);
      setResolvedTheme(computed);
      document.documentElement.setAttribute("data-theme", computed);
      try {
        window.localStorage.setItem(V2_THEME_STORAGE_KEY, nextMode);
      } catch {
        // ignore
      }
      fetch("/api/v2/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme_mode: nextMode }),
      }).catch(() => {});
    },
    [fThemes]
  );

  const setLanguage = useCallback(
    (nextLang: V2Language) => {
      if (!fLanguages) return;
      setLanguageState(nextLang);
      document.documentElement.lang = nextLang;
      try {
        window.localStorage.setItem(V2_LANG_STORAGE_KEY, nextLang);
      } catch {
        // ignore
      }
      fetch("/api/v2/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: nextLang }),
      }).catch(() => {});
    },
    [fLanguages]
  );

  const t = useCallback(
    (key: V2I18nKey) => translateV2(fLanguages ? language : "en", key),
    [fLanguages, language]
  );

  return (
    <UiContext.Provider value={mode}>
      <V2PrefsContext.Provider
        value={{
          themeMode,
          resolvedTheme,
          setThemeMode,
          language,
          setLanguage,
          t,
        }}
      >
        {children}
      </V2PrefsContext.Provider>
    </UiContext.Provider>
  );
}

export function useUiMode(): UiMode {
  return useContext(UiContext);
}

export function useV2(feature: V2Feature): boolean {
  return isOn(useContext(UiContext), feature);
}

export function useV2Prefs(): V2PrefsContextValue {
  return useContext(V2PrefsContext);
}
