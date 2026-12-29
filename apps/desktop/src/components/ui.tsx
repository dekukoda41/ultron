// biome-ignore-all lint/a11y/useSemanticElements: custom styled radio/button groups use ARIA roles.
import {
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
} from "react";
import type { ToastTone } from "../app-context";
import { useI18n } from "../i18n";
import { Icon, type IconName } from "./Icons";

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "soft";
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  iconAfter?: IconName;
  loading?: boolean;
}

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  iconAfter,
  loading,
  children,
  className = "",
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-${size} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? (
        <Spinner size={size === "sm" ? 14 : 16} />
      ) : (
        icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />
      )}
      {children && <span className="btn-label">{children}</span>}
      {iconAfter && (
        <Icon name={iconAfter} size={size === "sm" ? 15 : 17} className="btn-icon-after" />
      )}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  size = 16,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; size?: number }) {
  return (
    <button
      type="button"
      className={`icon-btn ${className}`}
      aria-label={label}
      title={label}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export function Spinner({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`spinner ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

export function Badge({
  tone = "neutral",
  icon,
  children,
  className = "",
}: {
  tone?: "neutral" | "accent" | "success" | "warning" | "danger" | "info";
  icon?: IconName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={`badge badge-${tone} ${className}`}>
      {icon && <Icon name={icon} size={13} />}
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Form controls
// ---------------------------------------------------------------------------

export function Field({
  label,
  hint,
  children,
  htmlFor,
  error,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  htmlFor?: string;
  error?: string | null;
}) {
  return (
    <div className="field">
      {htmlFor ? (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
        </label>
      ) : (
        <span className="field-label">{label}</span>
      )}
      {children}
      {error ? (
        <p className="field-error">{error}</p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = "md",
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; icon?: IconName }[];
  ariaLabel: string;
  size?: "sm" | "md";
}) {
  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const key = event.key;
    if (
      key !== "ArrowRight" &&
      key !== "ArrowLeft" &&
      key !== "ArrowDown" &&
      key !== "ArrowUp" &&
      key !== "Home" &&
      key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    const rtl = document.documentElement.dir === "rtl";
    let next = index;
    if (key === "Home") next = 0;
    else if (key === "End") next = options.length - 1;
    else {
      const forward = key === "ArrowRight" || key === "ArrowDown";
      const delta = forward ? 1 : -1;
      const direction = rtl && (key === "ArrowRight" || key === "ArrowLeft") ? -delta : delta;
      next = (index + direction + options.length) % options.length;
    }
    const group = event.currentTarget.parentElement;
    const buttons = group?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[next]?.focus();
    onChange(options[next].value);
  }

  return (
    <div className={`segmented segmented-${size}`} role="radiogroup" aria-label={ariaLabel}>
      {options.map((opt, index) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            className={`segmented-item ${selected ? "is-active" : ""}`}
            onClick={() => onChange(opt.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {opt.icon && <Icon name={opt.icon} size={15} />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  id?: string;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <button
      type="button"
      id={inputId}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? "is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-thumb" />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Modal / dialog
// ---------------------------------------------------------------------------

// Nested dialogs (for example a preview opened from a details drawer) share one
// stack: only the topmost dialog handles Escape/Tab, and body scroll is locked
// until the last dialog closes.
const dialogStack: symbol[] = [];
let overflowBeforeDialogs: string | null = null;

function pushDialog(token: symbol) {
  if (dialogStack.length === 0) {
    overflowBeforeDialogs = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  dialogStack.push(token);
}

function removeDialog(token: symbol) {
  const index = dialogStack.indexOf(token);
  if (index >= 0) dialogStack.splice(index, 1);
  if (dialogStack.length === 0 && overflowBeforeDialogs !== null) {
    document.body.style.overflow = overflowBeforeDialogs;
    overflowBeforeDialogs = null;
  }
}

function isTopDialog(token: symbol): boolean {
  return dialogStack[dialogStack.length - 1] === token;
}

/**
 * Shared dialog lifecycle: traps focus, closes on Escape, locks background
 * scroll and restores focus on close. Callbacks live in a ref so re-renders
 * (for example typing in a field) never restart the lifecycle or steal focus.
 */
export function useDialogLifecycle(
  open: boolean,
  onClose: () => void,
  dialogRef: RefObject<HTMLElement | null>,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const token = Symbol("dialog");
    const previous = document.activeElement as HTMLElement | null;
    pushDialog(token);
    const onKey = (e: KeyboardEvent) => {
      if (!isTopDialog(token)) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === "Tab" && dialogRef.current) {
        const nodes = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (nodes.length === 0) {
          e.preventDefault();
          dialogRef.current.focus();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first || document.activeElement === dialogRef.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => {
      if (!isTopDialog(token)) return;
      const target =
        dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]") ?? dialogRef.current;
      target?.focus();
    }, 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
      removeDialog(token);
      previous?.focus?.();
    };
  }, [open, dialogRef]);
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  icon,
  tone = "default",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  icon?: IconName;
  tone?: "default" | "danger" | "success" | "accent";
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { t } = useI18n();
  useDialogLifecycle(open, onClose, dialogRef);

  if (!open) return null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: clicking the backdrop closes the modal.
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        className={`modal modal-${size} modal-tone-${tone}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="modal-head">
          {icon && (
            <span className={`modal-icon modal-icon-${tone}`}>
              <Icon name={icon} size={20} />
            </span>
          )}
          <h2 id={titleId} className="modal-title">
            {title}
          </h2>
          <IconButton icon="x" label={t("common.close")} onClick={onClose} />
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  tone = "default",
  icon = "info",
  busy,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  tone?: "default" | "danger" | "accent";
  icon?: IconName;
  busy?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onCancel();
      }}
      title={title}
      size="sm"
      icon={icon}
      tone={tone}
      footer={
        <>
          <Button
            onClick={onCancel}
            disabled={busy}
            data-autofocus={tone === "danger" ? true : undefined}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={busy}
            data-autofocus={tone === "danger" ? undefined : true}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="modal-text">{description}</p>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export function Toasts({
  items,
  onDismiss,
}: {
  items: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {items.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.tone}`}>
          <Icon
            name={
              toast.tone === "success"
                ? "checkCircle"
                : toast.tone === "error"
                  ? "alertCircle"
                  : "info"
            }
            size={17}
          />
          <span className="toast-message">{toast.message}</span>
          <IconButton
            icon="x"
            label={t("common.close")}
            size={14}
            onClick={() => onDismiss(toast.id)}
          />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={24} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page-level composition
// ---------------------------------------------------------------------------

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className = "",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`page-head ${className}`}>
      <div className="page-head-copy">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-lede">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Callout({
  tone = "info",
  icon,
  title,
  children,
  action,
  className = "",
}: {
  tone?: "info" | "success" | "warning" | "danger" | "accent";
  icon?: IconName;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const fallbackIcon: IconName =
    tone === "success"
      ? "checkCircle"
      : tone === "warning" || tone === "danger"
        ? "alertCircle"
        : "info";
  return (
    <div
      className={`callout callout-${tone} ${className}`}
      role={tone === "danger" ? "alert" : undefined}
    >
      <span className="callout-icon">
        <Icon name={icon ?? fallbackIcon} size={18} />
      </span>
      <div className="callout-body">
        {title && <p className="callout-title">{title}</p>}
        {children}
      </div>
      {action && <div className="callout-action">{action}</div>}
    </div>
  );
}
