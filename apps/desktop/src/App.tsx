import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AppContext,
  type AppContextValue,
  type Theme,
  type ToastTone,
  type View,
} from "./app-context";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Icon } from "./components/Icons";
import { Onboarding } from "./components/Onboarding";
import { Header, Sidebar } from "./components/Shell";
import { Button, ConfirmDialog, Modal, Spinner, type ToastItem, Toasts } from "./components/ui";
import { useI18n } from "./i18n";
import { api } from "./lib/api";
import { errorText } from "./lib/errors";
import { FALLBACK_PROVIDERS } from "./lib/providers";
import type { AppInfo, ConfigView, ProviderInfo } from "./types";

// Views are split into their own chunks so startup only pays for the shell and
// the active workspace. This keeps first paint fast without adding a router.
const Workspace = lazy(() => import("./views/Workspace").then((m) => ({ default: m.Workspace })));
const History = lazy(() => import("./views/History").then((m) => ({ default: m.History })));
const Companies = lazy(() => import("./views/Companies").then((m) => ({ default: m.Companies })));
const Settings = lazy(() => import("./views/Settings").then((m) => ({ default: m.Settings })));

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
  const [pendingView, setPendingView] = useState<View | null>(null);
  const [booted, setBooted] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const toastId = useRef(0);
  const toastTimers = useRef<number[]>([]);
  const autoOpened = useRef(false);
  const dirtyGuardRef = useRef<(() => boolean) | null>(null);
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
    const timer = window.setTimeout(() => {
      toastTimers.current = toastTimers.current.filter((item) => item !== timer);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
    toastTimers.current.push(timer);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const timers = toastTimers;
    return () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];
    };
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
    window.scrollTo({ top: 0 });
  }, [view]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 981px)");
    const onChange = () => {
      if (media.matches) setMobileOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const setDirtyGuard = useCallback((guard: (() => boolean) | null) => {
    dirtyGuardRef.current = guard;
  }, []);

  // Navigation is paused while a planning/applying operation owns the active
  // Workspace view, so progress and results are never silently discarded.
  // Views with unsaved edits confirm before leaving.
  const navigate = useCallback(
    (next: View) => {
      if (busyRef.current) return;
      if (next === view) return;
      if (dirtyGuardRef.current?.()) {
        setPendingView(next);
        return;
      }
      setView(next);
    },
    [view],
  );
  const openOnboarding = useCallback(() => {
    if (busyRef.current) return;
    setOnboardingOpen(true);
  }, []);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyGuardRef.current?.()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);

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
      setDirtyGuard,
      theme,
      setTheme,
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
      setDirtyGuard,
      theme,
      setTheme,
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
            mobileOpen={mobileOpen}
            onOpenMobileNav={() => setMobileOpen(true)}
            onShowShortcuts={() => setShortcutsOpen(true)}
          />
          <main className="app-content" id="main-content" tabIndex={-1}>
            {!booted ? (
              <div className="boot-screen">
                <Spinner size={24} />
                <span>{t("common.loading")}</span>
              </div>
            ) : bootError ? (
              <div className="boot-error">
                <span className="boot-error-mark">
                  <Icon name="alertCircle" size={26} />
                </span>
                <h1>{t("common.loadingFailed")}</h1>
                <p>{bootError}</p>
                <Button variant="primary" onClick={() => window.location.reload()}>
                  {t("common.retry")}
                </Button>
              </div>
            ) : (
              <ErrorBoundary key={view}>
                <Suspense
                  fallback={
                    <div className="view-loading">
                      <Spinner size={22} />
                      <span>{t("common.loading")}</span>
                    </div>
                  }
                >
                  {view === "workspace" ? (
                    <Workspace />
                  ) : view === "history" ? (
                    <History />
                  ) : view === "companies" ? (
                    <Companies />
                  ) : (
                    <Settings />
                  )}
                </Suspense>
              </ErrorBoundary>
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

        <ConfirmDialog
          open={pendingView !== null}
          title={t("unsaved.title")}
          description={t("unsaved.desc")}
          confirmLabel={t("unsaved.discard")}
          cancelLabel={t("unsaved.stay")}
          tone="danger"
          icon="alert"
          onConfirm={() => {
            const next = pendingView;
            setPendingView(null);
            if (next) setView(next);
          }}
          onCancel={() => setPendingView(null)}
        />

        <Toasts items={toasts} onDismiss={dismissToast} />
      </div>
    </AppContext.Provider>
  );
}
