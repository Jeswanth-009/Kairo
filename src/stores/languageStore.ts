import { create } from "zustand";
import i18n, { LANGUAGE_KEY } from "../i18n";

/**
 * Languages the app can actually render. Only English ships today; a locale
 * joins this list when its catalog lands, and the Settings selector picks it
 * up automatically. Options shown as "coming soon" live in COMING_SOON.
 */
export const SUPPORTED_LANGUAGES = [{ code: "en", label: "English" }] as const;

export const COMING_SOON_LANGUAGES = [{ code: "de", label: "Deutsch" }] as const;

function persist(code: string) {
  try {
    localStorage.setItem(LANGUAGE_KEY, code);
  } catch {
    /* ignore */
  }
}

interface LanguageState {
  language: string;
  set: (code: string) => void;
}

export const useLanguageStore = create<LanguageState>(() => ({
  language: i18n.language || "en",
  set: (code) => {
    persist(code);
    void i18n.changeLanguage(code);
  },
}));

// Keep the store in sync when the language changes from anywhere (e.g. dev
// tooling) so the Settings selector never shows a stale choice.
i18n.on("languageChanged", (lng) => {
  useLanguageStore.setState({ language: lng });
});
