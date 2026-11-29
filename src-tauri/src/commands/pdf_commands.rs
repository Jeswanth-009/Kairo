//! PDF command boundary (Phase 9).

use crate::db::{fingerprint, pdf, versions, DbState};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tauri::{Emitter, State};

const DB_LOCK: &str = "database lock poisoned";
/// Live compile progress channel: the backend streams Tectonic output lines
/// here; the Studio/Resume UI renders them instead of a frozen spinner.
const PDF_PROGRESS_EVENT: &str = "pdf://progress";

/// Per-job export coordination: one compile lock and one cancel state per
/// job id. Overlapping exports of the same job would race the staging dirs
/// and the final renames, so they serialize on the lock; `export_cancel`
/// flips the cancel flag (and kills the Tectonic child) while `export_pdf`
/// installs a fresh state before compiling and removes it afterwards.
#[derive(Default)]
pub struct ExportState {
    locks: Mutex<HashMap<i64, Arc<tokio::sync::Mutex<()>>>>,
    cancels: Mutex<HashMap<i64, Arc<pdf::ExportCancel>>>,
}

impl ExportState {
    fn lock_for(&self, job_id: i64) -> Arc<tokio::sync::Mutex<()>> {
        let mut map = self.locks.lock().expect("export locks poisoned");
        map.entry(job_id).or_default().clone()
    }

    fn begin_cancel(&self, job_id: i64) -> Arc<pdf::ExportCancel> {
        let cancel = Arc::new(pdf::ExportCancel::default());
        self.cancels
            .lock()
            .expect("export cancels poisoned")
            .insert(job_id, cancel.clone());
        cancel
    }

    fn end_cancel(&self, job_id: i64) {
        self.cancels
            .lock()
            .expect("export cancels poisoned")
            .remove(&job_id);
    }

    fn cancel_for(&self, job_id: i64) -> Option<Arc<pdf::ExportCancel>> {
        self.cancels
            .lock()
            .expect("export cancels poisoned")
            .get(&job_id)
            .cloned()
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PdfProgress {
    pub job_id: i64,
    pub line: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub artifact: pdf::PdfArtifact,
    pub log_tail: String,
}

/// The Tectonic compile can take minutes on first run — async so it never
/// blocks the main thread (the DB lock is dropped around the subprocess).
#[tauri::command]
pub async fn export_pdf(
    state: State<'_, DbState>,
    app: tauri::AppHandle,
    job_id: i64,
    mut template_id: String,
    // The plan revision the UI believes is saved. When it no longer matches
    // the stored row, edits landed between flush and compile — the export is
    // refused instead of silently producing an older document.
    expected_revision: Option<i64>,
    app_data_dir: State<'_, AppDataDir>,
    exports: State<'_, ExportState>,
) -> Result<ExportResult, String> {
    let started = std::time::Instant::now();
    // Serialize same-job exports for the whole compile+persist window.
    let job_lock = exports.lock_for(job_id);
    let _job_lock = job_lock.lock().await;

    // 1. Lock: load the plan, overlay accepted tailor suggestions, locate the
    //    compiler. The overlay keeps the PDF in sync with what the Studio
    //    preview shows for accepted AI tailoring.
    let (plan, tectonic, stored_revision) = {
        let conn = state.0.lock().map_err(|_| DB_LOCK)?;
        let stored = crate::db::composer::get_plan(&conn, job_id)?;
        let stored = stored.ok_or_else(|| {
            "No plan for this workspace — compose one in the Plan tab first".to_string()
        })?;
        if let Some(expected) = expected_revision {
            if stored.plan_revision != expected {
                return Err(
                    "Your edits saved after this export request — review the updated PDF instead"
                        .to_string(),
                );
            }
        }
        let mut plan: crate::composer::ResumePlan = stored.plan;
        let _ = crate::db::tailor::apply_accepted_suggestions(&conn, job_id, &mut plan)?;
        let tectonic = pdf::find_tectonic(&conn)?;
        (plan, tectonic, stored.plan_revision)
    }; // DB lock dropped — the compile can take minutes on first run.

    // Template fallback: an empty template id defers to the persisted choice.
    if template_id.trim().is_empty() {
        template_id = plan.config.template_id.clone();
    }
    if template_id.trim().is_empty() {
        template_id = "jake".to_string();
    }

    // Fingerprint of the exact render inputs. `create_version` recomputes
    // this the same way and refuses to save a version when it no longer
    // matches — the plan must not drift from the exported PDF unnoticed.
    let fingerprint = fingerprint::render_fingerprint(&plan, &template_id, &plan.config.paper);

    // 2. Compile into a private staging dir (no DB lock held, streaming each
    //    compiler line to the webview). Nothing live is touched yet.
    let on_line = |line: &str| {
        let _ = app.emit(
            PDF_PROGRESS_EVENT,
            PdfProgress {
                job_id,
                line: line.to_string(),
            },
        );
    };
    // Install a fresh cancel state for this compile; export_cancel finds it
    // by job_id and kills the child. Removed as soon as the compile returns,
    // so a stale registry entry never outlives its process.
    let cancel = exports.begin_cancel(job_id);
    let compile_result = pdf::compile_staged(
        &plan,
        job_id,
        &template_id,
        &tectonic,
        &app_data_dir.0,
        &on_line,
        Some(&cancel),
    );
    exports.end_cancel(job_id);
    let staged = match compile_result {
        Ok(staged) => staged,
        Err(e) => {
            if e == pdf::PDF_CANCELLED {
                crate::logging::log_event(
                    "info",
                    "pdf_export_cancelled",
                    &[("job_id", job_id.to_string())],
                );
                return Err(e);
            }
            crate::logging::log_event(
                "error",
                "pdf_export_failed",
                &[
                    ("job_id", job_id.to_string()),
                    ("duration_ms", started.elapsed().as_millis().to_string()),
                    ("error", e.clone()),
                ],
            );
            return Err(e);
        }
    };

    // Cancelled between compile and promote — drop the staged output instead
    // of promoting it (the staging dir was already removed on the error path,
    // so this only guards the flag landing in the window after compile).
    if cancel.is_cancelled() {
        crate::logging::log_event(
            "info",
            "pdf_export_cancelled",
            &[("job_id", job_id.to_string())],
        );
        return Err(pdf::PDF_CANCELLED.to_string());
    }

    // 3. Re-check before promoting: an edit that saved during the compile
    //    means this PDF describes stale content. The staged output is dropped
    //    (staging dir removed) and the previous good PDF — file and artifact
    //    row — stays exactly as it was.
    {
        let conn = state.0.lock().map_err(|_| DB_LOCK)?;
        let stored = crate::db::composer::get_plan(&conn, job_id)?;
        if stored.map(|p| p.plan_revision) != Some(stored_revision) {
            crate::logging::log_event(
                "warn",
                "pdf_export_superseded",
                &[
                    ("job_id", job_id.to_string()),
                    ("duration_ms", started.elapsed().as_millis().to_string()),
                ],
            );
            return Err(
                "Your edits saved while the PDF was compiling — the previous PDF is still \
                 current. Review the updated draft and export again."
                    .to_string(),
            );
        }

        // 4. Promote + record inside one lock scope; the conditional UPDATE
        //    (compare-and-set on plan_revision) backs the check above even
        //    against commands from other threads.
        let page_count = staged.page_count;
        let pdf_hash = staged.pdf_hash.clone();
        let log_tail = staged.log_tail.clone();
        let pdf_rel = staged.pdf_rel_path.clone();
        let tex_rel = staged.tex_rel_path.clone();
        let mut promoted = pdf::promote_staged_guarded(staged)?;
        let artifact = pdf::PdfArtifact {
            job_id,
            tex_path: tex_rel,
            pdf_path: pdf_rel,
            page_count,
            compiled_at: None,
            template_id: template_id.clone(),
            paper: plan.config.paper.clone(),
            fingerprint: Some(fingerprint),
            pdf_hash: Some(pdf_hash),
            artifact_plan_revision: Some(stored_revision),
        };
        if let Err(e) = pdf::save_artifact(&conn, &artifact, Some(stored_revision)) {
            if let Err(rollback_error) = promoted.rollback() {
                return Err(format!(
                    "{e}; previous PDF recovery also failed: {rollback_error}"
                ));
            }
            return Err(e);
        }
        promoted.commit();
        // Re-read so the caller gets the persisted truth (compiled_at et al),
        // not the pre-persist guess.
        let artifact = pdf::get_artifact(&conn, job_id)?
            .ok_or_else(|| "artifact row vanished right after export".to_string())?;
        crate::logging::log_event(
            "info",
            "pdf_exported",
            &[
                ("job_id", job_id.to_string()),
                ("pages", artifact.page_count.unwrap_or(0).to_string()),
                ("duration_ms", started.elapsed().as_millis().to_string()),
            ],
        );
        Ok(ExportResult { artifact, log_tail })
    }
}

/// Saved-vs-artifact truth for the workspace's PDF. The UI's "current" label
/// must come from here, not from timestamps or local flags.
/// Cancels an in-flight export for `job_id`: sets the cooperative flag and
/// kills the running Tectonic child. Returns whether an export was actually
/// running; a no-op otherwise.
#[tauri::command]
pub fn export_cancel(exports: State<'_, ExportState>, job_id: i64) -> Result<bool, String> {
    Ok(exports.cancel_for(job_id).map(|c| c.cancel()).is_some())
}

#[tauri::command]
pub fn get_pdf_status(
    state: State<'_, DbState>,
    job_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<pdf::PdfStatus, String> {
    let conn = state.0.lock().map_err(|_| DB_LOCK)?;
    pdf::pdf_status(&conn, job_id, &app_data_dir.0)
}

#[tauri::command]
pub fn get_pdf_artifact(
    state: State<'_, DbState>,
    job_id: i64,
) -> Result<Option<pdf::PdfArtifact>, String> {
    let conn = state.0.lock().map_err(|_| DB_LOCK)?;
    pdf::get_artifact(&conn, job_id)
}

/// Managed state carrying the app data dir into commands (Tauri provides it).
pub struct AppDataDir(pub std::path::PathBuf);

#[cfg(test)]
mod tests {
    use super::*;

    /// Two exports for one job must serialize: the second lock attempt fails
    /// while the first is held, and a different job locks independently.
    #[test]
    fn export_locks_serialize_same_job_only() {
        let exports = ExportState::default();

        let job1_a = exports.lock_for(1);
        let guard = job1_a.try_lock().expect("first acquire succeeds");
        assert!(
            exports.lock_for(1).try_lock().is_err(),
            "the same job's second export must wait"
        );
        assert!(
            exports.lock_for(2).try_lock().is_ok(),
            "a different job must not be blocked"
        );
        drop(guard);
        assert!(
            exports.lock_for(1).try_lock().is_ok(),
            "the lock frees after the export completes"
        );
    }

    /// The cancel registry hands the same state back to `export_cancel` that
    /// `export_pdf` installed, until `end_cancel` retires it.
    #[test]
    fn export_cancel_registry_roundtrip() {
        let exports = ExportState::default();
        assert!(exports.cancel_for(7).is_none(), "nothing running yet");

        let cancel = exports.begin_cancel(7);
        exports.begin_cancel(7); // a re-install replaces, not duplicates
        assert!(exports.cancel_for(7).is_some());
        assert!(!cancel.is_cancelled());

        exports.end_cancel(7);
        assert!(exports.cancel_for(7).is_none());
    }

    #[test]
    fn download_names_reject_windows_reserved_devices() {
        for raw in ["CON.pdf", "nul", "LPT1.txt", "aux.PDF", " com9.pdf "] {
            assert!(
                sanitize_download_name(raw).is_err(),
                "{raw} must be rejected"
            );
        }
        // The stem must match exactly — longer names are ordinary files.
        assert_eq!(
            sanitize_download_name("Con_Resume.pdf").unwrap(),
            "Con_Resume.pdf"
        );
        assert_eq!(sanitize_download_name("report.pdf").unwrap(), "report.pdf");
    }
}

// ---------------------------------------------------------------------------
// Artifact-scoped file access
// ---------------------------------------------------------------------------

/// Resolve an app-recorded path, refusing anything that is missing or
/// resolves outside the app data dir. Canonicalizes both roots so symlinks
/// and `..` cannot smuggle a path past the check (same pattern as the old
/// `read_pdf_bytes` guard).
fn scoped_artifact_path(
    path: &std::path::Path,
    app_data_dir: &AppDataDir,
) -> Result<std::path::PathBuf, String> {
    if !path.exists() {
        return Err(format!("File does not exist: {}", path.display()));
    }
    let allowed_root = app_data_dir
        .0
        .canonicalize()
        .map_err(|e| format!("cannot resolve app data dir: {e}"))?;
    let requested = path
        .canonicalize()
        .map_err(|e| format!("Failed to resolve file: {e}"))?;
    if !requested.starts_with(&allowed_root) {
        return Err("File is outside the Kairo data directory".to_string());
    }
    Ok(requested)
}

fn resolve_job_pdf(
    state: State<'_, DbState>,
    job_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<std::path::PathBuf, String> {
    let conn = state.0.lock().map_err(|_| DB_LOCK)?;
    let artifact = pdf::get_artifact(&conn, job_id)?
        .ok_or_else(|| "No compiled PDF for this workspace — export it first".to_string())?;
    drop(conn);
    // Stored paths are relative (migration 0015); absolute legacy paths pass
    // through unchanged.
    let resolved = pdf::resolve_artifact_path(&app_data_dir.0, &artifact.pdf_path);
    scoped_artifact_path(&resolved, &app_data_dir)
}

fn resolve_version_pdf(
    state: State<'_, DbState>,
    version_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<std::path::PathBuf, String> {
    let conn = state.0.lock().map_err(|_| DB_LOCK)?;
    let version = versions::get_version(&conn, version_id)?;
    drop(conn);
    let resolved = pdf::resolve_artifact_path(&app_data_dir.0, &version.pdf_path);
    scoped_artifact_path(&resolved, &app_data_dir)
}

fn open_with_os(path: &std::path::Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // `explorer.exe <path>` — never a shell, so paths can't reach a
        // command interpreter (cmd metacharacter injection).
        std::process::Command::new("explorer")
            .arg(path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn reveal_with_os(path: &std::path::Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // "/select," must be part of the SAME argument as the path — separate
        // arguments make Explorer open a wrong folder instead of selecting.
        std::process::Command::new("explorer")
            .arg(format!("/select,{}", path.display()))
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("-R")
            .arg(path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(parent) = path.parent() {
            std::process::Command::new("xdg-open")
                .arg(parent)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Open a workspace's compiled PDF with the OS default application.
#[tauri::command]
pub fn open_job_pdf(
    state: State<'_, DbState>,
    job_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<(), String> {
    open_with_os(&resolve_job_pdf(state, job_id, app_data_dir)?)
}

/// Open a saved version's PDF copy with the OS default application.
#[tauri::command]
pub fn open_version_pdf(
    state: State<'_, DbState>,
    version_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<(), String> {
    open_with_os(&resolve_version_pdf(state, version_id, app_data_dir)?)
}

/// Reveal a workspace's compiled PDF in the OS file explorer.
#[tauri::command]
pub fn reveal_job_pdf(
    state: State<'_, DbState>,
    job_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<(), String> {
    reveal_with_os(&resolve_job_pdf(state, job_id, app_data_dir)?)
}

/// Reveal a saved version's PDF copy in the OS file explorer.
#[tauri::command]
pub fn reveal_version_pdf(
    state: State<'_, DbState>,
    version_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<(), String> {
    reveal_with_os(&resolve_version_pdf(state, version_id, app_data_dir)?)
}

/// Read a workspace's compiled PDF into raw bytes for frontend rendering.
#[tauri::command]
pub fn read_job_pdf_bytes(
    state: State<'_, DbState>,
    job_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<Vec<u8>, String> {
    let path = resolve_job_pdf(state, job_id, app_data_dir)?;
    std::fs::read(&path).map_err(|e| format!("Failed to read file: {e}"))
}

/// Read a saved version's PDF copy into raw bytes for frontend rendering.
#[tauri::command]
pub fn read_version_pdf_bytes(
    state: State<'_, DbState>,
    version_id: i64,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<Vec<u8>, String> {
    let path = resolve_version_pdf(state, version_id, app_data_dir)?;
    std::fs::read(&path).map_err(|e| format!("Failed to read file: {e}"))
}

/// Copy a PDF to the user's standard Downloads folder. Never overwrites an
/// existing file — duplicates get "name (1).ext" — and the copy lands
/// atomically via a `.part` file so an interrupted copy cannot leave a
/// truncated file where a good one used to be.
fn copy_to_downloads(src: &std::path::Path, custom_name: Option<String>) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    let downloads = std::env::var("USERPROFILE")
        .map(|p| std::path::PathBuf::from(p).join("Downloads"))
        .unwrap_or_else(|_| std::path::PathBuf::from("."));

    #[cfg(not(target_os = "windows"))]
    let downloads = std::env::var("HOME")
        .map(|h| std::path::PathBuf::from(h).join("Downloads"))
        .unwrap_or_else(|_| std::path::PathBuf::from("."));

    if !downloads.exists() {
        std::fs::create_dir_all(&downloads).map_err(|e| {
            format!(
                "cannot create Downloads folder ({}): {e}",
                downloads.display()
            )
        })?;
    }

    let raw_name = custom_name.unwrap_or_else(|| {
        src.file_name()
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_else(|| "resume.pdf".to_string())
    });
    let file_name = sanitize_download_name(&raw_name)?;

    let mut dest = downloads.join(&file_name);
    if dest.exists() {
        dest = dedup_path(&downloads, &file_name);
    }

    // Copy to a sibling .part file first; only a complete copy is renamed
    // over the destination name.
    let part = downloads.join(format!(
        ".{}.part",
        dest.file_name()
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_else(|| "resume.pdf".to_string())
    ));
    std::fs::copy(src, &part).map_err(|e| format!("Failed to copy to {}: {e}", dest.display()))?;
    if let Err(e) = std::fs::rename(&part, &dest) {
        let _ = std::fs::remove_file(&part);
        return Err(format!("Failed to save to {}: {e}", dest.display()));
    }
    Ok(dest.to_string_lossy().to_string())
}

/// `resume.pdf` taken? Try `resume (1).pdf`, `resume (2).pdf`, …
fn dedup_path(downloads: &std::path::Path, file_name: &str) -> std::path::PathBuf {
    let stem = std::path::Path::new(file_name)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| file_name.to_string());
    let ext = std::path::Path::new(file_name)
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    for n in 1..1000u32 {
        let candidate = downloads.join(format!("{stem} ({n}){ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    // Practically unreachable; fall back to a timestamped name.
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    downloads.join(format!("{stem} ({stamp}){ext}"))
}

#[tauri::command]
pub fn save_job_pdf_to_downloads(
    state: State<'_, DbState>,
    job_id: i64,
    custom_name: Option<String>,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<String, String> {
    let path = resolve_job_pdf(state, job_id, app_data_dir)?;
    copy_to_downloads(&path, custom_name)
}

#[tauri::command]
pub fn save_version_pdf_to_downloads(
    state: State<'_, DbState>,
    version_id: i64,
    custom_name: Option<String>,
    app_data_dir: State<'_, AppDataDir>,
) -> Result<String, String> {
    let path = resolve_version_pdf(state, version_id, app_data_dir)?;
    copy_to_downloads(&path, custom_name)
}

/// Reduces a user-supplied name to a bare file name so the destination always
/// stays inside Downloads — no `..`, separators, null-byte escapes, and no
/// Windows reserved DOS device names (`CON.pdf` cannot be created and can
/// wedge the file system call).
fn sanitize_download_name(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("File name is empty".to_string());
    }
    // Cut at the platform separator first, then reject anything still
    // carrying one (covers `a\b.pdf` on Unix, where `\` is a normal char).
    let base = std::path::Path::new(trimmed)
        .file_name()
        .map(|f| f.to_string_lossy().to_string())
        .unwrap_or_default();
    if base.is_empty()
        || base.contains('/')
        || base.contains('\\')
        || base.contains('\0')
        || base.starts_with('.')
    {
        return Err(format!("Invalid file name: {trimmed}"));
    }
    // Windows reserves these device names for every extension — `CON.pdf`
    // and `NUL.txt` alike cannot be created and can hang the caller.
    let stem = base
        .split('.')
        .next()
        .unwrap_or_default()
        .to_ascii_uppercase();
    const RESERVED: [&str; 22] = [
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
        "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    if RESERVED.contains(&stem.as_str()) {
        return Err(format!(
            "\"{stem}\" is a reserved Windows device name — choose a different file name"
        ));
    }
    Ok(base)
}
