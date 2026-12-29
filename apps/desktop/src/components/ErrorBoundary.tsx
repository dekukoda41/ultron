import { Component, type ErrorInfo, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { Icon } from "./Icons";

interface BoundaryProps {
  children: ReactNode;
  fallback: (error: Error, reset: () => void) => ReactNode;
}

interface BoundaryState {
  error: Error | null;
}

class ErrorBoundaryInner extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // React already reports the error to the console; the UI below stays calm
    // and never dumps component data that could contain user content.
  }

  reset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return this.props.fallback(this.state.error, this.reset);
    }
    return this.props.children;
  }
}

/**
 * Catches render-time crashes so a bad response or unexpected model can never
 * leave the window blank. The shell can stay usable when only a view fails.
 */
export function ErrorBoundary({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <ErrorBoundaryInner
      fallback={(error, reset) => (
        <div className="boot-error" role="alert">
          <Icon name="alertCircle" size={28} />
          <h1>{t("errorBoundary.title")}</h1>
          <p>{t("errorBoundary.desc")}</p>
          <div className="form-actions">
            <button type="button" className="btn btn-primary btn-md" onClick={reset}>
              {t("common.retry")}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-md"
              onClick={() => window.location.reload()}
            >
              {t("common.reload")}
            </button>
          </div>
          <details className="error-details">
            <summary>{t("errorBoundary.details")}</summary>
            <code>{error.message || error.name}</code>
          </details>
        </div>
      )}
    >
      {children}
    </ErrorBoundaryInner>
  );
}
