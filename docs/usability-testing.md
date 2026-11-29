# Usability testing protocol

Before calling the overhaul successful, run these sessions with real people and record what
happens. This file defines what to measure — the numbers below are blank on purpose. Do not
estimate them from the code; they only mean something when observed.

## Sessions

| Session | Participant | Task |
|---|---|---|
| S1 | Brand-new user, has a resume file | Install, reach a reviewable first PDF |
| S2 | Brand-new user, resume is a scanned image | Same — exercises the failure paths |
| S3 | Returning user with a populated Vault | Tailor a resume for a second, different role |
| S4 | Any user | Restore yesterday's backup, then open the restored PDFs |

Five participants per scenario is enough to surface the dominant problems (Nielsen); record
screen + audio, ask them to think aloud, and never help before they have failed visibly for a
minute.

## Measurements

### Time to first PDF (S1, S2)
- Start: app opened. Stop: the compiled PDF is on screen in onboarding.
- Record: minutes, and where the time went (import, review, path choice, compile).

### Hesitation and abandonment (all sessions)
- Every screen where the participant stops, scrolls back, or asks "what does this mean?".
- Whether S2 finds the manual-entry path without help.
- Whether anyone leaves onboarding and successfully resumes (the persisted step should make
  this boring — note if it is not).

### Corrections (S1)
- Which extracted facts they edit before saving (field-level: dates? titles? skills?).
- Which groups they dismiss entirely.
- Whether the source passage ("From your resume: …") is used — do they trust it, check it,
  or ignore it?

### Suggestion and evidence decisions (S3)
- Suggestions accepted / edited / dismissed counts per session.
- In the Evidence stage: how many requirements get an explicit Use/Dismiss decision before
  the participant moves on; whether "Find another example" is discovered; whether "missing"
  requirements are understood as honest gaps rather than a bug.

### Language comprehension (all sessions)
Ask, in the participant's own words, at the end:
- What does "Current PDF" mean? (Correct: the displayed file was built from the latest
  saved draft.)
- What does "Reviewed" mean? (Correct: you looked at that exact file and Kairo recorded its
  fingerprint; a new export resets it.)
- What does "Sent version v2" mean in Applications? (Correct: this tracked application is
  linked to that exact PDF.)

### PDF problems noticed (S1, S3)
- Anything they flag in the rendered output: overflow, clipping, spacing, template quirks.
- Whether the page-fit warning and the review-checklist page-count line match what they see.

## Results log

| Date | Session | Participant | Time to first PDF | Exits/hesitations | Corrections | Decisions (use/dismiss/edit) | Comprehension failures | PDF issues |
|---|---|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |

Fill this table per participant, then summarize the top three fixes before the next round.

## Pilot run — 2026-11-29 (facilitator self-run, NOT real participants)

One pass of each scenario was executed by the facilitator driving the real UI in the browser
demo harness (`mock.html`), with a stopwatch on each step. **This is a smoke pass over the
protocol, not a substitute for the observed sessions above**: there was no real participant,
no think-aloud audio, and the demo harness mocks the Tauri backend (fixture database, fixture
AI responses, sample PDF instead of a real Tectonic compile, backup list not persisted).
Timings below are machine-driven step times (includes scripted waits), so they bound the UI
cost of each stage, not human completion time.

| Date | Session | Time to first PDF | Where the time went | What was found |
|---|---|---|---|---|
| 2026-11-29 | S1 (paste path) | ~35 s across 6 steps (4–5.6 s each, incl. waits) | import → extract → review/correct → save → role → draft → PDF | See findings F1, F2 |
| 2026-11-29 | S2 (scan path) | n/a in demo — file upload unsupported by the harness | — | Scan panel verified by automated component tests (`ImportDialog.test.tsx`); manual paths ("Start manually", "Skip — I'll add records manually") confirmed reachable without help |
| 2026-11-29 | S3 | n/a (no PDF compile in scope) | workspace → Resume stage → editor → AI writing panel | See finding F3 |
| 2026-11-29 | S4 | n/a | Settings → Backup & restore | See finding F4 |

### Pilot findings

- **F1 — Import swaps Organization/Role on pipe-formatted headings.** Pasting
  "Acme Corp — Software Developer | Jun 2024 – Present" produced Organization =
  the whole line and Role = "Acme Corp"; education did the same (Institution = the
  whole line). Every field needed a manual fix before saving. The parser should
  split the org — role pair on the em dash the way it already splits on `|`.
- **F2 — The contact card duplicates the headline.** The headline extracted as
  "Software Developer — jane@example.com" while Email also carried the address;
  a user must notice and clean the duplication themselves.
- **F3 — "Tailor all" is a silent no-op when nothing is pending.** The Grounded
  tailoring panel shows only "All planned bullets have accepted wording" — correct
  behavior, but the affordance to *see which bullets are pending and force a
  re-run* is absent, which is exactly where a returning user (S3) would stall.
- **F4 — The demo's backup list never populates.** Create backup succeeds (toast)
  but the list stays empty in the mock harness, so the restore path is
  unexercisable there; in the desktop app it must be re-verified for real.
- Also noticed: the jobs list renders "1mo ago" from a local formatter in
  `src/features/jobs/JobsPage.tsx`, bypassing the shared locale-aware date
  helpers — fine to fix opportunistically with the i18n migration.

### Top three fixes before the next round

1. F1: split "Organization — Role" headings at import (highest correction cost in S1).
2. F3: make the tailoring panel show pending-vs-accepted bullet counts and offer a re-run.
3. F4: exercise a real backup → restore → open-PDF cycle in the desktop app (mock cannot).
