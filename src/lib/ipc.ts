import { invoke } from "@tauri-apps/api/core";
import type {
  Achievement,
  AiConfigView,
  Application,
  CanonicalBullet,
  Certification,
  CertificateCandidate,
  ClaimRule,
  ComposerConfig,
  Diagnostics,
  Education,
  Evidence,
  EvidenceDecision,
  EvidenceSelection,
  Experience,
  GithubRepoCandidate,
  ImportBatch,
  ImportBatchResult,
  Job,
  JobExtraction,
  JobRequirement,
  JobWithRequirements,
  MatchReport,
  Profile,
  Project,
  ResumeImport,
  ResumePlan,
  Skill,
  SmokeTestResult,
  TailorBatchReport,
  TailorSuggestion,
  PdfArtifact,
  PdfStatusView,
  ResumeVersion,
  InterviewPrep,
  ValidationResult,
  DashboardOverview,
  BackupInfo,
  RestoreOk,
  TrashItem,
  OnboardingStatus,
  JobHomeRow,
} from "./types";

/**
 * Typed command boundary — every Tauri call goes through here so command names
 * and payload shapes stay in one place (spec §3.3).
 */
export const ipc = {
  // Foundation
  getDiagnostics: (): Promise<Diagnostics> => invoke<Diagnostics>("get_diagnostics"),
  dbSmokeTest: (): Promise<SmokeTestResult> => invoke<SmokeTestResult>("db_smoke_test"),

  // Projects
  listProjects: (): Promise<Project[]> => invoke<Project[]>("list_projects"),
  createProject: (project: Project): Promise<Project> =>
    invoke<Project>("create_project", { project }),
  updateProject: (project: Project): Promise<Project> =>
    invoke<Project>("update_project", { project }),
  deleteProject: (id: number): Promise<void> => invoke("delete_project", { id }),

  // Batch operations — one transaction, all-or-nothing
  vaultDeleteBatch: (entityType: string, ids: number[]): Promise<{ deleted: number }> =>
    invoke<{ deleted: number }>("vault_delete_batch", { entityType, ids }),

  // Experience
  listExperiences: (): Promise<Experience[]> => invoke<Experience[]>("list_experiences"),
  createExperience: (experience: Experience): Promise<Experience> =>
    invoke<Experience>("create_experience", { experience }),
  updateExperience: (experience: Experience): Promise<Experience> =>
    invoke<Experience>("update_experience", { experience }),
  deleteExperience: (id: number): Promise<void> => invoke("delete_experience", { id }),

  // Education
  listEducation: (): Promise<Education[]> => invoke<Education[]>("list_education"),
  createEducation: (education: Education): Promise<Education> =>
    invoke<Education>("create_education", { education }),
  updateEducation: (education: Education): Promise<Education> =>
    invoke<Education>("update_education", { education }),
  deleteEducation: (id: number): Promise<void> => invoke("delete_education", { id }),

  // Certifications
  listCertifications: (): Promise<Certification[]> => invoke<Certification[]>("list_certifications"),
  createCertification: (certification: Certification): Promise<Certification> =>
    invoke<Certification>("create_certification", { certification }),
  updateCertification: (certification: Certification): Promise<Certification> =>
    invoke<Certification>("update_certification", { certification }),
  deleteCertification: (id: number): Promise<void> => invoke("delete_certification", { id }),

  // Achievements
  listAchievements: (): Promise<Achievement[]> => invoke<Achievement[]>("list_achievements"),
  createAchievement: (achievement: Achievement): Promise<Achievement> =>
    invoke<Achievement>("create_achievement", { achievement }),
  updateAchievement: (achievement: Achievement): Promise<Achievement> =>
    invoke<Achievement>("update_achievement", { achievement }),
  deleteAchievement: (id: number): Promise<void> => invoke("delete_achievement", { id }),

  // Skills + aliases
  listSkills: (): Promise<Skill[]> => invoke<Skill[]>("list_skills"),
  createSkill: (skill: Skill): Promise<Skill> => invoke<Skill>("create_skill", { skill }),
  updateSkill: (skill: Skill): Promise<Skill> => invoke<Skill>("update_skill", { skill }),
  deleteSkill: (id: number): Promise<void> => invoke("delete_skill", { id }),
  addSkillAlias: (skillId: number, alias: string): Promise<void> =>
    invoke("add_skill_alias", { skillId, alias }),
  deleteSkillAlias: (aliasId: number): Promise<void> => invoke("delete_skill_alias", { aliasId }),

  // Profile
  getProfile: (): Promise<Profile | null> => invoke<Profile | null>("get_profile"),
  upsertProfile: (profile: Profile): Promise<Profile> =>
    invoke<Profile>("upsert_profile", { profile }),

  // Evidence & trust (Phase 2)
  listEvidence: (entityType: string, entityId: number): Promise<Evidence[]> =>
    invoke<Evidence[]>("list_evidence", { entityType, entityId }),
  createEvidence: (evidence: Evidence): Promise<Evidence> =>
    invoke<Evidence>("create_evidence", { evidence }),
  updateEvidence: (evidence: Evidence): Promise<Evidence> =>
    invoke<Evidence>("update_evidence", { evidence }),
  deleteEvidence: (id: number): Promise<void> => invoke("delete_evidence", { id }),
  listBullets: (entityType: string, entityId: number): Promise<CanonicalBullet[]> =>
    invoke<CanonicalBullet[]>("list_bullets", { entityType, entityId }),
  createBullet: (bullet: CanonicalBullet): Promise<CanonicalBullet> =>
    invoke<CanonicalBullet>("create_bullet", { bullet }),
  updateBullet: (bullet: CanonicalBullet): Promise<CanonicalBullet> =>
    invoke<CanonicalBullet>("update_bullet", { bullet }),
  deleteBullet: (id: number): Promise<void> => invoke("delete_bullet", { id }),
  listClaimRules: (entityType: string | null, entityId: number | null): Promise<ClaimRule[]> =>
    invoke<ClaimRule[]>("list_claim_rules", { entityType, entityId }),
  createClaimRule: (rule: ClaimRule): Promise<ClaimRule> =>
    invoke<ClaimRule>("create_claim_rule", { rule }),
  updateClaimRule: (rule: ClaimRule): Promise<ClaimRule> =>
    invoke<ClaimRule>("update_claim_rule", { rule }),
  deleteClaimRule: (id: number): Promise<void> => invoke("delete_claim_rule", { id }),

  // Imports (Phase 3) — extraction only; candidates never touch the DB here
  parseResumeText: (text: string): Promise<ResumeImport> =>
    invoke<ResumeImport>("parse_resume_text", { text }),
  parseCertificateText: (text: string): Promise<CertificateCandidate> =>
    invoke<CertificateCandidate>("parse_certificate_text", { text }),
  githubRepoCandidate: (owner: string, repo: string): Promise<GithubRepoCandidate> =>
    invoke<GithubRepoCandidate>("github_repo_candidate", { owner, repo }),
  /** Saves a whole first-run import in one SQLite transaction — all records
   *  and links commit together, or nothing does. */
  importResumeBatch: (batch: ImportBatch): Promise<ImportBatchResult> =>
    invoke<ImportBatchResult>("import_resume_batch", { batch }),

  // Job Workspace (Phase 4)
  parseJd: (text: string): Promise<JobExtraction> => invoke<JobExtraction>("parse_jd", { text }),
  listJobs: (): Promise<Job[]> => invoke<Job[]>("list_jobs"),
  getJob: (id: number): Promise<Job> => invoke<Job>("get_job", { id }),
  updateJob: (job: Job): Promise<Job> => invoke<Job>("update_job", { job }),
  deleteJob: (id: number): Promise<void> => invoke("delete_job", { id }),
  setJobActiveStage: (jobId: number, stage: string): Promise<void> =>
    invoke<void>("set_job_active_stage", { jobId, stage }),
  createJobWithRequirements: (job: Job, requirements: JobRequirement[]): Promise<JobWithRequirements> =>
    invoke<JobWithRequirements>("create_job_with_requirements", { job, requirements }),
  listRequirements: (jobId: number): Promise<JobRequirement[]> =>
    invoke<JobRequirement[]>("list_requirements", { jobId }),
  addRequirement: (requirement: JobRequirement): Promise<JobRequirement> =>
    invoke<JobRequirement>("add_requirement", { requirement }),
  updateRequirement: (requirement: JobRequirement): Promise<JobRequirement> =>
    invoke<JobRequirement>("update_requirement", { requirement }),
  deleteRequirement: (id: number): Promise<void> => invoke("delete_requirement", { id }),

  // Matching (Phase 5)
  isMatchStale: (jobId: number): Promise<boolean> => invoke<boolean>("is_match_stale", { jobId }),
  listEvidenceSelections: (jobId: number): Promise<EvidenceSelection[]> =>
    invoke<EvidenceSelection[]>("list_evidence_selections", { jobId }),
  setEvidenceSelection: (
    jobId: number,
    requirementId: number,
    entityType: string,
    entityId: number,
    decision: EvidenceDecision,
  ): Promise<EvidenceSelection> =>
    invoke<EvidenceSelection>("set_evidence_selection", {
      jobId,
      requirementId,
      entityType,
      entityId,
      decision,
    }),
  deleteEvidenceSelection: (
    requirementId: number,
    entityType: string,
    entityId: number,
  ): Promise<void> =>
    invoke<void>("delete_evidence_selection", { requirementId, entityType, entityId }),
  runJobMatch: (jobId: number): Promise<MatchReport> =>
    invoke<MatchReport>("run_job_match", { jobId }),
  getMatch: (jobId: number): Promise<MatchReport | null> =>
    invoke<MatchReport | null>("get_match", { jobId }),

  // Composer (Phase 6)
  runComposer: (
    jobId: number,
    config?: Partial<ComposerConfig>,
  ): Promise<ResumePlan> => invoke<ResumePlan>("run_composer", { jobId, config }),
  getPlan: (
    jobId: number,
  ): Promise<{ config: ComposerConfig; plan: ResumePlan; updatedAt?: string | null } | null> =>
    invoke<{ config: ComposerConfig; plan: ResumePlan; updatedAt?: string | null } | null>(
      "get_plan",
      { jobId },
    ),
  savePlan: (jobId: number, plan: ResumePlan): Promise<{ ok: boolean; revision: number }> =>
    invoke("save_plan", { jobId, plan }),
  estimatePlanLines: (plan: ResumePlan): Promise<number> =>
    invoke<number>("estimate_plan_lines", { plan }),


  // Grounded AI tailoring (Phase 7)
  aiGetConfig: (): Promise<AiConfigView> => invoke<AiConfigView>("ai_get_config"),
  aiSaveConfig: (baseUrl: string, model: string, apiKey?: string): Promise<AiConfigView> =>
    invoke<AiConfigView>("ai_save_config", { baseUrl, model, apiKey }),
  aiTestConnection: (): Promise<string> => invoke("ai_test_connection"),
  aiListModels: (baseUrl: string): Promise<string[]> =>
    invoke<string[]>("ai_list_models", { baseUrl }),
  tailorSuggest: (jobId: number, bulletId: number): Promise<TailorSuggestion> =>
    invoke<TailorSuggestion>("tailor_suggest", { jobId, bulletId }),
  tailorList: (jobId: number): Promise<TailorSuggestion[]> =>
    invoke<TailorSuggestion[]>("tailor_list", { jobId }),
  tailorSetStatus: (
    id: number,
    status: "accepted" | "rejected",
    text?: string,
  ): Promise<TailorSuggestion> =>
    invoke<TailorSuggestion>("tailor_set_status", { id, status, text }),
  tailorDelete: (id: number): Promise<void> => invoke("tailor_delete", { id }),
  tailorPlanBatch: (jobId: number): Promise<TailorBatchReport> =>
    invoke<TailorBatchReport>("tailor_plan_batch", { jobId }),
  tailorCancel: (): Promise<void> => invoke("tailor_cancel"),

  // Interview Prep (Phase 12)
  generateInterviewPrep: (jobId: number): Promise<InterviewPrep> =>
    invoke<InterviewPrep>("generate_interview_prep", { jobId }),

  // Dashboard (Phase 13)
  getDashboard: (): Promise<DashboardOverview> => invoke<DashboardOverview>("get_dashboard"),

  // Backup & restore (Phase 14; portable hash-verified archives)
  listBackups: (): Promise<BackupInfo[]> => invoke<BackupInfo[]>("list_backups"),
  createBackup: (): Promise<BackupInfo> => invoke<BackupInfo>("create_backup"),
  restoreBackup: (fileName: string): Promise<RestoreOk> =>
    invoke<RestoreOk>("restore_backup", { fileName }),
  openBackupsDir: (): Promise<void> => invoke<void>("open_backups_dir"),

  // PDF (Phase 9; artifact-scoped — paths are resolved from app records by ID)
  /** Exports the job's PDF. Pass the flushed plan revision (null when this
   *  session never saved — displayed plan then IS the stored one); the
   *  backend refuses a revision that no longer matches. */
  exportPdf: (
    jobId: number,
    templateId: string,
    expectedRevision: number | null,
  ): Promise<{ artifact: PdfArtifact; logTail: string }> =>
    invoke<{ artifact: PdfArtifact; logTail: string }>("export_pdf", {
      jobId,
      templateId,
      expectedRevision,
    }),
  /** Cancels an in-flight export: kills the Tectonic child. False when no
   *  export for this job is running. */
  exportCancel: (jobId: number): Promise<boolean> =>
    invoke<boolean>("export_cancel", { jobId }),
  getPdfStatus: (jobId: number): Promise<PdfStatusView> =>
    invoke<PdfStatusView>("get_pdf_status", { jobId }),
  getPdfArtifact: (jobId: number): Promise<PdfArtifact | null> =>
    invoke<PdfArtifact | null>("get_pdf_artifact", { jobId }),
  openJobPdf: (jobId: number): Promise<void> => invoke<void>("open_job_pdf", { jobId }),
  openVersionPdf: (versionId: number): Promise<void> =>
    invoke<void>("open_version_pdf", { versionId }),
  readJobPdfBytes: (jobId: number): Promise<number[]> =>
    invoke<number[]>("read_job_pdf_bytes", { jobId }),
  readVersionPdfBytes: (versionId: number): Promise<number[]> =>
    invoke<number[]>("read_version_pdf_bytes", { versionId }),
  revealJobPdf: (jobId: number): Promise<void> => invoke<void>("reveal_job_pdf", { jobId }),
  revealVersionPdf: (versionId: number): Promise<void> =>
    invoke<void>("reveal_version_pdf", { versionId }),
  saveJobPdfToDownloads: (jobId: number, customName?: string): Promise<string> =>
    invoke<string>("save_job_pdf_to_downloads", { jobId, customName }),
  saveVersionPdfToDownloads: (versionId: number, customName?: string): Promise<string> =>
    invoke<string>("save_version_pdf_to_downloads", { versionId, customName }),

  // Applications (Phase 11)
  listApplications: (): Promise<Application[]> => invoke<Application[]>("list_applications"),
  createApplication: (application: Application): Promise<Application> =>
    invoke<Application>("create_application", { application }),
  updateApplication: (application: Application): Promise<Application> =>
    invoke<Application>("update_application", { application }),
  setApplicationStatus: (id: number, status: string): Promise<Application> =>
    invoke<Application>("set_application_status", { id, status }),
  deleteApplication: (id: number): Promise<void> => invoke("delete_application", { id }),

  // Versions (Phase 10)
  /** Records the current artifact's hash as human-reviewed; saving a
   *  version requires this to match the artifact being frozen. */
  markArtifactReviewed: (jobId: number): Promise<void> =>
    invoke<void>("mark_artifact_reviewed", { jobId }),
  saveResumeVersion: (jobId: number): Promise<ResumeVersion> =>
    invoke<ResumeVersion>("save_resume_version", { jobId }),
  listResumeVersions: (jobId: number): Promise<ResumeVersion[]> =>
    invoke<ResumeVersion[]>("list_resume_versions", { jobId }),
  getResumeVersion: (id: number): Promise<ResumeVersion> =>
    invoke<ResumeVersion>("get_resume_version", { id }),
  claimChanges: (
    jobId: number,
    bulletId: number,
    newText: string,
  ): Promise<ValidationResult> =>
    invoke<ValidationResult>("claim_changes", { jobId, bulletId, newText }),
  tailorSaveManualEdit: (
    jobId: number,
    bulletId: number,
    text: string,
  ): Promise<TailorSuggestion> =>
    invoke<TailorSuggestion>("tailor_save_manual_edit", { jobId, bulletId, text }),

  // Recently deleted (trash)
  trashList: (): Promise<TrashItem[]> => invoke<TrashItem[]>("trash_list"),
  trashRestore: (entityType: string, entityId: number): Promise<{ ok: boolean }> =>
    invoke<{ ok: boolean }>("trash_restore", { entityType, entityId }),
  trashPurge: (entityType: string, entityId: number): Promise<{ ok: boolean }> =>
    invoke<{ ok: boolean }>("trash_purge", { entityType, entityId }),

  // Provenance + first-run (onboarding)
  markVerified: (entityType: string, entityId: number): Promise<void> =>
    invoke<void>("mark_verified", { entityType, entityId }),
  unmarkVerified: (entityType: string, entityId: number): Promise<void> =>
    invoke<void>("unmark_verified", { entityType, entityId }),
  getOnboardingState: (): Promise<string | null> => invoke<string | null>("get_onboarding_state"),
  setOnboardingState: (value: string): Promise<void> => invoke<void>("set_onboarding_state", { value }),
  clearOnboardingState: (): Promise<void> => invoke<void>("clear_onboarding_state"),
  getOnboardingStatus: (): Promise<OnboardingStatus> =>
    invoke<OnboardingStatus>("get_onboarding_status"),
  getHomeOverview: (): Promise<JobHomeRow[]> => invoke<JobHomeRow[]>("get_home_overview"),
};
