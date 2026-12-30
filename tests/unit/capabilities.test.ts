import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type Capability = {
  identifier: string;
  windows: string[];
  permissions: string[];
};

type WindowConfig = {
  label: string;
  title?: string;
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  visible?: boolean;
  decorations?: boolean;
  alwaysOnTop?: boolean;
  skipTaskbar?: boolean;
  resizable?: boolean;
  center?: boolean;
};

type TauriConfig = {
  app: { windows: WindowConfig[] };
};

function readRepoJson<T>(relativePath: string): T {
  return JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../${relativePath}`, import.meta.url)),
      "utf8",
    ),
  ) as T;
}

const capabilityFiles = [
  "src-tauri/capabilities/default.json",
  "src-tauri/capabilities/readonly-windows.json",
  "src-tauri/capabilities/quick-note-window.json",
];

describe("Tauri window permissions", () => {
  it("keeps Quick Search and Note Preview read-only", () => {
    const readonly = readRepoJson<Capability>(
      "src-tauri/capabilities/readonly-windows.json",
    );

    expect(readonly.windows).toEqual(["quick-search", "note-preview"]);
    expect(readonly.permissions).toContain("sql:default");
    expect(readonly.permissions).not.toContain("sql:allow-execute");
    expect(readonly.permissions).not.toContain("core:event:allow-emit");
  });

  it("grants SQL writes only to the main and quick-note windows", () => {
    const capabilities = capabilityFiles.map((file) =>
      readRepoJson<Capability>(file),
    );
    const writeWindows = capabilities
      .filter((capability) =>
        capability.permissions.includes("sql:allow-execute"),
      )
      .flatMap((capability) => capability.windows)
      .sort();

    expect(writeWindows).toEqual(["main", "quick-note"]);

    const quickNote = capabilities.find(
      (capability) => capability.identifier === "quick-note-window",
    );

    expect(quickNote?.windows).toEqual(["quick-note"]);
    expect(quickNote?.permissions).toEqual(
      expect.arrayContaining([
        "sql:allow-execute",
        "core:event:allow-emit",
        "core:event:allow-listen",
        "core:window:allow-start-dragging",
      ]),
    );
  });

  it("declares the compact, hidden, reusable quick-note window", () => {
    const config = readRepoJson<TauriConfig>("src-tauri/tauri.conf.json");
    const labels = config.app.windows.map((window) => window.label);
    const quickNote = config.app.windows.find(
      (window) => window.label === "quick-note",
    );

    expect(labels).toEqual([
      "main",
      "quick-search",
      "note-preview",
      "quick-note",
    ]);
    expect(quickNote).toMatchObject({
      title: "New Note",
      width: 640,
      height: 480,
      minWidth: 480,
      minHeight: 320,
      visible: false,
      decorations: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: true,
      center: true,
    });
  });
});
