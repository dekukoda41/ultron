import { createContext, useContext } from "react";
import type { AppInfo, ConfigView, ProviderInfo } from "./types";

export type View = "workspace" | "history" | "companies" | "settings";
export type ToastTone = "success" | "error" | "info";
export type Theme = "light" | "dark" | "system";

export interface AppContextValue {
  view: View;
  config: ConfigView | null;
  appInfo: AppInfo | null;
  providers: ProviderInfo[];
  busy: boolean;
  setBusy: (busy: boolean) => void;
  setConfig: (config: ConfigView) => void;
  refreshConfig: () => Promise<ConfigView | null>;
  toast: (message: string, tone?: ToastTone) => void;
  openOnboarding: () => void;
  navigate: (view: View) => void;
  setDirtyGuard: (guard: (() => boolean) | null) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppContext");
  return ctx;
}
