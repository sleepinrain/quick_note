//! System tray icon and menu.
//!
//! Menu IDs are part of the product contract:
//! `open-main`, `open-search`, `new-note` and `quit`. Left clicking the icon
//! opens the main window; right clicking shows the menu.

use tauri::{
    menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent},
    AppHandle,
};

use crate::desktop;

pub const MENU_ID_OPEN_MAIN: &str = "open-main";
pub const MENU_ID_OPEN_SEARCH: &str = "open-search";
pub const MENU_ID_NEW_NOTE: &str = "new-note";
pub const MENU_ID_QUIT: &str = "quit";

/// Creates the tray icon and its context menu.
///
/// Returns an error when the tray cannot be created; the caller logs it and
/// keeps the app running so the shortcut and main window still work.
pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let open_main = MenuItem::with_id(
        app,
        MENU_ID_OPEN_MAIN,
        "Open Quick Note",
        true,
        None::<&str>,
    )?;
    let open_search = MenuItem::with_id(
        app,
        MENU_ID_OPEN_SEARCH,
        "Open Quick Search",
        true,
        None::<&str>,
    )?;
    let new_note = MenuItem::with_id(app, MENU_ID_NEW_NOTE, "New Note", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, MENU_ID_QUIT, "Quit Quick Note", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;

    let menu = Menu::with_items(
        app,
        &[&open_main, &open_search, &new_note, &separator, &quit],
    )?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Quick Note")
        // Left click opens the main window; the menu is reserved for right click.
        .show_menu_on_left_click(false)
        .on_menu_event(handle_menu_event)
        .on_tray_icon_event(handle_tray_icon_event);

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;

    Ok(())
}

fn handle_menu_event(app: &AppHandle, event: MenuEvent) {
    match event.id().as_ref() {
        MENU_ID_OPEN_MAIN => log_error(desktop::show_main_window(app), "open the main window"),
        MENU_ID_OPEN_SEARCH => log_error(desktop::show_quick_search(app), "open quick search"),
        MENU_ID_NEW_NOTE => log_error(desktop::new_note_in_main(app), "create a new note"),
        MENU_ID_QUIT => {
            // Persist the latest search position before leaving.
            desktop::persist_state(app);
            app.exit(0);
        }
        _ => {}
    }
}

fn handle_tray_icon_event(tray: &TrayIcon, event: TrayIconEvent) {
    if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
    } = event
    {
        log_error(
            desktop::show_main_window(tray.app_handle()),
            "open the main window from a tray click",
        );
    }
}

fn log_error(result: Result<(), String>, action: &str) {
    if let Err(error) = result {
        eprintln!("Tray action failed: could not {action}: {error}");
    }
}
