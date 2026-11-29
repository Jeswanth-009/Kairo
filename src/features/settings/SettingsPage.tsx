import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Moon, RefreshCw, Settings2, Sun } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card, CardTitle } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Field, Input } from "../../components/ui/inputs";
import { cn } from "../../lib/cn";
import { ipc } from "../../lib/ipc";
import { APP_VERSION } from "../../lib/version";
import {
  checkForUpdates,
  downloadAndInstall,
  relaunchApp,
  type DownloadProgress,
  type UpdateCheck,
} from "../../lib/updater";
import { COMING_SOON_LANGUAGES, SUPPORTED_LANGUAGES, useLanguageStore } from "../../stores/languageStore";
import type { BackupInfo } from "../../lib/types";
import { useAppStore } from "../../stores/appStore";
import { Link } from "react-router-dom";
import { useThemeStore } from "../../stores/themeStore";
import { toast } from "../../stores/toastStore";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-xs">
      <dt className="text-muted">{label}</dt>
      <dd className="max-w-[60%] break-all text-right font-medium text-ink">{value}</dd>
    </div>
  );
}

export default function SettingsPage() {
  const { t } = useTranslation();
  const diagnostics = useAppStore((s) => s.diagnostics);
  const diagnosticsError = useAppStore((s) => s.diagnosticsError);
  const smoke = useAppStore((s) => s.smoke);
  const smokeBusy = useAppStore((s) => s.smokeBusy);
  const runSmokeTest = useAppStore((s) => s.runSmokeTest);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-7 lg:px-10 lg:py-9">
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1B2655] to-[#0B1020] px-7 py-8 text-white sm:px-9">
        <div aria-hidden className="absolute -right-12 -top-28 size-80 rounded-full border border-white/10 bg-kairo-blue/10" />
        <div className="relative max-w-2xl"><span className="mb-4 inline-flex size-11 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-kairo-sky"><Settings2 className="size-5" /></span><p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-kairo-sky">{t("settings.eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">{t("settings.title")}</h1><p className="mt-3 text-sm leading-6 text-slate-300">{t("settings.subtitle")}</p></div>
      </section>
      <AiProviderCard />
      <AppearanceCard />
      <LanguageCard />
      <BackupsCard />

      <Card className="p-6">
        <CardTitle>Database</CardTitle>
        {diagnosticsError ? (
          <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">
            Tauri bridge unavailable — run the desktop app to inspect the database.
          </p>
        ) : (
          <dl className="mt-3 divide-y divide-line">
            <Row label="Schema version" value={String(diagnostics?.schemaVersion ?? "—")} />
            <Row label="Latest migration" value={diagnostics?.latestMigration ?? "—"} />
            <Row label="SQLite version" value={diagnostics?.sqliteVersion ?? "—"} />
            <Row label="Database file" value={diagnostics?.dbPath ?? "—"} />
          </dl>
        )}
        <div className="mt-4 flex items-center gap-3">
          <Button size="sm" onClick={() => void runSmokeTest()} disabled={smokeBusy}>
            {smokeBusy ? "Running…" : "Run read/write smoke test"}
          </Button>
          {smoke ? (
            <span className={smoke.ok ? "text-xs text-ok" : "text-xs text-bad"}>
              {smoke.ok ? `Verified in ${smoke.durationMs} ms` : `Failed: ${smoke.error ?? "unknown"}`}
            </span>
          ) : null}
        </div>
      </Card>

      <SoftwareUpdateCard version={diagnostics?.appVersion} />
      <AboutCard version={diagnostics?.appVersion} />
    </div>
  );
}

/**
 * Update card — checks the GitHub release feed through the Tauri updater
 * plugin. Update artifacts are signature-verified against the pubkey pinned
 * in tauri.conf.json before anything installs; the browser demo cannot check.
 */
function SoftwareUpdateCard({ version }: { version?: string }) {
  const { t } = useTranslation();
  const [check, setCheck] = useState<UpdateCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [installed, setInstalled] = useState(false);

  const runCheck = async () => {
    setChecking(true);
    setInstalled(false);
    setProgress(null);
    try {
      setCheck(await checkForUpdates());
    } finally {
      setChecking(false);
    }
  };

  const install = async () => {
    if (check?.kind !== "available") return;
    setInstalling(true);
    try {
      await downloadAndInstall(check.update, setProgress);
      setInstalled(true);
    } catch (e) {
      toast.error(t("settings.softwareUpdate.installFailed", { error: String(e) }));
    } finally {
      setInstalling(false);
    }
  };

  const pct =
    progress && progress.total
      ? Math.min(100, Math.round((progress.downloaded / progress.total) * 100))
      : null;

  return (
    <Card className="p-6">
      <CardTitle>{t("settings.softwareUpdate.title")}</CardTitle>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        {t("settings.softwareUpdate.subtitle")}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={() => void runCheck()} disabled={checking || installing}>
          {checking ? (
            t("settings.softwareUpdate.checking")
          ) : (
            <>
              <RefreshCw className="mr-1.5 size-3.5" /> {t("settings.softwareUpdate.checkForUpdates")}
            </>
          )}
        </Button>
        <span className="text-xs text-muted">
          {t("settings.softwareUpdate.currentVersion", { version: version ?? APP_VERSION })}
        </span>
      </div>
      {check?.kind === "unavailable" ? (
        <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-xs text-muted">
          {t("settings.softwareUpdate.desktopOnly")}
        </p>
      ) : null}
      {check?.kind === "up-to-date" ? (
        <p className="mt-3 rounded-lg bg-ok-soft px-3 py-2 text-xs text-ok">
          {t("settings.softwareUpdate.upToDate", { version: check.currentVersion })}
        </p>
      ) : null}
      {check?.kind === "error" ? (
        <p className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-xs text-bad">{check.message}</p>
      ) : null}
      {check?.kind === "available" ? (
        <div className="mt-3 space-y-3">
          <div className="rounded-lg bg-accent-soft px-3 py-2.5 text-xs">
            <p className="font-medium text-ink">
              {t("settings.softwareUpdate.available", {
                version: check.version,
                currentVersion: check.currentVersion,
              })}
            </p>
            {check.notes ? (
              <p className="mt-1 leading-relaxed text-muted">{check.notes}</p>
            ) : null}
          </div>
          {installed ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={() => void relaunchApp().catch((e) => toast.error(String(e)))}>
                {t("settings.softwareUpdate.restartNow")}
              </Button>
              <span className="text-xs text-muted">
                {t("settings.softwareUpdate.restartNote", { version: check.version })}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={() => void install()} disabled={installing}>
                {installing
                  ? t("settings.softwareUpdate.installing")
                  : t("settings.softwareUpdate.downloadAndInstall", { version: check.version })}
              </Button>
              {progress ? (
                <span className="text-xs text-muted">
                  {pct !== null
                    ? `${pct}% · ${fmtBytes(progress.downloaded)} / ${fmtBytes(progress.total ?? 0)}`
                    : `${fmtBytes(progress.downloaded)} downloaded`}
                </span>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}

/**
 * Language picker — the only shipped locale is English today; options in
 * COMING_SOON_LANGUAGES render disabled so the roadmap is visible without
 * pretending to work.
 */
function LanguageCard() {
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.set);
  return (
    <Card className="p-6">
      <CardTitle>{t("settings.language.title")}</CardTitle>
      <p className="mt-1 text-xs leading-relaxed text-muted">{t("settings.language.subtitle")}</p>
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {SUPPORTED_LANGUAGES.map(({ code, label }) => (
          <button
            key={code}
            type="button"
            aria-pressed={language === code}
            onClick={() => setLanguage(code)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              language === code
                ? "border-kairo-blue/50 bg-kairo-blue/10 text-kairo-blue"
                : "border-line bg-card text-muted hover:bg-accent-soft hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
        {COMING_SOON_LANGUAGES.map(({ code, label }) => (
          <button
            key={code}
            type="button"
            disabled
            title={t("settings.language.comingSoon")}
            className="cursor-not-allowed rounded-full border border-line bg-accent-soft px-3 py-1 text-xs font-medium text-muted opacity-60"
          >
            {label} · {t("settings.language.comingSoon")}
          </button>
        ))}
      </div>
    </Card>
  );
}

/** Light/Dark segmented control — v4 boots dark (Midnight), user choice persists. */
function AppearanceCard() {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.set);
  const options = [
    { id: "light" as const, label: "Light", icon: Sun },
    { id: "dark" as const, label: "Dark", icon: Moon },
  ];
  return (
    <Card className="p-6">
      <CardTitle>Appearance</CardTitle>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Kairo v4 is designed around the Midnight look. Your choice is remembered on this machine.
      </p>
      <div className="mt-4 inline-flex items-center gap-1 rounded-xl border border-line bg-accent-soft p-1">
        {options.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={theme === id}
            onClick={() => setTheme(id)}
            className={cn(
              "flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-medium transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kairo-blue/50",
              theme === id
                ? "bg-kairo-midnight text-white shadow-sm dark:bg-gradient-to-br dark:from-kairo-blue dark:to-kairo-violet"
                : "text-muted hover:text-ink",
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>
    </Card>
  );
}

/** Brand about card — the horizontal lockup from the v4 brand kit. */
function AboutCard({ version }: { version?: string }) {
  const theme = useThemeStore((s) => s.theme);
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center gap-5 p-6">
        <img
          src={theme === "dark" ? "/brand/lockup-horizontal-dark-400.png" : "/brand/lockup-horizontal-light-400.png"}
          alt="Kairo — Your career. A brighter next step."
          draggable={false}
          className="h-16 w-auto rounded-xl select-none"
        />
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">
            v{version ?? APP_VERSION} · Local-first career intelligence workspace
          </h2>
          <p className="mt-1 text-xs text-muted">
            Tauri 2 · React · TypeScript · SQLite · Rust domain services
          </p>
          <p className="mt-1 text-xs text-muted">
            No fabrication, ever — every resume line traces back to verified evidence.
          </p>
          <p className="mt-2 text-xs">
            <Link to="/design" className="text-kairo-blue hover:underline">
              Design system &amp; state gallery
            </Link>
            <span className="text-muted"> — every primitive and screen state at a glance.</span>
          </p>
        </div>
      </div>
    </Card>
  );
}

function fmtStamp(stamp: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(stamp);
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]} UTC` : stamp;
}

function fmtBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function BackupsCard() {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState<BackupInfo | null>(null);
  const [restoreResult, setRestoreResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      setBackups(await ipc.listBackups());
    } catch (e) {
      toast.error(String(e));
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        setBackups(await ipc.listBackups());
      } catch (e) {
        toast.error(String(e));
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const create = async () => {
    setCreating(true);
    try {
      const info = await ipc.createBackup();
      toast.ok(`Backup saved: ${info.fileName}`);
      await refresh();
    } catch (e) {
      toast.error(String(e));
    } finally {
      setCreating(false);
    }
  };

  const restore = async (backup: BackupInfo) => {
    setBusy(true);
    try {
      const report = await ipc.restoreBackup(backup.fileName);
      const files =
        report.filesRestored > 0 ? `, ${report.filesRestored} PDF file(s)` : "";
      setRestoreResult({
        ok: true,
        detail: `Restored from ${backup.fileName} — schema at ${report.appliedMigrations} migration(s)${files}. Reloading…`,
      });
      setTimeout(() => window.location.reload(), 1600);
    } catch (e) {
      // The restore pipeline rolls the previous database and PDFs back on
      // failure; say so, and name the recovery action for the rare case the
      // rollback itself could not finish.
      const message = String(e);
      setRestoreResult({
        ok: false,
        detail: message.includes("rollback")
          ? message
          : `Restore failed — nothing was changed. Your current data and PDFs are untouched. (${message})`,
      });
      setBusy(false);
    }
  };

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <CardTitle>Backup &amp; restore</CardTitle>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void ipc.openBackupsDir().catch((e) => toast.error(String(e)))}
            title="Open the backups folder — copy an archive out, or drop one in to restore it here on a fresh install"
          >
            Open backups folder
          </Button>
          <Button size="sm" onClick={() => void create()} disabled={creating}>
            {creating ? "Backing up…" : "Create backup"}
          </Button>
        </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        A backup is one portable archive holding the database, every compiled and version PDF, and
        a hash-verified manifest — saved under the app&apos;s data directory (
        <span className="font-mono">backups/</span>). The ten most recent are kept. Restoring
        replaces all current data with the backup; drop an archive into the backups folder (even on
        a new machine) and it appears here. Older backups are upgraded to the current schema
        automatically.
      </p>
      {restoreResult ? (
        <div
          className={`mt-3 rounded-lg px-3 py-2.5 text-xs leading-relaxed ${
            restoreResult.ok
              ? "bg-ok-soft text-ok dark:bg-ok/10 dark:text-emerald-300"
              : "bg-bad-soft text-bad dark:bg-bad/10 dark:text-red-300"
          }`}
          role="status"
        >
          {restoreResult.detail}
        </div>
      ) : null}
      {loaded && backups.length === 0 ? (
        <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-xs text-muted">
          No backups yet — create one before importing data you care about.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {backups.map((backup) => (
            <li key={backup.fileName} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs text-ink">{backup.fileName}</p>
                <p className="text-xs text-muted">
                  {fmtStamp(backup.createdAt)} · {fmtBytes(backup.bytes)}
                  {backup.kind === "archive"
                    ? ` · ${backup.jobCount ?? "?"} job(s), ${backup.versionCount ?? "?"} version(s)`
                    : " · database only (legacy)"}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => setRestoring(backup)}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!restoring}
        title="Restore backup"
        message={`Replace ALL current data with "${restoring?.fileName ?? ""}"? Everything changed since that backup is lost. The app reloads afterwards.`}
        onConfirm={() => {
          if (restoring) void restore(restoring);
        }}
        onClose={() => setRestoring(null)}
      />
    </Card>
  );
}


const PROVIDER_PRESETS: { label: string; baseUrl: string; hint: string }[] = [
  { label: "OpenAI", baseUrl: "https://api.openai.com/v1", hint: "Cloud — API key required" },
  { label: "Ollama (local)", baseUrl: "http://localhost:11434/v1", hint: "No key needed — run `ollama serve`" },
  { label: "LM Studio (local)", baseUrl: "http://localhost:1234/v1", hint: "No key needed — start the local server" },
];

function AiProviderCard() {
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const config = await ipc.aiGetConfig();
        setBaseUrl(config.baseUrl);
        setModel(config.model);
        setHasKey(config.hasApiKey);
      } catch (e) {
        toast.error(String(e));
      }
    })();
  }, []);

  const save = async (clearKey = false) => {
    setSaving(true);
    try {
      // An explicitly cleared key removes the stored credential so local
      // providers run without auth.
      const saved = await ipc.aiSaveConfig(baseUrl, model, clearKey ? "" : apiKey.trim() ? apiKey : undefined);
      setHasKey(saved.hasApiKey);
      setApiKey("");
      toast.ok(clearKey ? "Stored API key cleared" : "AI provider settings saved");
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSaving(false);
    }
  };

  const fetchModels = async () => {
    if (!baseUrl.trim()) return;
    setLoadingModels(true);
    try {
      const list = await ipc.aiListModels(baseUrl);
      setModels(list);
      if (list.length === 0) {
        toast.error("The provider listed no models — is the server running with a model installed?");
      }
    } catch (e) {
      toast.error(String(e));
    } finally {
      setLoadingModels(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const answer = await ipc.aiTestConnection();
      setTestResult({ ok: true, message: `Provider replied: ${answer}` });
    } catch (e) {
      setTestResult({ ok: false, message: String(e) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card className="p-6">
      <CardTitle>AI provider &middot; grounded tailoring</CardTitle>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Any OpenAI-compatible endpoint (OpenAI, Groq, OpenRouter, a local Ollama server). The API
        key is stored in the Windows Credential Manager &mdash; never in the database or plan
        files. Tailoring is optional; everything else in Kairo works without it.
      </p>
      <div className="mt-4 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {PROVIDER_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              title={preset.hint}
              onClick={() => setBaseUrl(preset.baseUrl)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                baseUrl === preset.baseUrl
                  ? "border-kairo-blue/50 bg-kairo-blue/10 text-kairo-blue"
                  : "border-line bg-card text-muted hover:bg-accent-soft hover:text-ink",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <Field label="Base URL">
          <Input
            value={baseUrl}
            placeholder="http://localhost:11434/v1"
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Model" hint={models.length > 0 ? `${models.length} available` : undefined}>
            <Input
              value={model}
              placeholder="llama3.1:8b"
              list="ai-model-list"
              onChange={(e) => setModel(e.target.value)}
            />
            <datalist id="ai-model-list">
              {models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Field>
          <Field
            label="API key"
            hint={hasKey ? "a key is stored — leave blank to keep it" : "not set (fine for local providers)"}
          >
            <Input
              type="password"
              value={apiKey}
              placeholder={hasKey ? "••••••••" : "not needed for local models"}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </Field>
        </div>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void fetchModels()} disabled={loadingModels || !baseUrl.trim()}>
          {loadingModels ? "Fetching…" : "Fetch model list from provider"}
        </Button>
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => void save()} disabled={saving || !baseUrl.trim() || !model.trim()}>
            {saving ? "Saving…" : "Save settings"}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void test()} disabled={testing}>
            {testing ? "Testing…" : "Test connection"}
          </Button>
          {hasKey ? (
            <Button size="sm" variant="ghost" className="text-bad dark:text-red-400" onClick={() => void save(true)} disabled={saving}>
              Clear stored key
            </Button>
          ) : null}
          {testResult ? (
            <span className={testResult.ok ? "text-xs text-ok" : "text-xs text-bad"}>
              {testResult.ok ? "✓ " : "✕ "}
              {testResult.message}
            </span>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
