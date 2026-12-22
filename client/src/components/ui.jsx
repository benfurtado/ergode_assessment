import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const TONE_CLASSES = {
  slate: 'bg-[#2c2c2c] text-[#b4b4b4] border-[#3a3a3a]',
  blue: 'bg-[#1c2b3a] text-[#6cb4ee] border-[#263d54]',
  amber: 'bg-[#362b19] text-[#eab354] border-[#4d3c20]',
  emerald: 'bg-[#1a3126] text-[#52c78a] border-[#254736]',
  rose: 'bg-[#3a1f24] text-[#f27474] border-[#542a32]',
  purple: 'bg-[#2c213a] text-[#b794f4] border-[#3f2e54]',
};

export function Badge({ children, tone = 'slate', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${
        TONE_CLASSES[tone] || TONE_CLASSES.slate
      } ${className}`}
    >
      {children}
    </span>
  );
}

const BTN_VARIANTS = {
  primary: 'bg-[#2383e2] text-white hover:bg-[#1a73cc] focus:ring-[#2383e2]',
  secondary: 'bg-[#262626] text-[#e0e0e0] border border-[#383838] hover:bg-[#2f2f2f] focus:ring-[#4a4a4a]',
  subtle: 'bg-transparent text-[#a3a3a3] hover:bg-[#2a2a2a] hover:text-[#e6e6e6] focus:ring-[#4a4a4a]',
  danger: 'bg-[#d94646] text-white hover:bg-[#c03939] focus:ring-[#d94646]',
  ai: 'bg-[#7c3aed] text-white hover:bg-[#6d28d9] focus:ring-[#7c3aed]',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  ...props
}) {
  const sizes = {
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-3.5 py-2 text-sm',
  };
  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-offset-[#191919] disabled:cursor-not-allowed disabled:opacity-50 ${
        BTN_VARIANTS[variant] || BTN_VARIANTS.primary
      } ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '' }) {
  return (
    <div className={`rounded-lg border border-[#2f2f2f] bg-[#202020] ${className}`}>
      {children}
    </div>
  );
}

export function Alert({ type = 'error', title, children, onDismiss }) {
  const styles = {
    error: 'border-[#542a32] bg-[#311b1f] text-[#f59999]',
    success: 'border-[#254736] bg-[#172b21] text-[#7ad9a6]',
    info: 'border-[#263d54] bg-[#192533] text-[#8dc5f5]',
  };
  const Icon = type === 'success' ? CheckCircle2 : type === 'info' ? Info : AlertCircle;
  return (
    <div role="alert" className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${styles[type]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">
        {title && <div className="font-semibold">{title}</div>}
        <div>{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium opacity-75 hover:opacity-100"
          aria-label="Dismiss"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function SelectField({ label, id, value, onChange, options, placeholder, disabled = false }) {
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-[#9b9b9b]">
          {label}
        </label>
      )}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="rounded-md border border-[#383838] bg-[#262626] px-2.5 py-1.5 text-sm text-[#e6e6e6] focus:border-[#2383e2] focus:outline-none focus:ring-2 focus:ring-[#2383e2]/25 disabled:opacity-50"
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => {
          const val = typeof opt === 'string' ? opt : opt.value;
          const lbl = typeof opt === 'string' ? opt : opt.label;
          return (
            <option key={val} value={val}>
              {lbl}
            </option>
          );
        })}
      </select>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#383838] bg-[#202020] p-10 text-center">
      <p className="text-sm font-semibold text-[#e6e6e6]">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-[#9b9b9b]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ModalDialog({ open, onClose, ariaLabel, className = '', children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e) => { pressedOutside = isOutside(e); };
    const onUp = (e) => { if (pressedOutside && isOutside(e)) dialog.close(); };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      aria-label={ariaLabel}
      {...{ closedby: 'any' }}
      onClose={() => onClose?.()}
      className={`app-dialog w-full ${className}`}
    >
      {children}
    </dialog>
  );
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto mt-16 max-w-md p-6">
          <Alert type="error" title="Something went wrong">
            {this.state.message}
          </Alert>
          <Button className="mt-4" onClick={() => window.location.reload()}>
            Reload Application
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
