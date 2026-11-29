import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Splash } from "../components/Splash";
import { CommandPalette, useCommandPalette } from "../components/CommandPalette";
import { Sidebar } from "./shell/Sidebar";
import { TopBar } from "./shell/TopBar";
import { ToastHost } from "../components/ui/Toast";
import { Skeleton } from "../components/ui/Feedback";
import { useAppStore } from "../stores/appStore";
import { ipc } from "../lib/ipc";
import type { OnboardingStatus } from "../lib/types";
import { useTopBarStore } from "../stores/topBarStore";
const DashboardPage = lazy(() => import("../features/dashboard/DashboardPage"));
const OnboardingPage = lazy(() => import("../features/onboarding/OnboardingPage"));
const VaultPage = lazy(() => import("../features/vault/VaultPage"));
const SkillsPage = lazy(() => import("../features/vault/SkillsPage"));
const JobsPage = lazy(() => import("../features/jobs/JobsPage"));
const JobWorkspacePage = lazy(() => import("../features/jobs/JobWorkspacePage"));
const ResumeStudioPage = lazy(() => import("../features/resume-studio/ResumeStudioPage"));
const ApplicationsPage = lazy(() => import("../features/applications/ApplicationsPage"));
const SettingsPage = lazy(() => import("../features/settings/SettingsPage"));
const DesignPage = lazy(() => import("../features/design/DesignPage"));

/** Route title keys — resolved through t() so a locale swap relabels the shell. */
const TITLE_KEYS: Record<string, string> = {
  "/": "nav.home",
  "/onboarding": "nav.getStarted",
  "/story": "nav.myStory",
  "/skills": "nav.skills",
  "/jobs": "nav.workspaces",
  "/resume-studio": "nav.resumeStudio",
  "/applications": "nav.applications",
  "/settings": "nav.settings",
  "/design": "nav.design",
};

/** Location trail derived from the URL; pages can override via the store. */
function crumbsFor(pathname: string, t: TFunction): { label: string; to?: string }[] {
  if (/^\/jobs\/\d+\/resume/.test(pathname)) {
    const id = pathname.split("/")[2];
    return [
      { label: t("nav.workspaces"), to: "/jobs" },
      { label: t("nav.job", { id }), to: `/jobs/${id}` },
      { label: t("nav.resume") },
    ];
  }
  if (/^\/jobs\/\d+/.test(pathname)) {
    const id = pathname.split("/")[2];
    return [
      { label: t("nav.workspaces"), to: "/jobs" },
      { label: t("nav.job", { id }) },
    ];
  }
  const key = TITLE_KEYS[pathname];
  return key ? [{ label: t(key) }] : [];
}

export default function App() {
  const location = useLocation();
  const { t } = useTranslation();
  const loadDiagnostics = useAppStore((s) => s.loadDiagnostics);
  const { open: paletteOpen, openPalette, closePalette } = useCommandPalette();
  // Slice subscriptions: the shell must not re-render (taking every mounted
  // page with it) on unrelated top-bar updates like autosave ticks.
  const topBarCrumbs = useTopBarStore((s) => s.crumbs);
  const topBarSaveState = useTopBarStore((s) => s.saveState);
  const topBarPrimaryAction = useTopBarStore((s) => s.primaryAction);
  // First run: a blank slate goes straight to the guided flow.
  const [status, setStatus] = useState<OnboardingStatus | null>(null);

  useEffect(() => {
    void loadDiagnostics();
    ipc
      .getOnboardingStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, [loadDiagnostics, location.pathname]);

  // The shell clears page-published top-bar state on every navigation so a
  // stale breadcrumb/action never bleeds into the next page.
  useEffect(() => {
    useTopBarStore.getState().clear();
  }, [location.pathname]);

  const needsOnboarding = status !== null && !status.hasAnyContent && location.pathname === "/";

  return (
    <div className="flex h-screen overflow-hidden bg-surface text-ink">
      <Splash />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          crumbs={topBarCrumbs ?? crumbsFor(location.pathname, t)}
          saveState={topBarSaveState ?? undefined}
          primaryAction={topBarPrimaryAction ?? undefined}
          onSearchClick={openPalette}
        />
        <main id="app-main" className="flex-1 overflow-y-auto">
          {/* Keyed by path so each page plays the enter animation on navigation. */}
          <div key={location.pathname} className="page-enter h-full">
            <Suspense fallback={<div className="mx-auto max-w-6xl space-y-5 p-8" aria-label="Loading page"><Skeleton className="h-10 w-72" /><Skeleton className="h-48 w-full" /><Skeleton className="h-48 w-full" /></div>}><Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route path="/story" element={<VaultPage />} />
              <Route path="/skills" element={<SkillsPage />} />
              {/* Old routes keep working: the story moved, interview moved
                  into each job workspace. */}
              <Route path="/vault" element={<Navigate to="/story" replace />} />
              <Route path="/interview" element={<Navigate to="/jobs" replace />} />
              <Route path="/jobs" element={<JobsPage />} />
              <Route path="/jobs/:jobId" element={<JobWorkspacePage />} />
              <Route path="/jobs/:jobId/resume" element={<ResumeStudioPage />} />
              {/* Legacy global link: the editor is job-scoped now. */}
              <Route path="/resume-studio" element={<Navigate to="/jobs" replace />} />
              <Route path="/applications" element={<ApplicationsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/design" element={<DesignPage />} />
              {/* Catch-all: an invalid or stale URL must never render a blank
                  screen — first run goes to onboarding, everyone else home. */}
              <Route
                path="*"
                element={<Navigate to={needsOnboarding ? "/onboarding" : "/"} replace />}
              />
            </Routes></Suspense>
          </div>
        </main>
      </div>
      <ToastHost />
      <CommandPalette open={paletteOpen} onClose={closePalette} />
    </div>
  );
}
