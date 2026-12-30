//! Window management and native desktop behaviour.
//!
//! The functions here are called from Tauri commands, tray handlers, the global
//! shortcut handler and window event hooks. Missing windows or OS errors are
//! returned as readable strings (or logged for best-effort operations) instead
//! of panicking.

use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewWindow, Window, WindowEvent};

use crate::settings::{AppSettings, CloseBehavior, SearchPositionMode, WindowPosition};
use crate::state::AppState;

pub const MAIN_WINDOW: &str = "main";
pub const QUICK_SEARCH_WINDOW: &str = "quick-search";
pub const NOTE_PREVIEW_WINDOW: &str = "note-preview";
pub const QUICK_NOTE_WINDOW: &str = "quick-note";

/// Payload shared by the `open-preview` and `edit-note` events.
/// `#[serde(rename_all = "camelCase")]` makes the field `noteId` on the JS side.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct NoteEventPayload {
    note_id: String,
}

impl NoteEventPayload {
    fn new(note_id: &str) -> Self {
        Self {
            note_id: note_id.to_string(),
        }
    }
}

/// Looks up a window by label, returning a readable error when it is missing.
fn webview_window(app: &AppHandle, label: &str) -> Result<WebviewWindow, String> {
    app.get_webview_window(label)
        .ok_or_else(|| format!("The \"{label}\" window is not available"))
}

// ---------------------------------------------------------------------------
// Quick search positioning (pure helpers, unit tested below)
// ---------------------------------------------------------------------------

/// Visible work area of a monitor in physical pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct MonitorArea {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

impl MonitorArea {
    fn from_monitor(monitor: &tauri::Monitor) -> Self {
        let work_area = monitor.work_area();
        Self {
            x: work_area.position.x,
            y: work_area.position.y,
            width: work_area.size.width,
            height: work_area.size.height,
        }
    }

    fn right(&self) -> i64 {
        i64::from(self.x) + i64::from(self.width)
    }

    fn bottom(&self) -> i64 {
        i64::from(self.y) + i64::from(self.height)
    }
}

fn clamp_to_i32(value: i64) -> i32 {
    value.clamp(i64::from(i32::MIN), i64::from(i32::MAX)) as i32
}

/// Centers a window of `window_size` inside `monitor`.
fn center_in_monitor(window_size: (u32, u32), monitor: &MonitorArea) -> WindowPosition {
    let x =
        i64::from(monitor.x) + ((i64::from(monitor.width) - i64::from(window_size.0)) / 2).max(0);
    let y =
        i64::from(monitor.y) + ((i64::from(monitor.height) - i64::from(window_size.1)) / 2).max(0);

    WindowPosition::new(clamp_to_i32(x), clamp_to_i32(y))
}

/// Area of the intersection between a window rectangle and a monitor.
fn overlap_area(
    window_left: i64,
    window_top: i64,
    window_right: i64,
    window_bottom: i64,
    monitor: &MonitorArea,
) -> i64 {
    let width = window_right.min(monitor.right()) - window_left.max(i64::from(monitor.x));
    let height = window_bottom.min(monitor.bottom()) - window_top.max(i64::from(monitor.y));

    width.max(0) * height.max(0)
}

/// Squared distance from a point to the nearest edge of a monitor, used to pick
/// the closest screen when a remembered position is completely off-screen.
fn distance_sq_to_monitor(center_x: i64, center_y: i64, monitor: &MonitorArea) -> i128 {
    let dx = if center_x < i64::from(monitor.x) {
        i64::from(monitor.x) - center_x
    } else if center_x > monitor.right() {
        center_x - monitor.right()
    } else {
        0
    };
    let dy = if center_y < i64::from(monitor.y) {
        i64::from(monitor.y) - center_y
    } else if center_y > monitor.bottom() {
        center_y - monitor.bottom()
    } else {
        0
    };

    i128::from(dx) * i128::from(dx) + i128::from(dy) * i128::from(dy)
}

/// Fits a remembered window position onto the most relevant monitor.
///
/// * A position already fully inside a monitor is returned unchanged.
/// * A position that hangs off an edge is clamped so the whole window stays in
///   that monitor's work area.
/// * A position completely off-screen is moved onto the monitor closest to it.
///
/// Returns `None` only when there are no monitors to choose from.
fn fit_position_on_monitors(
    position: WindowPosition,
    window_size: (u32, u32),
    monitors: &[MonitorArea],
) -> Option<WindowPosition> {
    let first_monitor = monitors.first()?;

    let window_left = i64::from(position.x);
    let window_top = i64::from(position.y);
    let window_right = window_left + i64::from(window_size.0);
    let window_bottom = window_top + i64::from(window_size.1);

    let best_overlap = monitors
        .iter()
        .map(|monitor| {
            (
                overlap_area(
                    window_left,
                    window_top,
                    window_right,
                    window_bottom,
                    monitor,
                ),
                monitor,
            )
        })
        .max_by_key(|(area, _)| *area);

    let target = match best_overlap {
        Some((area, monitor)) if area > 0 => monitor,
        _ => {
            let center_x = window_left + i64::from(window_size.0) / 2;
            let center_y = window_top + i64::from(window_size.1) / 2;
            monitors
                .iter()
                .min_by_key(|monitor| distance_sq_to_monitor(center_x, center_y, monitor))
                .unwrap_or(first_monitor)
        }
    };

    let max_x = (target.right() - i64::from(window_size.0)).max(i64::from(target.x));
    let max_y = (target.bottom() - i64::from(window_size.1)).max(i64::from(target.y));
    let x = window_left.clamp(i64::from(target.x), max_x);
    let y = window_top.clamp(i64::from(target.y), max_y);

    Some(WindowPosition::new(clamp_to_i32(x), clamp_to_i32(y)))
}

/// Applies the configured position mode to the quick search window.
fn position_quick_search(window: &WebviewWindow, settings: &AppSettings) -> Result<(), String> {
    // `outer_size` is the physical size we need for physical coordinates.
    // Fall back to the configured logical size if the OS cannot report it.
    let window_size = window
        .outer_size()
        .map(|size| (size.width, size.height))
        .unwrap_or((560, 420));

    let target = match settings.search_position_mode {
        SearchPositionMode::Center => {
            // Center on the monitor the window currently lives on, falling
            // back to the primary monitor, then to Tauri's own centering.
            let monitor = window
                .current_monitor()
                .ok()
                .flatten()
                .or_else(|| window.primary_monitor().ok().flatten());

            monitor
                .map(|monitor| center_in_monitor(window_size, &MonitorArea::from_monitor(&monitor)))
        }
        SearchPositionMode::Remembered => {
            let monitors: Vec<MonitorArea> = window
                .available_monitors()
                .map(|monitors| monitors.iter().map(MonitorArea::from_monitor).collect())
                .unwrap_or_default();

            settings
                .search_window_position
                .and_then(|position| fit_position_on_monitors(position, window_size, &monitors))
        }
    };

    match target {
        Some(position) => window
            .set_position(PhysicalPosition::new(position.x, position.y))
            .map_err(|error| format!("Failed to position the quick search window: {error}")),
        // No remembered position yet (or monitor information is unavailable).
        None => window
            .center()
            .map_err(|error| format!("Failed to center the quick search window: {error}")),
    }
}

// ---------------------------------------------------------------------------
// Position tracking and persistence
// ---------------------------------------------------------------------------

/// Copies the live window position into Rust's in-memory settings. This is
/// intentionally disk-free: it runs while dragging and before hiding/exiting.
///
/// The position is only sampled while the search window is actually visible.
/// When it is hidden at startup it sits at its initial placement, and sampling
/// that would overwrite a remembered position from the previous session before
/// the user ever opens the search bar.
fn remember_quick_search_position(app: &AppHandle) {
    let Ok(window) = webview_window(app, QUICK_SEARCH_WINDOW) else {
        return;
    };

    if !window.is_visible().unwrap_or(false) {
        return;
    }

    if let Ok(position) = window.outer_position() {
        app.state::<AppState>()
            .set_search_window_position(WindowPosition::new(position.x, position.y));
    }
}

/// Remembers the live position and writes settings to disk.
fn persist_quick_search_position(app: &AppHandle) -> Result<(), String> {
    remember_quick_search_position(app);
    app.state::<AppState>()
        .persist()
        .map_err(|error| format!("Failed to save window position: {error}"))
}

/// Best-effort persistence before the application exits.
pub fn persist_state(app: &AppHandle) {
    if let Err(error) = persist_quick_search_position(app) {
        eprintln!("Failed to save settings while exiting: {error}");
    }
}

// ---------------------------------------------------------------------------
// Window operations
// ---------------------------------------------------------------------------

/// Shows, restores and focuses the main window.
pub fn show_main_window(app: &AppHandle) -> Result<(), String> {
    let window = webview_window(app, MAIN_WINDOW)?;

    window
        .show()
        .map_err(|error| format!("Failed to show the main window: {error}"))?;
    let _ = window.unminimize();
    window
        .set_focus()
        .map_err(|error| format!("Failed to focus the main window: {error}"))?;

    Ok(())
}

/// Shows the quick search window at its configured position and asks its
/// frontend to focus the search input. Also used by the tray and the global
/// shortcut; pressing the shortcut while it is visible simply refocuses it.
pub fn show_quick_search(app: &AppHandle) -> Result<(), String> {
    let window = webview_window(app, QUICK_SEARCH_WINDOW)?;
    let settings = app.state::<AppState>().settings();

    if let Err(error) = position_quick_search(&window, &settings) {
        // Positioning is a nicety; never stop the window from appearing.
        eprintln!("{error}");
    }

    window
        .show()
        .map_err(|error| format!("Failed to show the quick search window: {error}"))?;
    let _ = window.unminimize();
    window
        .set_focus()
        .map_err(|error| format!("Failed to focus the quick search window: {error}"))?;

    // Record where the window actually appeared. `Moved` events are ignored
    // while the window is hidden (see `remember_quick_search_position`), so
    // this keeps the tracked position up to date for every show.
    if let Ok(position) = window.outer_position() {
        app.state::<AppState>()
            .set_search_window_position(WindowPosition::new(position.x, position.y));
    }

    app.emit_to(QUICK_SEARCH_WINDOW, "focus-search-input", ())
        .map_err(|error| format!("Failed to notify the quick search window: {error}"))?;

    Ok(())
}

/// Saves the search window position and hides it.
pub fn hide_quick_search(app: &AppHandle) -> Result<(), String> {
    // Evaluate both operations so a failed disk write still hides the window.
    let save_result = persist_quick_search_position(app);
    let hide_result = match webview_window(app, QUICK_SEARCH_WINDOW) {
        Ok(window) => window
            .hide()
            .map_err(|error| format!("Failed to hide the quick search window: {error}")),
        // Nothing to hide if the window is already gone (for example at exit).
        Err(_) => Ok(()),
    };

    save_result.and(hide_result)
}

/// Hides the note preview window. The window is reused, so it is hidden
/// instead of closed.
pub fn hide_note_preview(app: &AppHandle) -> Result<(), String> {
    match webview_window(app, NOTE_PREVIEW_WINDOW) {
        Ok(window) => window
            .hide()
            .map_err(|error| format!("Failed to hide the note preview window: {error}")),
        Err(_) => Ok(()),
    }
}

/// Hides the quick note window. The window is reused, so it is hidden instead
/// of closed; a missing window is treated as already hidden (for example at
/// exit).
pub fn hide_quick_note(app: &AppHandle) -> Result<(), String> {
    match webview_window(app, QUICK_NOTE_WINDOW) {
        Ok(window) => window
            .hide()
            .map_err(|error| format!("Failed to hide the quick note window: {error}")),
        Err(_) => Ok(()),
    }
}

/// Hides quick search (saving its position), then shows the preview window for
/// `note_id` and tells the frontend which note to display.
pub fn open_note_preview(app: &AppHandle, note_id: &str) -> Result<(), String> {
    // Failing to save the position must not stop the preview from opening.
    if let Err(error) = hide_quick_search(app) {
        eprintln!("{error}");
    }

    let window = webview_window(app, NOTE_PREVIEW_WINDOW)?;

    window
        .show()
        .map_err(|error| format!("Failed to show the note preview window: {error}"))?;
    let _ = window.unminimize();
    window
        .set_focus()
        .map_err(|error| format!("Failed to focus the note preview window: {error}"))?;

    app.emit_to(
        NOTE_PREVIEW_WINDOW,
        "open-preview",
        NoteEventPayload::new(note_id),
    )
    .map_err(|error| format!("Failed to send the note to the preview window: {error}"))?;

    Ok(())
}

/// Hides quick search (saving its position), then shows and focuses the
/// reusable quick note window and asks its frontend to start a blank draft.
pub fn open_quick_note(app: &AppHandle) -> Result<(), String> {
    // Resolve the quick note window before hiding quick search so that a
    // missing window leaves the search bar exactly as it was.
    let window = webview_window(app, QUICK_NOTE_WINDOW)?;

    // Failing to save the position must not stop the quick note from opening.
    if let Err(error) = hide_quick_search(app) {
        eprintln!("{error}");
    }

    window
        .show()
        .map_err(|error| format!("Failed to show the quick note window: {error}"))?;
    let _ = window.unminimize();
    window
        .set_focus()
        .map_err(|error| format!("Failed to focus the quick note window: {error}"))?;

    // Sent after the window is shown so the frontend resets to a blank draft
    // for every new quick note.
    app.emit_to(QUICK_NOTE_WINDOW, "new-quick-note", ())
        .map_err(|error| format!("Failed to notify the quick note window: {error}"))?;

    Ok(())
}

/// Brings the main window to the front and asks it to edit `note_id`.
pub fn edit_note_in_main(app: &AppHandle, note_id: &str) -> Result<(), String> {
    show_main_window(app)?;

    app.emit_to(MAIN_WINDOW, "edit-note", NoteEventPayload::new(note_id))
        .map_err(|error| format!("Failed to send the note to the main window: {error}"))?;

    Ok(())
}

/// Brings the main window to the front and asks it to create a new note.
pub fn new_note_in_main(app: &AppHandle) -> Result<(), String> {
    show_main_window(app)?;

    app.emit_to(MAIN_WINDOW, "new-note", ())
        .map_err(|error| format!("Failed to notify the main window: {error}"))?;

    Ok(())
}

// ---------------------------------------------------------------------------
// Window event handling (registered with `Builder::on_window_event`)
// ---------------------------------------------------------------------------

/// Handles close requests and quick search position tracking for all windows.
///
/// * Main window: hide to tray or quit the entire app, based on settings.
/// * Quick search / preview: intercept the close request and hide instead, so
///   the window can be reused. Quick search also saves its position.
/// * Quick note: intercept the close request and ask the frontend to flush its
///   draft first; the frontend hides the window only after the save succeeds.
///   If the frontend cannot be reached, hide as a best-effort fallback.
pub fn handle_window_event(window: &Window, event: &WindowEvent) {
    match event {
        WindowEvent::Moved(position) => {
            // Only user-visible moves count. While the window is hidden the OS
            // still reports the initial placement (and programmatic centering
            // before a show), which must not clobber a remembered position.
            if window.label() == QUICK_SEARCH_WINDOW && window.is_visible().unwrap_or(false) {
                window
                    .app_handle()
                    .state::<AppState>()
                    .set_search_window_position(WindowPosition::new(position.x, position.y));
            }
        }
        WindowEvent::CloseRequested { api, .. } => match window.label() {
            MAIN_WINDOW => {
                let app = window.app_handle();
                let close_behavior = app.state::<AppState>().settings().close_behavior;

                match close_behavior {
                    CloseBehavior::Tray => {
                        api.prevent_close();
                        if let Err(error) = window.hide() {
                            eprintln!("Failed to hide the main window: {error}");
                        }
                    }
                    CloseBehavior::Quit => {
                        // Hidden quick-search / note-preview / quick note
                        // windows keep the event loop alive on Windows, so
                        // closing the main window alone would not terminate the
                        // process. Exit the whole application explicitly
                        // instead.
                        api.prevent_close();
                        persist_state(app);
                        app.exit(0);
                    }
                }
            }
            QUICK_SEARCH_WINDOW => {
                api.prevent_close();
                let app = window.app_handle();

                if let Err(error) = persist_quick_search_position(app) {
                    eprintln!("{error}");
                }
                if let Err(error) = window.hide() {
                    eprintln!("Failed to hide the quick search window: {error}");
                }
            }
            NOTE_PREVIEW_WINDOW => {
                api.prevent_close();
                if let Err(error) = window.hide() {
                    eprintln!("Failed to hide the note preview window: {error}");
                }
            }
            QUICK_NOTE_WINDOW => {
                api.prevent_close();
                if let Err(error) =
                    window
                        .app_handle()
                        .emit_to(QUICK_NOTE_WINDOW, "quick-note-close-requested", ())
                {
                    eprintln!(
                        "Failed to ask the quick note window to save before closing: {error}"
                    );
                    if let Err(hide_error) = window.hide() {
                        eprintln!("Failed to hide the quick note window: {hide_error}");
                    }
                }
            }
            _ => {}
        },
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn monitor(x: i32, y: i32, width: u32, height: u32) -> MonitorArea {
        MonitorArea {
            x,
            y,
            width,
            height,
        }
    }

    fn primary() -> MonitorArea {
        monitor(0, 0, 1920, 1040)
    }

    fn secondary() -> MonitorArea {
        // A second screen to the right with a taskbar at the top.
        monitor(1920, 40, 1920, 1040)
    }

    #[test]
    fn note_event_payload_uses_camel_case_note_id() {
        let value = serde_json::to_value(NoteEventPayload::new("note-42")).unwrap();

        assert_eq!(value["noteId"], "note-42");
        assert!(value.get("note_id").is_none());
    }

    #[test]
    fn centers_window_in_primary_work_area() {
        let position = center_in_monitor((560, 420), &primary());

        assert_eq!(position, WindowPosition::new(680, 310));
    }

    #[test]
    fn centers_window_in_offset_secondary_work_area() {
        let position = center_in_monitor((560, 420), &secondary());

        assert_eq!(position, WindowPosition::new(2600, 350));
    }

    #[test]
    fn center_keeps_window_at_origin_when_work_area_is_smaller() {
        let tiny = monitor(10, 20, 400, 300);

        let position = center_in_monitor((560, 420), &tiny);

        assert_eq!(position, WindowPosition::new(10, 20));
    }

    #[test]
    fn remembered_position_inside_a_monitor_is_unchanged() {
        let position =
            fit_position_on_monitors(WindowPosition::new(300, 200), (560, 420), &[primary()]);

        assert_eq!(position, Some(WindowPosition::new(300, 200)));
    }

    #[test]
    fn remembered_position_is_clamped_to_the_right_and_bottom_edges() {
        let position =
            fit_position_on_monitors(WindowPosition::new(1800, 900), (560, 420), &[primary()]);

        assert_eq!(position, Some(WindowPosition::new(1360, 620)));
    }

    #[test]
    fn remembered_position_is_clamped_to_the_left_and_top_edges() {
        let position =
            fit_position_on_monitors(WindowPosition::new(-500, -300), (560, 420), &[primary()]);

        assert_eq!(position, Some(WindowPosition::new(0, 0)));
    }

    #[test]
    fn remembered_position_on_a_secondary_monitor_keeps_its_offset() {
        let monitors = [primary(), secondary()];

        let position =
            fit_position_on_monitors(WindowPosition::new(2200, 200), (560, 420), &monitors);

        assert_eq!(position, Some(WindowPosition::new(2200, 200)));
    }

    #[test]
    fn remembered_position_is_moved_to_the_nearest_monitor_when_offscreen() {
        let monitors = [primary(), secondary()];

        // Far to the right of the secondary monitor.
        let position =
            fit_position_on_monitors(WindowPosition::new(9000, 300), (560, 420), &monitors);

        // Secondary monitor spans x = 1920..3840; clamp to its right edge.
        assert_eq!(position, Some(WindowPosition::new(3280, 300)));
    }

    #[test]
    fn remembered_position_is_rescued_when_it_has_no_overlap() {
        let monitors = [primary()];

        let position =
            fit_position_on_monitors(WindowPosition::new(5000, 5000), (560, 420), &[monitors[0]]);

        // Closest monitor is the only one; the window ends up in its corner.
        assert_eq!(position, Some(WindowPosition::new(1360, 620)));
    }

    #[test]
    fn lacking_monitor_information_returns_none() {
        assert_eq!(
            fit_position_on_monitors(WindowPosition::new(10, 10), (560, 420), &[]),
            None
        );
    }

    #[test]
    fn oversized_window_is_pinned_to_the_monitor_origin() {
        let position =
            fit_position_on_monitors(WindowPosition::new(500, 500), (3000, 2000), &[primary()]);

        assert_eq!(position, Some(WindowPosition::new(0, 0)));
    }
}
