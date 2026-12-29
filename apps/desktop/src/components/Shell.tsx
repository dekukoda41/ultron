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

  return (
    <>
      {mobileOpen && (
        // biome-ignore lint/a11y/noStaticElementInteractions: clicking the scrim closes the mobile sidebar.
        <div className="sidebar-scrim" onClick={onCloseMobile} role="presentation" />
      )}
      <aside
        className={`sidebar ${collapsed ? "is-collapsed" : ""} ${mobileOpen ? "is-mobile-open" : ""}`}
        aria-label={t("nav.main")}
      >
        <div className="sidebar-brand">
          <BrandMark size={34} />
          {!collapsed && (
            <div className="sidebar-brand-text">
              <span className="brand-name">{t("app.name")}</span>
              <span className="brand-tagline">{t("app.tagline")}</span>
              <span className="brand-version">v{appInfo?.version ?? "0.0.1-beta"}</span>
            </div>
          )}
          <IconButton
            icon="panel"
            label={collapsed ? t("nav.expand") : t("nav.collapse")}
            className="sidebar-collapse-btn"
            onClick={onToggleCollapsed}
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
                <Icon name={item.icon} size={19} />
              </span>
              {!collapsed && <span className="nav-label">{t(item.labelKey)}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          {!collapsed ? (
            <button
              type="button"
              className={`ai-card ${ready ? "is-ready" : "is-warning"}`}
              disabled={busy}
              onClick={() => (ready ? navigate("settings") : openOnboarding())}
            >
              <span className="ai-card-icon">
                <Icon name={ready ? "sparkles" : "alert"} size={17} />
              </span>
              <span className="ai-card-text">
                <strong>{ready ? t("header.aiReady") : t("header.aiNotReady")}</strong>
                <small>
                  {config ? `${config.provider} · ${config.model}` : t("common.loading")}
                </small>
              </span>
              <Icon name="chevronRight" size={15} className="ai-card-arrow" />
            </button>
          ) : (
            <button
              type="button"
              className={`ai-dot ${ready ? "is-ready" : "is-warning"}`}
              disabled={busy}
              onClick={() => (ready ? navigate("settings") : openOnboarding())}
              aria-label={ready ? t("header.aiReady") : t("header.aiNotReady")}
              title={ready ? t("header.aiReady") : t("header.aiNotReady")}
            >
              <Icon name={ready ? "sparkles" : "alert"} size={17} />
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

export function Header({
  onOpenMobileNav,
  onShowShortcuts,
}: {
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
