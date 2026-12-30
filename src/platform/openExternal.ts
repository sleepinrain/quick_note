import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauriRuntime } from "./runtime";

/**
 * Open an external link from rendered Markdown in the OS browser. Only
 * http(s) and mailto links are allowed; other schemes are ignored.
 */
export async function openExternalUrl(url: string): Promise<void> {
  const trimmed = url.trim();

  if (!/^(?:https?:|mailto:)/i.test(trimmed)) {
    return;
  }

  if (isTauriRuntime()) {
    await openUrl(trimmed);
    return;
  }

  window.open(trimmed, "_blank", "noopener,noreferrer");
}
