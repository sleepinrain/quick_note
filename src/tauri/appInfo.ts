import { invoke } from "@tauri-apps/api/core";
import packageJson from "../../package.json";
import { isTauriRuntime } from "../platform/runtime";

export type AppInfo = {
  name: string;
  version: string;
};

export function getAppInfo(): Promise<AppInfo> {
  if (!isTauriRuntime()) {
    return Promise.resolve({ name: "Quick Note", version: packageJson.version });
  }

  return invoke<AppInfo>("get_app_info");
}
