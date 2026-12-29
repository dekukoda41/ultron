import { useEffect, useRef, useState } from "react";
import { useApp, type View } from "../app-context";
import type { TranslationKey } from "../i18n";
import { LANGUAGES, type Lang, useI18n } from "../i18n";
import { BrandMark, Icon, type IconName } from "./Icons";
import { Badge, IconButton } from "./ui";

const NAV: { id: View; icon: IconName; labelKey: TranslationKey }[] = [
  { id: "workspace", icon: "workspace", labelKey: "nav.workspace" },
  { id: "history", icon: "history", labelKey: "nav.history" },
  { id: "companies", icon: "companies", labelKey: "nav.companies" },
  { id: "settings", icon: "settings", labelKey: "nav.settings" },
];

const VIEW_LABEL: Record<View, TranslationKey> = {
  workspace: "nav.workspace",
  history: "nav.history",
  companies: "nav.companies",
  settings: "nav.settings",
};

export function Sidebar({
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const { t } = useI18n();
  const { view, navigate, config, appInfo, openOnboarding, busy } = useApp();
  const ready = Boolean(config?.ready);
  const asideRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onCloseMobile);
  closeRef.current = onCloseMobile;
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 980px)").matches);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 980px)");
    const onChange = () => setIsMobile(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // The mobile drawer behaves like a dialog: it locks page scroll, moves focus
  // inside, closes on Escape and returns focus to the trigger on unmount.
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => {
      const target =
        asideRef.current?.querySelector<HTMLElement>(".nav-item.is-active") ??
        asideRef.current?.querySelector<HTMLElement>(".nav-item:not([disabled])");
      target?.focus();
    }, 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, [mobileOpen]);

  const hiddenOnMobile = isMobile && !mobileOpen;
  const aiTarget = () => (ready ? navigate("settings") : openOnboarding());

  return (
    <>
      {mobileOpen && (
        // biome-ignore lint/a11y/noStaticElementInteractions: clicking the scrim closes the mobile sidebar.
        <div className="sidebar-scrim" onClick={onCloseMobile} role="presentation" />
      )}
      <aside
        ref={asideRef}
        id="app-sidebar"
        className={`sidebar ${collapsed ? "is-collapsed" : ""} ${mobileOpen ? "is-mobile-open" : ""}`}
        aria-label={t("nav.main")}
        aria-hidden={hiddenOnMobile ? true : undefined}
        inert={hiddenOnMobile ? true : undefined}
      >
        <div className="sidebar-brand">
          <span className="sidebar-mark">
            <BrandMark size={32} />
          </span>
          <div className="sidebar-brand-text">
            <span className="brand-name">{t("app.name")}</span>
            <span className="brand-tagline">{t("app.tagline")}</span>
            <span className="brand-version">v{appInfo?.version ?? "0.0.1-beta"}</span>
          </div>
          <IconButton
            icon="panel"
            label={collapsed ? t("nav.expand") : t("nav.collapse")}
            className="sidebar-collapse-btn"
            onClick={onToggleCollapsed}
          />
          <IconButton
            icon="x"
            label={t("common.close")}
            className="sidebar-close-btn"
            onClick={onCloseMobile}
          />
        </div>

        <nav className="sidebar-nav">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${view === item.id ? "is-active" : ""}`}
              disabled={busy}
              onClick={() => {
                navigate(item.id);
                onCloseMobile();
              }}
              aria-current={view === item.id ? "page" : undefined}
              title={collapsed ? t(item.labelKey) : undefined}
            >
              <span className="nav-icon">
                <Icon name={item.icon} size={18} />
              </span>
              <span className="nav-label">{t(item.labelKey)}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <button
            type="button"
            className={`ai-card ${ready ? "is-ready" : "is-warning"}`}
            disabled={busy}
            onClick={aiTarget}
          >
            <span className="ai-card-icon">
              <Icon name={ready ? "sparkles" : "alert"} size={16} />
            </span>
            <span className="ai-card-text">
              <strong>{ready ? t("header.aiReady") : t("header.aiNotReady")}</strong>
              <small>{config ? `${config.provider} · ${config.model}` : t("common.loading")}</small>
            </span>
            <Icon name="chevronRight" size={14} className="ai-card-arrow" />
          </button>
          <button
            type="button"
            className={`ai-dot ${ready ? "is-ready" : "is-warning"}`}
            disabled={busy}
            onClick={aiTarget}
            aria-label={ready ? t("header.aiReady") : t("header.aiNotReady")}
            title={ready ? t("header.aiReady") : t("header.aiNotReady")}
          >
            <Icon name={ready ? "sparkles" : "alert"} size={17} />
          </button>
        </div>
      </aside>
    </>
  );
}

export function Header({
  mobileOpen,
  onOpenMobileNav,
  onShowShortcuts,
}: {
  mobileOpen: boolean;
  onOpenMobileNav: () => void;
  onShowShortcuts: () => void;
}) {
  const { t, lang, setLang } = useI18n();
  const { view, theme, setTheme, config, navigate, openOnboarding, busy } = useApp();

  const nextTheme = () => {
    const order: ("light" | "dark" | "system")[] = ["light", "dark", "system"];
    setTheme(order[(order.indexOf(theme) + 1) % order.length]);
  };
  const themeIcon = theme === "light" ? "sun" : theme === "dark" ? "moon" : "monitor";
  const themeLabel =
    theme === "light" ? t("theme.light") : theme === "dark" ? t("theme.dark") : t("theme.system");
  const ready = Boolean(config?.ready);

  return (
    <header className="topbar">
      <div className="topbar-start">
        <IconButton
          icon="list"
          label={t("nav.main")}
          className="mobile-menu-btn"
          onClick={onOpenMobileNav}
          aria-expanded={mobileOpen}
          aria-controls="app-sidebar"
        />
        <nav className="breadcrumbs" aria-label={t("nav.main")}>
          <span className="crumb-root">{t("app.name")}</span>
          <Icon name="chevronRight" size={13} className="crumb-sep" />
          <span className="crumb-current">{t(VIEW_LABEL[view])}</span>
        </nav>
      </div>

      <div className="topbar-end">
        <button
          type="button"
          className={`status-pill ${ready ? "is-ready" : "is-warning"}`}
          disabled={busy}
          onClick={() => (ready ? navigate("settings") : openOnboarding())}
          title={ready ? t("header.openSettings") : t("workspace.openSetup")}
        >
          <span className="status-dot" />
          <span>{ready ? t("header.aiReady") : t("header.aiNotReady")}</span>
        </button>

        {/* biome-ignore lint/a11y/useSemanticElements: language switcher is a custom button group. */}
        <div className="lang-switch" role="group" aria-label={t("header.language")}>
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`lang-btn ${lang === l.id ? "is-active" : ""}`}
              onClick={() => setLang(l.id as Lang)}
              aria-pressed={lang === l.id}
              title={l.label}
            >
              {l.id.toUpperCase()}
            </button>
          ))}
        </div>

        <IconButton
          icon={themeIcon}
          label={`${t("header.theme")}: ${themeLabel}`}
          onClick={nextTheme}
        />
        <IconButton icon="info" label={t("shortcuts.title")} onClick={onShowShortcuts} />
      </div>
    </header>
  );
}

export function ReadinessBadge({ ready }: { ready: boolean }) {
  const { t } = useI18n();
  return (
    <Badge tone={ready ? "success" : "warning"} icon={ready ? "checkCircle" : "alert"}>
      {ready ? t("header.aiReady") : t("header.aiNotReady")}
    </Badge>
  );
}
