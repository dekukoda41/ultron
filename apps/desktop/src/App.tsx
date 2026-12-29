import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AppContext,
  type AppContextValue,
  type Theme,
  type ToastTone,
  type View,
} from "./app-context";
import { Icon } from "./components/Icons";
import { Onboarding } from "./components/Onboarding";
import { Header, Sidebar } from "./components/Shell";
import { Modal, Spinner, type ToastItem, Toasts } from "./components/ui";
import { useI18n } from "./i18n";
import { api } from "./lib/api";
import { errorText } from "./lib/errors";
import { FALLBACK_PROVIDERS } from "./lib/providers";
import type { AppInfo, ConfigView, ProviderInfo } from "./types";
import { Companies } from "./views/Companies";
import { History } from "./views/History";
import { Settings } from "./views/Settings";
import { Workspace } from "./views/Workspace";

const THEME_KEY = "ultron.theme";

function initialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    // ignore
  }
  return "system";
}

export default function App() {
  const { t } = useI18n();
  const [config, setConfigState] = useState<ConfigView | null>(null);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [providers, setProviders] = useState<ProviderInfo[]>(FALLBACK_PROVIDERS);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>("workspace");
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setThemeState] = useState<Theme>(() => initialTheme());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [booted, setBooted] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const toastId = useRef(0);
  const autoOpened = useRef(false);
  const mainRef = useRef<HTMLElement>(null);
  const busyRef = useRef(false);
  busyRef.current = busy;

  const setConfig = useCallback((next: ConfigView) => {
    setConfigState(next);
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const next = await api.getConfig();
      setConfigState(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  const toast = useCallback((message: string, tone: ToastTone = "info") => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Initial load.
  // biome-ignore lint/correctness/useExhaustiveDependencies: boot runs once; the error is translated in the boot language.
  useEffect(() => {
    let alive = true;
    Promise.all([
      api.appInfo(),
      api.getConfig(),
      api.providerCatalog().catch(() => FALLBACK_PROVIDERS),
    ])
      .then(([info, cfg, catalog]) => {
        if (!alive) return;
        setAppInfo(info);
        if (catalog.length > 0) setProviders(catalog);
        setConfigState(cfg);
        setBooted(true);
        if (!cfg.ready && !autoOpened.current) {
          autoOpened.current = true;
          setOnboardingOpen(true);
        }
      })
      .catch((e) => {
        if (!alive) return;
        setBooted(true);
        setBootError(errorText(t, e));
      });
    return () => {
      alive = false;
    };
  }, []);

  // Theme application (layout effect avoids a flash of the previous theme).
  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved = theme === "system" ? (media.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
    };
    apply();
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
    if (theme === "system") {
      media.addEventListener("change", apply);
      return () => media.removeEventListener("change", apply);
    }
  }, [theme]);

  // Global shortcut: ? opens the shortcut guide unless the user is typing or
  // another dialog already owns the keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          target.isContentEditable ||
          Boolean(target.closest("[contenteditable='true']")));
      const modalOpen = Boolean(document.querySelector('[aria-modal="true"]'));
      if (!typing && !modalOpen) {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close the mobile drawer when navigating or returning to desktop width.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the active view triggers the scroll reset.
  useEffect(() => {
    setMobileOpen(false);
    mainRef.current?.scrollTo({ top: 0 });
  }, [view]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 981px)");
    const onChange = () => {
      if (media.matches) setMobileOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // Navigation is paused while a planning/applying operation owns the active
  // Workspace view, so progress and results are never silently discarded.
  const navigate = useCallback((next: View) => {
    if (busyRef.current) return;
    setView(next);
  }, []);
  const openOnboarding = useCallback(() => {
    if (busyRef.current) return;
    setOnboardingOpen(true);
  }, []);

  const contextValue = useMemo<AppContextValue>(
    () => ({
      view,
      config,
      appInfo,
      providers,
      busy,
      setBusy,
      setConfig,
      refreshConfig,
      toast,
      openOnboarding,
      navigate,
      theme,
      setTheme: (next: Theme) => setThemeState(next),
    }),
    [
      view,
      config,
      appInfo,
      providers,
      busy,
      setConfig,
      refreshConfig,
      toast,
      openOnboarding,
      navigate,
      theme,
    ],
  );

  const closeOnboarding = useCallback(() => {
    setOnboardingOpen(false);
    refreshConfig();
  }, [refreshConfig]);

  return (
    <AppContext.Provider value={contextValue}>
      <div className={`app-shell ${collapsed ? "is-collapsed" : ""}`}>
        <a className="skip-link" href="#main-content">
          {t("nav.main")}
        </a>
        <Sidebar
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((v) => !v)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <div className="app-main">
          <Header
            onOpenMobileNav={() => setMobileOpen(true)}
            onShowShortcuts={() => setShortcutsOpen(true)}
          />
          <main ref={mainRef} className="app-content" id="main-content" tabIndex={-1}>
            {!booted ? (
              <div className="boot-screen">
                <Spinner size={24} />
                <span>{t("common.loading")}</span>
              </div>
            ) : bootError ? (
              <div className="boot-error">
                <Icon name="alertCircle" size={28} />
                <h1>{t("common.loadingFailed")}</h1>
                <p>{bootError}</p>
                <button
                  type="button"
                  className="btn btn-primary btn-md"
                  onClick={() => window.location.reload()}
                >
                  {t("common.retry")}
                </button>
              </div>
            ) : view === "workspace" ? (
              <Workspace />
            ) : view === "history" ? (
              <History />
            ) : view === "companies" ? (
              <Companies />
            ) : (
              <Settings />
            )}
          </main>
        </div>

        {onboardingOpen && <Onboarding onClose={closeOnboarding} />}

        <Modal
          open={shortcutsOpen}
          onClose={() => setShortcutsOpen(false)}
          title={t("shortcuts.title")}
          size="sm"
          icon="info"
        >
          <dl className="shortcut-list">
            <div>
              <dt>
                <kbd>Ctrl</kbd> + <kbd>Enter</kbd>
              </dt>
              <dd>{t("shortcuts.rename")}</dd>
            </div>
            <div>
              <dt>
                <kbd>/</kbd>
              </dt>
              <dd>{t("shortcuts.search")}</dd>
            </div>
            <div>
              <dt>
                <kbd>Esc</kbd>
              </dt>
              <dd>{t("shortcuts.escape")}</dd>
            </div>
            <div>
              <dt>
                <kbd>?</kbd>
              </dt>
              <dd>{t("shortcuts.help")}</dd>
            </div>
          </dl>
        </Modal>

        <Toasts items={toasts} onDismiss={dismissToast} />
      </div>
    </AppContext.Provider>
  );
}
