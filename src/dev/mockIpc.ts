/**
 * Dev-only Tauri IPC mock. Installs `window.__TAURI_INTERNALS__` so the real
 * app runs in a plain browser against fixtures. Enabled via the `?mock` dev
 * entry (mock.html) — never bundled into the production app.
 */
import { mockApplications, mockBullets, mockClaimRules, mockDashboard, mockDiagnostics, mockEvidence, mockExperiences, mockAchievements, mockCertifications, mockJobs, mockPlan, mockProfile, mockProjects, mockRequirements, mockSkills, mockSuggestions, mockVersions } from "./fixtures";
import { parseCertificate, parseGithubRepo, parseResume } from "./mockParsers";
import type {
  CanonicalBullet,
  Certification,
  ClaimRule,
  Evidence,
  Experience,
  Project,
  Achievement,
  Skill,
  SkillRef,
} from "../lib/types";

type Handler = (args: Record<string, unknown>) => unknown;

const jobs = structuredClone(mockJobs);
const applications = structuredClone(mockApplications);
const skills = structuredClone(mockSkills);
const profile = structuredClone(mockProfile);
const plan = structuredClone(mockPlan);
const suggestions = structuredClone(mockSuggestions);
const versions = structuredClone(mockVersions);
let onboardingState: string | null = null;

// Education has no fixture import — one seeded row the batch can append to.
const educations = [
  {
    id: 1,
    institution: "Riverside Institute of Technology, Chennai",
    degree: "Bachelor of Technology",
    fieldOfStudy: "Computer Science & Systems Engineering",
    description: "",
    startDate: "2023-09",
    endDate: "2027-05",
    isCurrent: false,
  },
];

const wrappedLines = (text: string) =>
  text.length === 0 ? 0 : Math.max(1, Math.ceil(text.length / 95));

// In-session mutation helpers for the fixture-backed vault lists.
const nextId = (list: { id: number }[]) => Math.max(...list.map((x) => x.id), 0) + 1;

function replaceById<T extends { id: number }>(list: T[], item: unknown): T {
  const next = item as T;
  const idx = list.findIndex((x) => x.id === next.id);
  if (idx >= 0) list[idx] = next;
  return next;
}

function removeById(list: { id: number }[], id: unknown) {
  const idx = list.findIndex((x) => x.id === Number(id));
  if (idx >= 0) list.splice(idx, 1);
  return { ok: true };
}

function estimateLines(p: typeof mockPlan): number {
  let lines = 4 + p.education.length * 2;
  for (const item of [...p.experience, ...p.projects]) {
    if (item.excluded) continue;
    lines += 2;
    const bullets =
      item.bullets.filter((b) => !b.excluded).map((b) => b.text) ||
      [];
    if (bullets.length > 0) {
      for (const b of bullets) lines += wrappedLines(b);
    } else {
      for (const l of item.description.split("\n")) {
        if (l.trim().length > 5) lines += wrappedLines(l);
      }
    }
  }
  return lines;
}

const handlers: Record<string, Handler> = {
  // foundation
  get_diagnostics: () => mockDiagnostics,
  db_smoke_test: () => ({ ok: true, tokenWritten: "mock-token" }),

  // jobs
  list_jobs: () => jobs,
  get_job: (a) => {
    const job = jobs.find((j) => j.id === a.id) ?? jobs[0];
    return { ...job, requirementCount: 12 };
  },
  create_job_with_requirements: (a) => {
    const job = a.job as (typeof jobs)[number] & { id?: number };
    const next = {
      ...job,
      id: Math.max(...jobs.map((j) => j.id), 0) + 1,
      requirementCount: (a.requirements as unknown[])?.length ?? 0,
    };
    jobs.push(next);
    const created = (a.requirements as (typeof mockRequirements)[number][] | undefined) ?? [];
    created.forEach((r) => {
      mockRequirements.push({ ...r, id: nextId(mockRequirements), jobId: next.id });
    });
    return { job: next, requirements: mockRequirements.filter((r) => r.jobId === next.id) };
  },
  update_job: (a) => {
    const job = a.job as (typeof jobs)[number];
    const idx = jobs.findIndex((j) => j.id === job.id);
    if (idx >= 0) jobs[idx] = job;
    return job;
  },
  delete_job: () => ({ ok: true }),
  list_requirements: (a) => mockRequirements.filter((r) => r.jobId === Number(a.jobId)),
  add_requirement: (a) => {
    const r = {
      ...(a.requirement as (typeof mockRequirements)[number]),
      id: nextId(mockRequirements),
    };
    mockRequirements.push(r);
    return r;
  },
  update_requirement: (a) => replaceById(mockRequirements, a.requirement),
  delete_requirement: (a) => removeById(mockRequirements, a.id),
  parse_jd: () => ({
    role: "Software Engineering Intern",
    company: "",
    url: "",
    seniority: "Internship",
    domain: "Software",
    requirements: [],
  }),

  // composer / plan
  run_composer: () => plan,
  get_plan: () => ({ config: plan.config, plan }),
  save_plan: (a) => {
    Object.assign(plan, a.plan);
    return { ok: true, revision: 1 };
  },
  estimate_plan_lines: (a) => estimateLines(a.plan as typeof mockPlan),

  // matching
  run_job_match: () => ({
    matchingVersion: 1,
    weights: { requiredSkills: 0.4, preferredSkills: 0.15, responsibilities: 0.2, domain: 0.1, recency: 0.05, evidenceStrength: 0.1 },
    overallScore: 0.72,
    components: { requiredSkills: 0.8, preferredSkills: 0.5, responsibilities: 0.7, domain: 0.6, recency: 0.9, evidenceStrength: 0.66 },
    results: [],
    entityRanking: [],
  }),
  get_match: () => null,

  // tailoring
  tailor_list: () => suggestions,
  tailor_suggest: (a) => {
    const existing = suggestions.find((x) => x.bulletId === a.bulletId);
    if (existing) return existing;
    const created = {
      id: suggestions.length + 1,
      jobId: 3,
      bulletId: Number(a.bulletId),
      originalText: "Original bullet text",
      suggestedText: "Tailored bullet text (mock)",
      status: "pending" as const,
      validation: { ok: true, violations: [] },
      model: "mock",
    };
    suggestions.unshift(created);
    return created;
  },
  tailor_delete: (a) => {
    const idx = suggestions.findIndex((x) => x.id === a.id);
    if (idx >= 0) suggestions.splice(idx, 1);
    return { ok: true };
  },
  tailor_plan_batch: () => ({
    suggestions,
    model: "mock",
    batchUsed: true,
    cancelled: false,
    durationMs: 1400,
    promptTokens: 950,
    completionTokens: 320,
  }),
  tailor_cancel: () => ({ ok: true }),
  claim_changes: () => ({ ok: true, violations: [] }),
  tailor_save_manual_edit: () => ({ ok: true, violations: [] }),
  tailor_set_status: (a) => {
    const s = suggestions.find((x) => x.id === a.id);
    if (s && typeof a.text === "string") s.suggestedText = a.text;
    return s;
  },

  // PDF
  export_cancel: () => true,
  export_pdf: () => ({
    artifact: {
      jobId: 3,
      texPath: "mock://resume.tex",
      pdfPath: "sample-resume.pdf",
      pageCount: 1,
      compiledAt: new Date().toISOString(),
      templateId: "jake",
      paper: "letter",
      fingerprint: "mock-fingerprint",
      pdfHash: "mock-hash",
    },
    logTail: "mock compile ok",
  }),
  get_pdf_artifact: () => ({
    jobId: 3,
    texPath: "mock://resume.tex",
    pdfPath: "sample-resume.pdf",
    pageCount: 1,
    compiledAt: "2026-09-17T20:12:00",
    templateId: "jake",
    paper: "letter",
    fingerprint: null,
    pdfHash: null,
  }),
  get_pdf_status: () => ({
    state: "current",
    planRevision: 1,
    artifactPlanRevision: 1,
    templateId: "jake",
    artifactTemplateId: "jake",
    paper: "letter",
    artifactPaper: "letter",
    pageCount: 1,
    compiledAt: "2026-09-17T20:12:00",
    pdfHash: "mock-hash",
    reviewedPdfHash: "mock-hash",
    reviewedAt: "2026-09-17 20:13:00",
  }),
  read_job_pdf_bytes: async () => {
    const res = await fetch("sample-resume.pdf");
    const buf = await res.arrayBuffer();
    return Array.from(new Uint8Array(buf));
  },
  read_version_pdf_bytes: async () => {
    const res = await fetch("sample-resume.pdf");
    const buf = await res.arrayBuffer();
    return Array.from(new Uint8Array(buf));
  },
  open_job_pdf: () => undefined,
  open_version_pdf: () => undefined,
  reveal_job_pdf: () => undefined,
  reveal_version_pdf: () => undefined,
  save_job_pdf_to_downloads: (a) => String(a.customName ?? "resume.pdf"),
  save_version_pdf_to_downloads: (a) => String(a.customName ?? "resume.pdf"),

  // versions
  save_resume_version: () => {
    const v = {
      id: versions.length + 1,
      jobId: 3,
      versionNumber: versions.length + 1,
      createdAt: new Date().toISOString(),
      pdfPath: "sample-resume.pdf",
      snapshot: {
        versionNumber: versions.length + 1,
        job: mockJobs[0],
        requirements: [],
        plan,
        acceptedTailorings: [],
        matchingVersion: 1,
        composerVersion: 1,
        templateVersion: 1,
        pdfPath: "sample-resume.pdf",
      },
    };
    versions.unshift(v);
    return v;
  },
  list_resume_versions: () => versions,

  // vault (records live in fixtures; create/update/delete mutate in-session)
  list_projects: () => mockProjects,
  list_experiences: () => mockExperiences,
  list_education: () => educations,
  list_certifications: () => mockCertifications,
  list_achievements: () => mockAchievements,
  list_skills: () => skills,
  get_profile: () => profile,
  upsert_profile: (a) => Object.assign(profile, a.profile),
  create_project: (a) => {
    const p = { ...(a.project as Project), id: nextId(mockProjects) };
    mockProjects.unshift(p);
    return p;
  },
  create_experience: (a) => {
    const e = { ...(a.experience as Experience), id: nextId(mockExperiences) };
    mockExperiences.unshift(e);
    return e;
  },
  create_education: (a) => {
    const e = { ...(a.education as (typeof educations)[number]), id: nextId(educations) };
    educations.unshift(e);
    return e;
  },
  create_certification: (a) => {
    const c = { ...(a.certification as Certification), id: nextId(mockCertifications) };
    mockCertifications.unshift(c);
    return c;
  },
  create_achievement: (a) => {
    const ach = { ...(a.achievement as Achievement), id: nextId(mockAchievements) };
    mockAchievements.unshift(ach);
    return ach;
  },
  create_skill: (a) => {
    const s = { ...(a.skill as Skill), id: nextId(skills) };
    if (!skills.some((x) => x.canonicalName.toLowerCase() === s.canonicalName.toLowerCase())) {
      skills.push(s);
    }
    return s;
  },
  update_project: (a) => replaceById(mockProjects, a.project),
  update_experience: (a) => replaceById(mockExperiences, a.experience),
  update_education: (a) => replaceById(educations, a.education),
  update_certification: (a) => replaceById(mockCertifications, a.certification),
  update_achievement: (a) => replaceById(mockAchievements, a.achievement),
  update_skill: (a) => a.skill,
  delete_project: (a) => removeById(mockProjects, a.id),
  delete_experience: (a) => removeById(mockExperiences, a.id),
  delete_education: (a) => removeById(educations, a.id),
  delete_certification: (a) => removeById(mockCertifications, a.id),
  delete_achievement: (a) => removeById(mockAchievements, a.id),
  delete_skill: () => ({ ok: true }),
  vault_delete_batch: (a) => {
    const lists: Record<string, { id: number }[]> = {
      project: mockProjects,
      experience: mockExperiences,
      education: educations,
      certification: mockCertifications,
      achievement: mockAchievements,
      skill: skills,
    };
    const list = lists[String(a.entityType)] ?? [];
    const ids = new Set<number>(((a.ids as number[]) ?? []).map(Number));
    let deleted = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      if (ids.has(list[i].id)) {
        list.splice(i, 1);
        deleted++;
      }
    }
    return { deleted };
  },
  list_evidence: (a) =>
    mockEvidence.filter((e) => e.entityType === a.entityType && e.entityId === Number(a.entityId)),
  list_bullets: (a) =>
    mockBullets.filter((b) => b.entityType === a.entityType && b.entityId === Number(a.entityId)),
  list_claim_rules: (a) =>
    mockClaimRules.filter(
      (r) =>
        (r.entityType === null || r.entityType === a.entityType) &&
        (r.entityId === null || r.entityId === Number(a.entityId)),
    ),
  create_evidence: (a) => {
    const e = { ...(a.evidence as Evidence), id: nextId(mockEvidence) };
    mockEvidence.unshift(e);
    return e;
  },
  update_evidence: (a) => replaceById(mockEvidence, a.evidence),
  delete_evidence: (a) => removeById(mockEvidence, a.id),
  create_bullet: (a) => {
    const b = { ...(a.bullet as CanonicalBullet), id: nextId(mockBullets) };
    mockBullets.unshift(b);
    return b;
  },
  update_bullet: (a) => replaceById(mockBullets, a.bullet),
  delete_bullet: (a) => removeById(mockBullets, a.id),
  create_claim_rule: (a) => {
    const r = { ...(a.rule as ClaimRule), id: nextId(mockClaimRules) };
    mockClaimRules.unshift(r);
    return r;
  },
  update_claim_rule: (a) => replaceById(mockClaimRules, a.rule),
  delete_claim_rule: (a) => removeById(mockClaimRules, a.id),
  add_skill_alias: (a) => ({ id: 1, alias: String(a.alias ?? "") }),
  delete_skill_alias: () => ({ ok: true }),

  // applications
  list_applications: () => applications,
  create_application: (a) => {
    const app = a.application as (typeof applications)[number] & { id?: number };
    const next = { ...app, id: Math.max(...applications.map((x) => x.id), 0) + 1 };
    applications.unshift(next);
    return next;
  },
  update_application: (a) => a.application,
  set_application_status: (a) => {
    const app = applications.find((x) => x.id === a.id);
    if (app) app.status = a.status as (typeof app)["status"];
    return app;
  },
  delete_application: () => ({ ok: true }),

  // interview / dashboard / settings
  generate_interview_prep: (a) => ({
    jobLabel: jobs.find((j) => j.id === a.jobId)?.roleTitle ?? "Job",
    questions: [
      {
        category: "project_deep_dive",
        question: "Walk me through the producer-consumer pipeline in WatchDog — why async?",
        why: "Directly references your WatchDog project bullet.",
        evidenceRefs: ["benchmark-notes.md"],
      },
      {
        category: "technical_skill",
        question: "How does WAL persistence differ from append-only logs in your PyKV cache?",
        why: "JD mentions databases; your vault shows SQLite + AOF experience.",
        evidenceRefs: [],
      },
    ],
    inputs: { rawJdChars: 2400, requirementCount: 12, planBulletCount: 9, gapCount: 2, evidenceCount: 18 },
  }),
  get_dashboard: () => mockDashboard,
  ai_get_config: () => ({
    baseUrl: "http://localhost:11434/v1",
    model: "qwen3.5:9b",
    hasApiKey: false,
  }),
  ai_save_config: (a) => ({ baseUrl: String(a.baseUrl), model: String(a.model), hasApiKey: Boolean(a.apiKey) }),
  ai_list_models: () => ["qwen3.5:9b", "llama3.1:8b", "mistral:7b"],
  ai_test_connection: () => "ok (mock)",
  list_backups: () => [],
  create_backup: () => ({
    fileName: `kairo-backup-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "")}.zip`,
    path: "mock://backups",
    bytes: 102400,
    createdAt: new Date().toISOString().slice(0, 19).replace(/[-:T]/g, ""),
    kind: "archive",
    jobCount: 3,
    versionCount: 2,
  }),
  restore_backup: () => ({ ok: true, appliedMigrations: 13, filesRestored: 12 }),
  open_backups_dir: () => undefined,

  // Recently deleted — the mock keeps everything live (nothing trashed).
  trash_list: () => [],
  trash_restore: () => ({ ok: true }),
  trash_purge: () => ({ ok: true }),

  // Provenance + first-run — the demo vault already has content.
  mark_verified: () => undefined,
  get_onboarding_state: () => onboardingState,
  set_onboarding_state: (a) => {
    onboardingState = String(a.value ?? "");
    return { ok: true };
  },
  clear_onboarding_state: () => {
    onboardingState = null;
    return { ok: true };
  },
  unmark_verified: () => undefined,
  get_onboarding_status: () => ({
    hasProfile: true,
    projectCount: 2,
    experienceCount: 1,
    educationCount: 1,
    skillCount: 6,
    jobCount: 3,
    importedUnreviewed: 1,
    hasAnyContent: true,
  }),
  get_home_overview: () => [
    {
      jobId: 3,
      roleTitle: "Senior Frontend Engineer",
      company: "Northwind",
      hasPlan: true,
      pdfState: "stale",
      lastActivity: "2026-10-01 09:30:00",
    },
    {
      jobId: 2,
      roleTitle: "Platform Engineer",
      company: "Hopper",
      hasPlan: true,
      pdfState: "current",
      lastActivity: "2026-09-28 14:00:00",
    },
    {
      jobId: 1,
      roleTitle: "Full-stack Developer",
      company: "Lumon",
      hasPlan: false,
      pdfState: "missing",
      lastActivity: "2026-09-20 11:00:00",
    },
  ],

  // import parsers (pure heuristics — the real extraction lives in the backend)
  parse_resume_text: (a) => parseResume(String(a.text ?? "")),
  parse_certificate_text: (a) => parseCertificate(String(a.text ?? "")),
  github_repo_candidate: (a) => parseGithubRepo(String(a.owner ?? ""), String(a.repo ?? "")),
  import_resume_batch: (a) => {
    const b = (a.batch ?? {}) as {
      profile?: Record<string, unknown> | null;
      projects?: Record<string, unknown>[];
      experiences?: Record<string, unknown>[];
      education?: Record<string, unknown>[];
      achievements?: Record<string, unknown>[];
      skills?: { name?: string }[];
    };
    if (b.profile) Object.assign(profile, b.profile);

    // Resolve-or-create every skill; records link by canonical name.
    const nameId = new Map<string, number>();
    const skillIdFor = (name: string): number => {
      const lower = name.trim().toLowerCase();
      if (!lower) return 0;
      const existing = skills.find(
        (s) =>
          s.canonicalName.toLowerCase() === lower ||
          s.aliases.some((al) => al.alias.toLowerCase() === lower),
      );
      if (existing) {
        nameId.set(lower, existing.id);
        return existing.id;
      }
      const created = {
        id: nextId(skills),
        canonicalName: name.trim(),
        category: "other" as const,
        aliases: [],
      };
      skills.push(created);
      nameId.set(lower, created.id);
      return created.id;
    };
    for (const s of b.skills ?? []) skillIdFor(String(s?.name ?? ""));

    const linkSkills = (names: unknown): SkillRef[] => {
      const out: SkillRef[] = [];
      for (const n of (names as string[]) ?? []) {
        const id = skillIdFor(n);
        if (id > 0) out.push({ skillId: id, canonicalName: n.trim(), confidence: 3 });
      }
      return out;
    };

    const projectIds = (b.projects ?? []).map((p) => {
      const draft = p as Record<string, unknown> & { skills?: string[] };
      const created = {
        ...(draft as unknown as Project),
        id: nextId(mockProjects),
        skills: linkSkills(draft.skills),
        evidenceCount: 0,
        origin: "imported" as const,
      };
      mockProjects.unshift(created);
      return created.id;
    });

    const experienceIds = (b.experiences ?? []).map((e) => {
      const draft = e as Record<string, unknown>;
      const text = `${draft.organization ?? ""} ${draft.role ?? ""} ${draft.description ?? ""}`.toLowerCase();
      const linked: SkillRef[] = [];
      for (const [name, id] of nameId) {
        if (text.includes(name)) linked.push({ skillId: id, canonicalName: name, confidence: 3 });
      }
      const created = {
        ...(draft as unknown as Experience),
        id: nextId(mockExperiences),
        skills: linked,
        evidenceCount: 0,
        origin: "imported" as const,
      };
      mockExperiences.unshift(created);
      return created.id;
    });

    const educationIds = (b.education ?? []).map((e) => {
      const created = {
        ...(e as (typeof educations)[number]),
        id: nextId(educations),
      };
      educations.unshift(created);
      return created.id;
    });

    const achievementIds = (b.achievements ?? []).map((ach) => {
      const created = {
        ...(ach as unknown as Achievement),
        id: nextId(mockAchievements),
        evidenceCount: 0,
        origin: "imported" as const,
      };
      mockAchievements.unshift(created);
      return created.id;
    });

    return {
      profileSaved: Boolean(b.profile),
      projectIds,
      experienceIds,
      educationIds,
      achievementIds,
      certificationIds: [],
      skillIds: [...new Set(nameId.values())],
      mergedProjectIds: [],
      mergedExperienceIds: [],
      mergedEducationIds: [],
      mergedAchievementIds: [],
    };
  },
};

export function installMockIpc() {
  const internals = {
    transformCallback: (cb: unknown) => cb,
    invoke: (cmd: string, args: Record<string, unknown> = {}) => {
      const handler = handlers[cmd];
      if (!handler) {
        return Promise.reject(new Error(`[mock] command not implemented: ${cmd}`));
      }
      try {
        return Promise.resolve(handler(args));
      } catch (e) {
        return Promise.reject(e instanceof Error ? e : new Error(String(e)));
      }
    },
    metadata: {
      currentWindow: { label: "main" },
      currentWebview: { label: "main", windowLabel: "main" },
    },
    plugins: {},
  };
  (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = internals;
  // The dev PDF fixture lives in /public — copy it there when missing.
  console.info("[kairo dev] Tauri IPC mock installed — backend calls resolve to fixtures.");
}
