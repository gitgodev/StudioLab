import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Info, X } from 'lucide-react';
import { audioEngine } from '../audio/engine';
import { useStudioStore } from '../store/useStudioStore';
import type { Project } from '../types';

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--accent)" />
      <rect x="7" y="14" width="3" height="8" rx="1.5" fill="#19140a" />
      <rect x="12" y="9" width="3" height="14" rx="1.5" fill="#19140a" />
      <rect x="17" y="6" width="3" height="20" rx="1.5" fill="#19140a" />
      <rect x="22" y="12" width="3" height="10" rx="1.5" fill="#19140a" />
    </svg>
  );
}

interface EditableTextProps {
  value: string;
  onCommit: (value: string) => void;
  className?: string;
  ariaLabel: string;
  placeholder?: string;
  maxLength?: number;
  title?: string;
  selectOnFocus?: boolean;
}

export function EditableText({
  value,
  onCommit,
  className = '',
  ariaLabel,
  placeholder,
  maxLength = 128,
  title,
  selectOnFocus = false,
}: EditableTextProps) {
  const [draft, setDraft] = useState(value);
  const cancelled = useRef(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setDraft(value);
      return;
    }
    if (draft.trim() !== value.trim()) onCommit(draft);
    else setDraft(value);
  };

  return (
    <input
      type="text"
      className={`editable-text ${className}`}
      value={draft}
      placeholder={placeholder}
      maxLength={maxLength}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      spellCheck={false}
      onChange={(event) => {
        cancelled.current = false;
        setDraft(event.target.value);
      }}
      onFocus={(event) => {
        if (selectOnFocus) event.currentTarget.select();
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          cancelled.current = true;
          setDraft(value);
          event.currentTarget.blur();
        }
      }}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    />
  );
}

interface EditableNumberProps {
  value: number;
  onCommit: (value: number) => void;
  min: number;
  max: number;
  decimals?: number;
  className?: string;
  ariaLabel: string;
  suffix?: string;
  title?: string;
}

export function EditableNumber({
  value,
  onCommit,
  min,
  max,
  decimals = 0,
  className = '',
  ariaLabel,
  suffix,
  title,
}: EditableNumberProps) {
  const format = (input: number) =>
    decimals > 0 ? String(Math.round(input * 10 ** decimals) / 10 ** decimals) : String(Math.round(input));
  const [draft, setDraft] = useState(format(value));
  const cancelled = useRef(false);

  useEffect(() => {
    setDraft(format(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals]);

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setDraft(format(value));
      return;
    }
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(format(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    if (Math.abs(clamped - value) > 1e-9) onCommit(clamped);
    setDraft(format(clamped));
  };

  return (
    <span className={`editable-number ${className}`} title={title}>
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        aria-label={ariaLabel}
        spellCheck={false}
        onChange={(event) => {
          cancelled.current = false;
          setDraft(event.target.value);
        }}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={commit}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            cancelled.current = true;
            setDraft(format(value));
            event.currentTarget.blur();
          }
        }}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      />
      {suffix ? <span className="editable-number-suffix">{suffix}</span> : null}
    </span>
  );
}

interface LiveSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  apply: (draft: Project, value: number) => void;
  resetTo?: number;
  ariaLabel: string;
  title?: string;
  className?: string;
  disabled?: boolean;
}

/** Range input wired to the store's gesture history: one drag = one undo step. */
export function LiveSlider({
  value,
  min,
  max,
  step = 0.01,
  apply,
  resetTo,
  ariaLabel,
  title,
  className = '',
  disabled = false,
}: LiveSliderProps) {
  const beginGesture = useStudioStore((state) => state.beginGesture);
  const updateLive = useStudioStore((state) => state.updateLive);
  const endGesture = useStudioStore((state) => state.endGesture);

  return (
    <input
      type="range"
      className={`range ${className}`}
      value={Number.isFinite(value) ? value : min}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      onPointerDown={() => beginGesture()}
      onChange={(event) => {
        const next = Number(event.currentTarget.value);
        updateLive((draft) => apply(draft, next));
      }}
      onPointerUp={() => endGesture()}
      onPointerCancel={() => endGesture()}
      onBlur={() => endGesture()}
      onKeyUp={() => endGesture()}
      onDoubleClick={(event) => {
        event.stopPropagation();
        if (resetTo !== undefined) {
          useStudioStore.getState().mutate((draft) => apply(draft, resetTo));
        }
      }}
    />
  );
}

export function Meter({
  id,
  className = '',
}: {
  id: string;
  className?: string;
}) {
  const maskRef = useRef<HTMLDivElement>(null);
  const peakRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const level = audioEngine.getLevel(id);
      const norm = (value: number) => {
        const db = 20 * Math.log10(Math.max(value, 0.00001));
        return Math.max(0, Math.min(1, (db + 60) / 60));
      };
      const rms = norm(level.rms);
      const peak = norm(level.peak);
      if (maskRef.current) {
        maskRef.current.style.height = `${(1 - rms) * 100}%`;
      }
      if (peakRef.current) {
        peakRef.current.style.bottom = `${Math.min(99.4, Math.max(0, peak * 100))}%`;
        peakRef.current.style.opacity = peak > 0.02 ? '1' : '0';
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [id]);

  return (
    <div className={`meter ${className}`} aria-hidden="true">
      <div className="meter-mask" ref={maskRef} />
      <div className="meter-peak" ref={peakRef} />
    </div>
  );
}

export function ToastView() {
  const toast = useStudioStore((state) => state.toast);
  const dismissToast = useStudioStore((state) => state.dismissToast);
  if (!toast) return null;
  const Icon =
    toast.tone === 'success' ? Check : toast.tone === 'error' ? AlertTriangle : Info;
  return (
    <div className={`toast toast-${toast.tone}`} role="status" aria-live="polite">
      <Icon size={16} />
      <span>{toast.message}</span>
      <button
        type="button"
        className="toast-close"
        aria-label="Dismiss notification"
        onClick={dismissToast}
      >
        <X size={14} />
      </button>
    </div>
  );
}
