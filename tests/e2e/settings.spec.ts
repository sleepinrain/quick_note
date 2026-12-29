import { expect, test } from "@playwright/test";
import {
  DEFAULT_SHORTCUT,
  expectSaved,
  expectStoredSettings,
  openApp,
  openQuickSearch,
  openSettings,
  readStoredSettings,
  waitForReady,
} from "./helpers";

test.describe("settings", () => {
  test("opens an accessible modal, traps initial focus, and restores focus after closing", async ({
    page,
  }) => {
    await openApp(page);

    const opener = page.getByTestId("open-settings");
    const dialog = page.getByTestId("settings-dialog");

    await opener.click();
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toHaveAttribute("aria-labelledby", "settings-title");
    await expect(dialog).toHaveAttribute(
      "aria-describedby",
      "settings-description",
    );
    // Focus moves into the dialog when it opens.
    await expect(dialog).toBeFocused();
    await expect(page.getByTestId("settings-overlay")).toBeVisible();
    // The background app is hidden from assistive technology while modal.
    await expect(page.getByTestId("app-shell")).toHaveAttribute(
      "aria-hidden",
      "true",
    );

    // Browser mode explains which desktop-only features are unavailable.
    const browserNote = page.getByTestId("browser-mode-note");

    await expect(browserNote).toBeVisible();
    await expect(browserNote).toContainText("Browser preview.");
    await expect(browserNote).toContainText("desktop app");

    // Close button: dialog disappears and focus returns to the Settings button.
    await page.getByTestId("settings-close").click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    // Escape closes the dialog and restores focus.
    await opener.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    // Done button closes the dialog and restores focus.
    await opener.click();
    await expect(dialog).toBeVisible();
    await page.getByTestId("settings-done").click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    // Clicking the overlay backdrop closes the dialog as well.
    await opener.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(4, 4);
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("switches theme immediately, persists it, and syncs it to other windows", async ({
    page,
  }) => {
    await openApp(page);

    const searchWindow = await openQuickSearch(page);

    await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
    await expect(searchWindow.locator("html")).toHaveAttribute(
      "data-theme",
      "system",
    );

    await page.bringToFront();
    await openSettings(page);

    const theme = page.getByTestId("settings-theme");

    await expect(theme).toHaveValue("system");

    // Dark applies to the main window and to the already-open Quick Search.
    await theme.selectOption("dark");
    await expectStoredSettings(page, { theme: "dark" });
    await expectSaved(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(searchWindow.locator("html")).toHaveAttribute(
      "data-theme",
      "dark",
    );
    await expect(theme).toHaveValue("dark");

    // Light applies everywhere too.
    await theme.selectOption("light");
    await expectStoredSettings(page, { theme: "light" });
    await expectSaved(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(searchWindow.locator("html")).toHaveAttribute(
      "data-theme",
      "light",
    );

    // System follows the OS preference again.
    await theme.selectOption("system");
    await expectStoredSettings(page, { theme: "system" });
    await expectSaved(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
    await expect(searchWindow.locator("html")).toHaveAttribute(
      "data-theme",
      "system",
    );

    // Save a non-default value, close the dialog and reload to prove persistence.
    await theme.selectOption("light");
    await expectStoredSettings(page, { theme: "light" });
    await expectSaved(page);
    await expect(searchWindow.locator("html")).toHaveAttribute(
      "data-theme",
      "light",
    );

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("settings-dialog")).toHaveCount(0);

    await page.reload();
    await waitForReady(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await openSettings(page);
    await expect(page.getByTestId("settings-theme")).toHaveValue("light");
    await expect(page.getByTestId("browser-mode-note")).toBeVisible();
  });

  test("persists close behavior and search bar position preferences", async ({
    page,
  }) => {
    await openApp(page);
    await openSettings(page);

    const closeBehavior = page.getByTestId("settings-close-behavior");
    const searchPosition = page.getByTestId("settings-search-position");
    const positionMeta = page.getByTestId("search-position-meta");

    await expect(closeBehavior).toHaveValue("tray");
    await expect(searchPosition).toHaveValue("center");
    await expect(positionMeta).toHaveAttribute("data-has-position", "false");
    await expect(positionMeta).toContainText("not recorded yet");

    // Quit on close.
    await closeBehavior.selectOption("quit");
    await expectStoredSettings(page, { closeBehavior: "quit" });
    await expectSaved(page);
    await expect(closeBehavior).toHaveValue("quit");
    await expect(
      page.locator("#settings-close-behavior-help"),
    ).toContainText("Closing the main window quits Quick Note completely");

    // Remember the Quick Search position.
    await searchPosition.selectOption("remembered");
    await expectStoredSettings(page, { searchPositionMode: "remembered" });
    await expectSaved(page);
    await expect(searchPosition).toHaveValue("remembered");
    await expect(
      page.locator("#settings-search-position-help"),
    ).toContainText("Quick Search reopens where you last moved it");
    await expect(positionMeta).toHaveAttribute("data-has-position", "false");
    await expect(positionMeta).toContainText("not recorded yet");

    await page.getByTestId("settings-done").click();
    await expect(page.getByTestId("settings-dialog")).toHaveCount(0);

    // Both values survive a reload and are reflected in the reopened dialog.
    await page.reload();
    await waitForReady(page);
    await openSettings(page);

    await expect(page.getByTestId("settings-close-behavior")).toHaveValue(
      "quit",
    );
    await expect(page.getByTestId("settings-search-position")).toHaveValue(
      "remembered",
    );
    await expect(
      page.locator("#settings-close-behavior-help"),
    ).toContainText("quits Quick Note completely");
    await expect(
      page.locator("#settings-search-position-help"),
    ).toContainText("reopens where you last moved it");
    await expect(page.getByTestId("search-position-meta")).toHaveAttribute(
      "data-has-position",
      "false",
    );
  });

  test("records a new shortcut with Ctrl+Alt+K and syncs it to the main window and Quick Search", async ({
    page,
  }) => {
    await openApp(page);

    const searchWindow = await openQuickSearch(page);

    await expect(
      searchWindow.getByTestId("quick-search-shortcut-hint"),
    ).toContainText("Ctrl + Alt + Space");
    await expect(
      searchWindow.getByTestId("quick-search-shortcut-hint"),
    ).toContainText("opens Quick Search");

    await page.bringToFront();
    await openSettings(page);

    const currentShortcut = page.getByTestId("current-shortcut");
    const recordButton = page.getByTestId("record-shortcut");
    const status = page.getByTestId("shortcut-status");

    await expect(currentShortcut.locator(".shortcut-key")).toHaveText([
      "Ctrl",
      "Alt",
      "Space",
    ]);
    await expect(status).toHaveAttribute("data-shortcut-state", "neutral");
    await expect(status).toContainText("Desktop only");
    await expect(page.getByTestId("shortcut-summary")).toContainText(
      "Saved for the desktop app",
    );
    await expect(page.getByTestId("browser-mode-note")).toBeVisible();
    await expect(page.getByTestId("reset-shortcut")).toBeDisabled();
    await expect(page.getByTestId("disable-shortcut")).toBeEnabled();

    // Start recording: focus moves to the recorder and the hint explains the mode.
    await recordButton.click();
    await expect(recordButton).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByTestId("shortcut-recording-hint"),
    ).toBeVisible();
    await expect(page.getByTestId("shortcut-recorder")).toBeFocused();

    // Ctrl+Alt+K is captured, saved and shown as separate key caps.
    await page.keyboard.press("Control+Alt+K");

    await expectStoredSettings(page, { shortcut: "Ctrl+Alt+K" });
    await expectSaved(page);
    await expect(currentShortcut.locator(".shortcut-key")).toHaveText([
      "Ctrl",
      "Alt",
      "K",
    ]);
    await expect(recordButton).toHaveAttribute("aria-pressed", "false");
    await expect(
      page.getByTestId("shortcut-recording-hint"),
    ).toHaveCount(0);
    await expect(page.getByTestId("shortcut-input-hint")).toHaveCount(0);
    await expect(status).toHaveAttribute("data-shortcut-state", "neutral");
    await expect(status).toContainText("Desktop only");
    await expect(page.getByTestId("shortcut-summary")).toContainText(
      "Saved for the desktop app",
    );
    await expect(page.getByTestId("reset-shortcut")).toBeEnabled();
    await expect(page.getByTestId("shortcut-error")).toHaveCount(0);

    // The main window header and the open Quick Search footer both update.
    await expect(page.getByTestId("open-quick-search")).toHaveAttribute(
      "title",
      "Open Quick Search (Ctrl + Alt + K)",
    );
    await expect(
      searchWindow.getByTestId("quick-search-shortcut-hint"),
    ).toContainText("Ctrl + Alt + K");
    await expect(
      searchWindow.getByTestId("quick-search-shortcut-hint"),
    ).toContainText("opens Quick Search");
  });

  test("cancels recording with Escape, rejects invalid keys, and supports reset and disable", async ({
    page,
  }) => {
    await openApp(page);
    await openSettings(page);

    const currentShortcut = page.getByTestId("current-shortcut");
    const recordButton = page.getByTestId("record-shortcut");
    const status = page.getByTestId("shortcut-status");

    await expect(currentShortcut.locator(".shortcut-key")).toHaveText([
      "Ctrl",
      "Alt",
      "Space",
    ]);
    await expect(await readStoredSettings(page)).toBeNull();

    // Recording: a plain key shows a hint and keeps listening.
    await recordButton.click();
    await expect(recordButton).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("a");
    await expect(page.getByTestId("shortcut-input-hint")).toBeVisible();
    await expect(page.getByTestId("shortcut-input-hint")).toContainText(
      "Hold Ctrl, Alt, Shift or Super and press a key.",
    );
    await expect(recordButton).toHaveAttribute("aria-pressed", "true");

    // A modifier-only press is ignored and does not finish recording.
    await page.keyboard.press("Control");
    await expect(recordButton).toHaveAttribute("aria-pressed", "true");
    await expect(currentShortcut).toContainText("Listening for keys");

    // Escape cancels only the recording; the dialog stays open and nothing is saved.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("settings-dialog")).toBeVisible();
    await expect(recordButton).toHaveAttribute("aria-pressed", "false");
    await expect(
      page.getByTestId("shortcut-recording-hint"),
    ).toHaveCount(0);
    await expect(page.getByTestId("shortcut-input-hint")).toHaveCount(0);
    await expect(currentShortcut.locator(".shortcut-key")).toHaveText([
      "Ctrl",
      "Alt",
      "Space",
    ]);
    expect(await readStoredSettings(page)).toBeNull();

    // Record a valid combination.
    await recordButton.click();
    await page.keyboard.press("Control+Alt+K");
    await expectStoredSettings(page, { shortcut: "Ctrl+Alt+K" });
    await expectSaved(page);
    await expect(currentShortcut.locator(".shortcut-key")).toHaveText([
      "Ctrl",
      "Alt",
      "K",
    ]);
    await expect(page.getByTestId("reset-shortcut")).toBeEnabled();

    // Reset back to the default shortcut.
    await page.getByTestId("reset-shortcut").click();
    await expectStoredSettings(page, { shortcut: DEFAULT_SHORTCUT });
    await expectSaved(page);
    await expect(currentShortcut.locator(".shortcut-key")).toHaveText([
      "Ctrl",
      "Alt",
      "Space",
    ]);
    await expect(page.getByTestId("reset-shortcut")).toBeDisabled();
    await expect(page.getByTestId("disable-shortcut")).toBeEnabled();

    // Disable the shortcut (empty string means disabled, not an error).
    await page.getByTestId("disable-shortcut").click();
    await expectStoredSettings(page, { shortcut: "" });
    await expectSaved(page);
    await expect(currentShortcut).toContainText("Not set");
    await expect(currentShortcut.locator(".shortcut-key")).toHaveCount(0);
    await expect(status).toHaveAttribute("data-shortcut-state", "neutral");
    await expect(status).toContainText("Disabled");
    await expect(page.getByTestId("shortcut-summary")).toContainText(
      "No shortcut is set.",
    );
    await expect(page.getByTestId("disable-shortcut")).toBeDisabled();
    await expect(page.getByTestId("reset-shortcut")).toBeEnabled();
    await expect(page.getByTestId("shortcut-error")).toHaveCount(0);

    // Reset also re-enables a disabled shortcut.
    await page.getByTestId("reset-shortcut").click();
    await expectStoredSettings(page, { shortcut: DEFAULT_SHORTCUT });
    await expectSaved(page);
    await expect(currentShortcut.locator(".shortcut-key")).toHaveText([
      "Ctrl",
      "Alt",
      "Space",
    ]);
    await expect(status).toContainText("Desktop only");
    await expect(page.getByTestId("reset-shortcut")).toBeDisabled();

    // Escape now closes the dialog because no recording is active.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("settings-dialog")).toHaveCount(0);
    await expect(page.getByTestId("open-settings")).toBeFocused();
  });
});
