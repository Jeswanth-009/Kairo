import i18n from "../i18n";

/**
 * Locale-aware date helpers. Month abbreviations and calendar dates come
 * from Intl (so a future locale swap updates every date label), while the
 * relative-age strings and "Present" live in the translation catalog.
 * English output is byte-identical to the previous hardcoded strings —
 * tests assert on the exact text.
 */

const monthCache = new Map<string, string[]>();

/** Short month names for a locale, January first ("Jan", "Feb", …). */
function shortMonths(locale: string): string[] {
  let names = monthCache.get(locale);
  if (!names) {
    const fmt = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
    names = Array.from({ length: 12 }, (_, i) => fmt.format(Date.UTC(2024, i, 15)));
    monthCache.set(locale, names);
  }
  return names;
}

/** "2025-03" -> "Mar 2025". Returns the raw value when it is not a month. */
export function fmtMonth(value: string | null | undefined): string {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return value;
  const month = Number(match[2]);
  return `${shortMonths(i18n.language)[month - 1] ?? ""} ${match[1]}`.trim();
}

export interface DateRangeInput {
  startDate?: string | null;
  endDate?: string | null;
  isCurrent?: boolean;
}

export function fmtRange({ startDate, endDate, isCurrent }: DateRangeInput): string {
  const start = fmtMonth(startDate);
  const end = isCurrent ? i18n.t("dates.present") : fmtMonth(endDate);
  if (start && end) return `${start} – ${end}`;
  return start || end || "";
}

/**
 * SQLite UTC "YYYY-MM-DD HH:MM:SS" → relative age ("just now", "3 h ago"),
 * falling back to a calendar date beyond a month.
 */
export function fmtAgo(sqliteUtc: string | null | undefined): string {
  if (!sqliteUtc) return "";
  const iso = sqliteUtc.includes("T") ? sqliteUtc : `${sqliteUtc.replace(" ", "T")}Z`;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return sqliteUtc;
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return i18n.t("dates.justNow");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return i18n.t("dates.minAgo", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return i18n.t("dates.hoursAgo", { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 31) return i18n.t("dates.daysAgo", { count: days });
  return new Intl.DateTimeFormat(i18n.language, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(then));
}
