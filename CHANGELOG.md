# Changelog

All notable changes to Kairo are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Localization framework: i18next + react-i18next with an English catalog,
  a Language setting (Settings → Language; English ships, more languages
  arrive as translations land), and locale-aware date formatting via
  Intl in `dateFmt.ts`. High-traffic surfaces (app shell, dashboard,
  vault, import dialog, onboarding, settings) read from the catalog;
  `docs/i18n.md` documents the migration path for the rest.
- PDF export can be cancelled while it compiles: a Cancel compile button
  appears next to the compiler output, stops Tectonic, and leaves the
  previous PDF and artifact untouched (the staging output is dropped).
- Vault multi-delete now runs as one backend transaction instead of a loop
  of single deletes: every selected record moves to Recently deleted
  together, a failure deletes nothing, and the toolbar shows a Deleting…
  state while it runs (fixes #12).
- Scanned-PDF import no longer dead-ends: when a PDF has no text layer the
  import dialog explains the problem and offers OCR on the spot (English,
  runs entirely on your machine — no cloud), pasting the text instead, or
  adding records manually. Onboarding points to the same paths.
- In-app updates: Settings → Software update checks the GitHub release feed,
  downloads and installs a newer version, and restarts the app. Update
  artifacts are signed with a minisign key whose public half is pinned in the
  app config, so the updater refuses anything unsigned or tampered with.
- Release workflow signs update artifacts (via the `TAURI_SIGNING_PRIVATE_KEY`
  secret), publishes the updater manifest (`latest.json`), and attaches
  `SHA256SUMS.txt` so downloads can be verified manually.
- `docs/RELEASING.md` documents key handling, release steps, and the
  verification story. Authenticode signing of the installer itself remains
  open — it needs a purchased certificate.

## [5.0.1] — 2026-10-11

### Fixed
- Re-importing a resume that contains records already in the Vault now
  refreshes those records in place (matched by normalized project title or
  organization + role) instead of stacking duplicate rows. Existing skill
  links merge by highest confidence and the original resume passage updates
  rather than accumulating.
- A startup maintenance pass collapses records duplicated by earlier
  imports: the oldest copy is kept, its skill links, proof, canonical
  bullets, Evidence decisions, and saved resume-plan references move onto
  it, and the extras are removed in one transaction.
- The Evidence tab renders at most one supporting record per vault record
  per requirement — an record backing several skills of the same
  requirement shows its contributions joined instead of repeated cards.

## [5.0.0] — 2026-10-05

Kairo 5 reshapes the desktop workflow around a reviewed career history, a
distinct skill library, role workspaces, and an easier to read PDF editor.
AI writing remains optional and requires the user to accept each suggestion.

### Added
- A dedicated Skills screen for canonical skills and aliases, separate from
  choosing which skills appear on a particular resume.
- A prominent AI writing studio inside the job's Resume Studio. Suggestions
  appear beside the resume preview and are applied only after acceptance.
- Source passages from resume import are stored with their records as review
  context. Matching explains clear, partial, and missing support for job
  requirements.
- Job posting deduplication: reopening the same posting returns its existing
  workspace instead of adding another copy.

### Changed
- Rebuilt navigation, dashboard, workspaces, onboarding, My Story, Skills,
  Applications, and Settings around clearer next actions and Kairo branding.
- Resume Studio gives the PDF more space and moves files and versions into an
  optional panel. Skills relevant to the role appear first in its picker.
- Import, matching, composition, and PDF export continue to work without an
  AI provider. The README now explains those paths and the limits of automated
  claim checks.

### Fixed
- AI wording that fails claim validation cannot be accepted or silently
  overlaid onto an exported resume. Accepting a new rewrite replaces the
  previous accepted rewrite for that bullet.
- PDF and version operations check draft revisions and artifact integrity so
  stale output is not presented as current.
- The job workspace no longer loops on an uncached empty selection snapshot.

## [4.2.0] — 2026-09-27

The "make it great" release: first-run friction removed, PDF engine bundled,
every destructive action recoverable, and CI now proves the Rust code on
macOS and Ubuntu.

### Added
- **Tectonic ships inside the installer** (Tauri sidecar) — no more
  "Tectonic not installed" on first export; the app also streams live
  compiler output during the (first) compile instead of a frozen spinner
- **Ctrl+K command palette** — search vault records, skills, jobs and
  actions from anywhere; record results deep-link into the Vault inspector
- **30-day soft delete** — deleting a record or job workspace moves it to
  "Recently deleted" with restore / delete-forever; children (evidence,
  bullets, links, requirements) survive and come back with a restore
- **PDF / DOCX / TXT file import** — resume import accepts files (PDF text
  via pdf.js, DOCX via the document XML); scanned PDFs without a text
  layer say so clearly
- **Resume quick-start** — the dashboard's first step is now "Import your
  resume", opening the Vault with the import dialog raised
- **Tailor onboarding card** — an unconfigured AI provider shows a setup
  card with a Settings link instead of raw error strings
- Rust CI matrix now covers macOS and Ubuntu (fmt/clippy/tests); per-OS
  keyring backends (windows/apple/linux-native); CONTRIBUTING documents
  macOS and Linux setup
- Frontend component tests for the command palette, trash dialog and
  tailor onboarding card

### Changed
- Tailor rewrites target up to 35 words (was 25), with the token ceiling
  raised to match; the bullet editor shows a live word counter
- Plain-language UI naming: Evidence → Proof, canonical bullets →
  resume points, claim rules → Guardrails (identifiers and storage
  unchanged)
- Destructive actions that lacked confirmation (requirement remove, alias
  remove, tailor reset) now confirm first

### Fixed
- PDF export could be TOCTOU-exploited via symlink swap between the
  path check and the read; it now reads the canonicalized path
- Saving a PDF to Downloads trusted the caller-supplied file name; names
  are reduced to a bare file name so `..` cannot escape the folder
- Log rotation silently overwrote the previous log and only ran at
  startup — two generations are kept and size is checked per write
- GitHub import now handles rate limits: honors 429/403 quota headers
  with one capped backoff retry, caps response bodies at 2 MB

## [4.1.3] — 2026-09-26

JD extraction fixed for markdown job postings — the engine now reads
real-world posts (e.g. Chess.com's) fully instead of a handful of lines.

### Fixed
- Markdown-bold headings ("**What you'll do as an Intern**") defeated
  section detection: the "**" markers broke every heading match, and the
  bold title line itself parsed as a bullet. Full-line bold wrappers are
  stripped before parsing
- "What you'll do as a <track>" heading variants now match
  responsibilities (prefix-matched instead of exact)
- A bullet containing the word "responsibility" or "preferred" (e.g.
  "Sense of ownership and responsibility", "Golang/Java/PHP preferred")
  hijacked the section state mid-list or was swallowed as a heading —
  those heading checks are prefix-based now, and bullets ending in a
  colon are sub-headings, never requirements

## [4.1.2] — 2026-09-26 — 2026-09-26

Engine-quality release: the deterministic JD reader and the plan composer no
longer starve on the two most common real-world inputs — prose job
descriptions and paragraph-style imported records.

### Changed
- **JD extraction rescue pass**: job descriptions written as prose (no
  "Requirements" headings, no bullet lists) previously extracted almost
  nothing. When the section pass yields fewer than 4 requirements, a
  technology-dictionary scan of the full text now adds the stacks it finds
  (60+ terms: languages, frameworks, databases, cloud, AI/ML, tooling),
  classified required vs preferred by nearby "nice to have / plus / bonus /
  familiarity" markers. Well-structured JDs are extracted exactly as before
- **Paragraph imports produce approvable bullets**: record descriptions
  imported as long paragraphs used to become single over-length *unapproved*
  bullets each — the plan then had nothing approved, and tailoring refused
  with "approve some in the record inspector first". Long paragraphs are now
  split into sentence-packed bullets (verbatim record content, so they are
  approved); only a single sentence that alone exceeds the length limit
  stays unapproved for review

## [4.1.1] — 2026-09-26

A UI-correctness release: every dialog now opens in the viewport no matter
where you scrolled, and the browser demo's Career Vault and job workspaces
carry real fixture data instead of empty lists.

### Fixed
- All dialogs (record inspector, job forms, confirmations) could open
  off-screen above the current scroll position: the route-transition
  animation kept a CSS transform on the page container, which became the
  positioning context for fixed-position modals. The keyframes now end at
  `transform: none`, so modals always center in the viewport — and nested
  dialogs inside the record inspector are no longer clipped
- Switching tabs in the Job Workspace or Career Vault resets the scroll to
  the top instead of landing mid-page

### Changed
- Browser demo: the Career Vault serves the full fixture set (3 projects,
  2 experiences, 2 certifications, 4 achievements, 18 evidence items, 9
  canonical bullets, 3 claim rules) with working create/edit/delete; job
  workspaces carry requirement sets matching their badges; the previously
  missing evidence/bullet/claim-rule and requirement commands are mocked

## [4.1.0] — 2026-09-26

The tailor & plan engine revamp — one bounded LLM call rewrites the whole
plan, with visible progress and a Stop control — followed by an
open-source readiness pass: frontend tooling, community files, and a
reliability sweep of the remaining silent-failure paths.

### Added
- One-pass batch tailoring: `tailor_plan_batch` rewrites every planned bullet
  in a single LLM call with per-bullet grounding, a bounded prompt size, and
  a `finish_reason` check — the Tailor tab shows an elapsed timer and a
  Stop button that cancels the run (`tailor_cancel`)
- Plan warnings now name the records dropped by section caps, highest
  relevance first, so capping is no longer silent
- Frontend quality gates: ESLint (typescript-eslint + react-hooks), Prettier,
  a vitest starter suite for the dev-harness parsers, and `npm run lint` /
  `npm test` scripts; CI now runs `cargo fmt --check`, `cargo clippy -D
  warnings`, frontend lint, and frontend tests alongside the existing suites
- Community files: Code of Conduct, pull-request template, issue-template
  chooser, and Dependabot config (cargo + npm + GitHub Actions)
- `.gitattributes` line-ending policy and `.nvmrc`; `engines`, `bugs` and
  `homepage` fields in package.json
- Browser mock harness implements the import parsers, so the Parse buttons in
  the `mock.html` demo produce real candidates (pure heuristics in
  `src/dev/mockParsers.ts`, unit-tested)

### Changed
- The release workflow publishes per-version release notes extracted from
  this changelog instead of attaching the whole file to every release
- The Settings page version fallback derives from package.json (single
  source, `src/lib/version.ts`) instead of a hardcoded string
- README refreshed for accuracy: 11 migrations (including
  `0011_artifact_template`), three ATS-safe LaTeX templates, 116 unit tests,
  updated architecture notes and roadmap

### Fixed
- Reasoning models that return null content no longer break tailoring, and
  batch prompts are trimmed (240-char evidence notes, 480-char bullets) to
  stay within free-tier request limits
- The version-snapshot integration test seeds its own fixture database
  through the real migration path — it now runs real assertions in CI
  instead of silently skipping on machines without a live database
- Removed the last production `unwrap()`/`expect()` panics in the composer
  bullet-selection and profile write-back paths, and the unused `job_id`
  parameter in composer input assembly
- Backup pruning, log rotation, and Downloads-folder creation failures are
  logged (or surfaced as command errors) instead of being silently discarded
- README dashboard screenshot re-captured from the running app — the
  previous image was a stale build-error overlay that leaked local paths
- Demo fixtures scrubbed to a fully fictional persona; the sample resume PDF
  is regenerated from the fixture plan and fits one page

### Removed
- Dead code left behind by the batch-tailoring refactor: the single-bullet
  `check`/`truncate_chars` helpers, `RequirementKind::as_str` /
  `from_str_value`, and the unread `best_confidence` match field

## [4.0.0] — 2026-09-22

The v4 overhaul: a hard crash fix in the import pipeline, the official v4
brand identity, a premium "Midnight Sunrise" theme, and a reliability sweep.

### Fixed — vault paste crash (v4 regression class)
- Pasting a document containing unspaced em/en dashes (`2024–2025`,
  `June–July 2025`) into the Vault import or the Jobs JD dialog crashed the
  entire app: byte-offset slicing after `to_lowercase()`/`find()` landed
  inside multi-byte UTF-8 characters and the panic unwound through the
  Windows event loop. All slicing is now char-boundary-safe
  (`text.rs` helpers: `find_ci`, `rfind_ci`, `strip_ci_prefix`)
- Import and GitHub commands are `async` — parsing and blocking network I/O
  (AI provider calls, Tectonic PDF compiles) no longer run on the main
  thread, so a panic can never cross the FFI boundary and the UI never
  freezes during a 240 s AI timeout
- Rust panic hook records every panic into `kairo.log`; a React
  ErrorBoundary plus global `error`/`unhandledrejection` handlers keep the
  window usable instead of collapsing to a blank screen
- Oversized pastes are rejected with a clear message (1 M character cap,
  frontend and backend) instead of being shipped over IPC unbounded
- Regression tests for unspaced dashes, case-expanding characters (`İ`),
  multi-byte certificate text and ~750-line documents (112 backend tests)

### Added — narrative document import
- The vault importer now understands narrative story dumps (numbered
  "N. Project" headings with `Period:`/`Stack:`/`What it demonstrates`
  metadata) in addition to resumes — one such paste extracts every project
  as a reviewable candidate with its demonstrated skills

### Added — v4 brand identity
- `brand/` source-of-truth folder with the 16 official logo assets and a
  usage manifest; `scripts/process_brand.py` generates optimized
  derivatives (rounded transparent-corner marks, lockups, wave banner,
  favicon PNG/ICO)
- New app icon (glowing petal-K on midnight tile) across window, taskbar,
  installer and store assets
- In-app brand mark now uses the official artwork, theme-aware (glowing
  midnight tile on dark, white tile on light)
- Branded boot splash with the night-sky lockup; Dashboard brand footer
  with the "Progress Builds Possibilities." wave banner; Settings → About
  shows the horizontal lockup

### Changed — Midnight Sunrise theme
- Design tokens match the official palette exactly (Midnight `#0B1020`,
  Kairo Blue `#2563EB`, Violet `#8B5CF6`, Dawn `#F6C177`, Sky `#93C5FD`,
  Light `#F8FAFC`, Slate `#475569`, Yellow `#FDE68A`)
- Self-hosted Inter variable font (offline-safe); refined type rendering
- Dark is now the default theme on first launch; the light theme stays one
  click away, and Settings → Appearance offers an explicit Light/Dark
  control (choice persists)
- Every raw Tailwind palette class in feature screens migrated to semantic
  tokens; status pills, badges, buttons, toasts and skeletons share one
  token system; midnight-tinted elevation shadows and a brand glow shadow
- Sidebar: aurora glow, gradient active pill with brand glow, refined
  wordmark; TopBar: frosted-glass blur with token status pill

### Security & reliability sweep
- Blocking network/subprocess commands audited and moved off the main
  thread (`ai_test_connection`, `ai_list_models`, `tailor_suggest`,
  `export_pdf`, `github_repo_candidate`)

## [3.0.0] — 2026-09-21

The first public release. Everything from the internal 0.x/1.x phases
(0–14: Vault, evidence trust model, matching, planning, tailoring, PDF
export, versions, applications, interview prep, backups, dashboard) plus the
v3 overhaul:

### Resume output
- All three LaTeX templates (Jake, Expressive, PlushCV) compile reliably
  under Tectonic/XeTeX; the old pdfTeX-only preambles that crashed the engine
  are gone
- Bullets are generated from newline-separated record descriptions when no
  canonical bullets exist — no more run-on paragraphs or empty sections
- Human dates (`Aug 2022 – May 2026`), grouped skills by category, contact
  location rendering, page-break protection, Unicode/Greek sanitization
- Contact links keep working for addresses containing `_ % # &` (raw
  percent-encoded `\href` targets, escaped display text)
- Accepted AI tailor suggestions are overlaid into the exported PDF — the
  preview and the PDF agree
- Letter and A4 paper sizes; multi-page resumes (target 1–3 pages)

### Resume Studio
- Rebuilt as a three-zone workspace: content curation, live PDF preview
  (continuous multi-page, fit-width, zoom), template & export rail
- Template choice and paper size persist across restarts
- Templates record which one compiled the current artifact; the UI flags
  stale previews and offers a one-click recompile
- Sync from Vault: re-composes while preserving manual exclusions, ordering
  and custom skills; searchable vault-skill picker; contact-details editor
  (GitHub, LinkedIn, …) that updates the Vault and the plan together

### AI providers
- Works with local models out of the box: Ollama and LM Studio presets, no
  API key required, model list fetched from the provider, 240 s timeout for
  cold starts, lenient JSON parsing (thinking-model output tolerated,
  automatic retry without `response_format`)

### Desktop UI
- Unified design system: one Tabs/Badge/IconButton/Skeleton kit, semantic
  tokens, lucide icons, dark mode with a persisted toggle
- Dialogs re-sync on open (no stale or blank edit forms), stacked-dialog Esc
  handling, skeleton loading and honest error states across pages
- Job-switch race guards in the workspace and Studio

### Security & reliability
- PDF file reads scoped to the app data directory; asset protocol scope and
  CSP narrowed; OS-open uses no shell (no command injection)
- Corrupt resume-version snapshots no longer crash the Versions tab
- Restore always takes an automatic pre-restore safety snapshot
- Manual wording edits are transactional; requirement/applications status
  inputs are validated

### Open source
- MIT license, CONTRIBUTING/SECURITY policies, issue templates, CI
  (Rust tests + frontend build) and a tag-driven release pipeline

## [1.0.0] — internal

Feature-complete through phase 14; never publicly released.
