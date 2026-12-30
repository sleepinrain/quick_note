import { useEffect, useMemo } from "react";
import { AppSettingsProvider } from "./components/AppSettingsProvider";
import { MainWindow } from "./pages/MainWindow";
import { NotePreviewWindow } from "./pages/NotePreviewWindow";
import { QuickNoteWindow } from "./pages/QuickNoteWindow";
import { QuickSearchWindow } from "./pages/QuickSearchWindow";
import { getWindowKind } from "./platform/runtime";
import "./App.css";

const WINDOW_TITLES: Record<ReturnType<typeof getWindowKind>, string> = {
  main: "Quick Note",
  "quick-search": "Quick Search · Quick Note",
  "note-preview": "Note Preview · Quick Note",
  "quick-note": "New Note · Quick Note",
};

function App() {
  const windowKind = useMemo(() => getWindowKind(), []);

  useEffect(() => {
    document.title = WINDOW_TITLES[windowKind];
  }, [windowKind]);

  return (
    <AppSettingsProvider>
      {windowKind === "quick-search" ? (
        <QuickSearchWindow />
      ) : windowKind === "note-preview" ? (
        <NotePreviewWindow />
      ) : windowKind === "quick-note" ? (
        <QuickNoteWindow />
      ) : (
        <MainWindow />
      )}
    </AppSettingsProvider>
  );
}

export default App;
