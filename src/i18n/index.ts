/**
 * i18next bootstrap. English is the source catalog (`locales/en.json`);
 * additional languages ship as sibling resource files plus an entry in
 * `languageStore`'s SUPPORTED list. The stored choice is read directly from
 * localStorage here (not via the store) so module init order never matters —
 * `languageStore` later calls `changeLanguage` through this same instance.
 *
 * `escapeValue: false` is correct for React: JSX interpolation already
 * escapes, and enabling i18next's own escaping would double-escape.
 */
import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";

export const LANGUAGE_KEY = "kairo.language";

function storedLanguage(): string {
  try {
    const stored = localStorage.getItem(LANGUAGE_KEY);
    if (stored) return stored;
  } catch {
    /* storage unavailable — English */
  }
  return "en";
}

void i18next.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: storedLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18next;
