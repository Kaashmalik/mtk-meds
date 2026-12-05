"use client";

/**
 * Core components (roadmap Phase 0 · Design): field, row, dialog, status badge, toast, live region.
 * They wrap the existing classes in globals.css (.field, .list li, .dialog, .pill, .notice), so pages
 * can move over one at a time. They live here rather than in packages/ui because only the apps have
 * React; the tokens they use do come from packages/ui.
 *
 * Accessibility rules they enforce:
 *  - Messages are spoken through ONE pair of live regions that exist from page load. A role="status"
 *    element inserted together with its text is often not read out; a region that is already there is.
 *  - A dialog is modal for real: the page behind is inert, Tab stays inside, Escape closes it and focus
 *    goes back to whatever opened it.
 *  - A field's hint and error are tied to its input, and an error marks the input invalid.
 *  - Status is never colour alone: badges and notices always carry text.
 */

import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type ReactElement, type ReactNode,
} from "react";

export type Tone = "ok" | "warn" | "block" | "neutral";
type Politeness = "polite" | "assertive";

// ---------------------------------------------------------------- live region + toasts

interface Toast { id: number; text: string; tone: Tone }
interface Ui {
  announce: (text: string, politeness?: Politeness) => void;
  toast: (text: string, tone?: Tone) => void;
}
const UiContext = createContext<Ui | null>(null);

const TOAST_MS = 6000;

/** Mount once (root layout). Holds the two live regions and the toast stack. */
export function UiProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const announce = useCallback((text: string, politeness: Politeness = "polite") => {
    const set = politeness === "assertive" ? setAssertive : setPolite;
    // Clear first, then set on the next frame: the same message twice in a row is read twice.
    set("");
    requestAnimationFrame(() => set(text));
  }, []);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const toast = useCallback((text: string, tone: Tone = "ok") => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    announce(text, tone === "block" ? "assertive" : "polite");
    // Problems stay until dismissed; confirmations go away on their own.
    if (tone !== "block") setTimeout(() => dismiss(id), TOAST_MS);
  }, [announce, dismiss]);

  const value = useMemo(() => ({ announce, toast }), [announce, toast]);
  return (
    <UiContext.Provider value={value}>
      {children}
      <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="live-polite">{polite}</div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true" data-testid="live-assertive">{assertive}</div>
      {/* Toasts are announced through the regions above, so the visible stack itself is not live. */}
      <ul className="toasts" aria-label="Messages">
        {toasts.map((t) => (
          <li key={t.id} className={`toast notice ${t.tone}`}>
            <span>{t.text}</span>
            <button type="button" className="toast-close" aria-label="Dismiss message" onClick={() => dismiss(t.id)}>×</button>
          </li>
        ))}
      </ul>
    </UiContext.Provider>
  );
}

const NO_UI: Ui = { announce: () => undefined, toast: () => undefined };

/** Speak a message without showing it (e.g. "3 results"). */
export function useAnnounce() { return (useContext(UiContext) ?? NO_UI).announce; }
/** Show a short message in the corner and speak it. Use for confirmations; keep errors next to their cause. */
export function useToast() { return (useContext(UiContext) ?? NO_UI).toast; }

// ---------------------------------------------------------------- notice

/**
 * An in-page message (the existing .notice styles), spoken when it appears or its text changes:
 * "block" assertively, the rest politely. Outside a UiProvider it falls back to role alert/status.
 */
export function Notice({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  const ui = useContext(UiContext);
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef("");
  useEffect(() => {
    const text = ref.current?.textContent?.trim() ?? "";
    if (!ui || !text || text === last.current) return;
    last.current = text;
    ui.announce(text, tone === "block" ? "assertive" : "polite");
  });
  const role = ui ? undefined : tone === "block" ? "alert" : "status";
  return <div ref={ref} role={role} className={`notice ${tone}${className ? ` ${className}` : ""}`}>{children}</div>;
}

// ---------------------------------------------------------------- status badge

/** A short status label (the existing .pill styles). The text carries the meaning; colour only repeats it. */
export function StatusBadge({ tone, children, title }: { tone: Tone; children: ReactNode; title?: string }) {
  return <span className={`pill ${tone}`} title={title}>{children}</span>;
}

// ---------------------------------------------------------------- field

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

/**
 * Label + control + optional hint and error, wired together:
 *   <Field label="Cash received" hint="Leave empty for exact cash" error={err}>
 *     {(p) => <input {...p} value={v} onChange={...} />}
 *   </Field>
 */
export function Field({ label, hint, error, className, id: given, children }: {
  label: ReactNode; hint?: ReactNode; error?: ReactNode | null; className?: string; id?: string;
  children: (props: FieldControlProps) => ReactElement;
}) {
  const auto = useId();
  const id = given ?? `f${auto.replace(/:/g, "")}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const props: FieldControlProps = { id };
  if (describedBy) props["aria-describedby"] = describedBy;
  if (error) props["aria-invalid"] = true;
  return (
    <div className={`field${className ? ` ${className}` : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children(props)}
      {hint && <span id={hintId} className="muted small">{hint}</span>}
      {/* Spoken when the user reaches the field (aria-describedby); not as a live alert. */}
      {error && <span id={errorId} className="field-error">{error}</span>}
    </div>
  );
}

// ---------------------------------------------------------------- row

/**
 * A list row: title line, optional meta line, optional actions and extra content.
 * Use inside <ul className="list">.
 */
export function Row({ title, meta, actions, children, className }: {
  title: ReactNode; meta?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <li className={`stack${className ? ` ${className}` : ""}`}>
      <span className="row-title">{title}</span>
      {meta && <span className="muted small">{meta}</span>}
      {children}
      {actions && <span className="actions">{actions}</span>}
    </li>
  );
}

// ---------------------------------------------------------------- dialog

const FOCUSABLE = "input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])";

/**
 * Modal dialog on the native <dialog> element (showModal): the page behind is inert, Tab stays
 * inside, Escape closes it. Focus goes to the first [data-autofocus] element (else the first control)
 * and returns to whatever had focus before it opened, or to `returnFocus()` when given (e.g. the
 * counter's search box, so the next scan lands there even if the opening button is now disabled).
 */
export function Dialog({ open, title, onClose, children, actions, describedBy, returnFocus }: {
  open: boolean; title: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode; describedBy?: string;
  returnFocus?: () => HTMLElement | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = `${useId().replace(/:/g, "")}-title`;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const returnRef = useRef(returnFocus);
  returnRef.current = returnFocus;

  useEffect(() => {
    const d = ref.current;
    if (!d || !open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!d.open) d.showModal();
    // React's autoFocus fires before showModal(), while the dialog is still closed, so it does nothing:
    // mark the control with data-autofocus instead.
    const first = d.querySelector<HTMLElement>("[data-autofocus], [autofocus]") ?? d.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    // Escape: keep React as the source of truth instead of letting the browser close it.
    const onCancel = (e: Event) => { e.preventDefault(); onCloseRef.current(); };
    // showModal() makes the page inert, but Tab past the last control still leaves the page for the
    // browser's own UI, where a scanner's keystrokes are lost. Wrap around inside the dialog instead.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = [...d.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => {
        if (el.offsetParent === null && el !== document.activeElement) return false;  // hidden
        // Tab stops only on the selected radio of a group (or the first, when none is selected).
        if (el instanceof HTMLInputElement && el.type === "radio" && el.name) {
          const group = [...d.querySelectorAll<HTMLInputElement>(`input[type='radio'][name='${CSS.escape(el.name)}']`)];
          return el.checked || (!group.some((r) => r.checked) && group[0] === el);
        }
        return true;
      });
      if (items.length === 0) return;
      const firstEl = items[0]!, lastEl = items[items.length - 1]!;
      if (e.shiftKey && (document.activeElement === firstEl || !d.contains(document.activeElement))) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && (document.activeElement === lastEl || !d.contains(document.activeElement))) { e.preventDefault(); firstEl.focus(); }
    };
    d.addEventListener("cancel", onCancel);
    d.addEventListener("keydown", onKey);
    return () => {
      d.removeEventListener("cancel", onCancel);
      d.removeEventListener("keydown", onKey);
      if (d.open) d.close();
      const target = returnRef.current?.() ?? opener;
      if (target?.isConnected) target.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <dialog ref={ref} className="dialog" aria-labelledby={titleId} aria-describedby={describedBy}>
      <h2 id={titleId}>{title}</h2>
      {children}
      {actions && <div className="dialog-actions">{actions}</div>}
    </dialog>
  );
}
