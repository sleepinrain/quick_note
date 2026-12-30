import React from "react";
import ReactDOM from "react-dom/client";
import "katex/dist/katex.min.css";
import App from "./App";
import {
  MAIN_WINDOW_NAME,
  NOTE_PREVIEW_WINDOW_NAME,
  QUICK_NOTE_WINDOW_NAME,
  QUICK_SEARCH_WINDOW_NAME,
} from "./platform/browserDesktop";
import { getWindowKind, isTauriRuntime } from "./platform/runtime";

// Browser preview mode opens each window in a named popup so the preview window
// can be reused (window.open with the same name targets the existing window).
if (!isTauriRuntime()) {
  const kind = getWindowKind();
  window.name =
    kind === "main"
      ? MAIN_WINDOW_NAME
      : kind === "quick-search"
        ? QUICK_SEARCH_WINDOW_NAME
        : kind === "note-preview"
          ? NOTE_PREVIEW_WINDOW_NAME
          : QUICK_NOTE_WINDOW_NAME;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
