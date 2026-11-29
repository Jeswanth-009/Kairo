// Global vitest setup. Component tests render t() without mounting the full
// app (main.tsx never runs in jsdom), so the i18next instance must be
// initialized here — otherwise translated strings render as raw keys and
// English-string assertions fail. localStorage (jsdom) is empty, so this
// always initializes to English, matching the hardcoded strings tests assert.
import "../i18n";
