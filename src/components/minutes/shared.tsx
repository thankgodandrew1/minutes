// Helpers and the dialog shell shared by the Minutes views.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { FiX } from 'react-icons/fi';

export function formatDate(value: string, long = false) {
  return value
    ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: long ? 'long' : 'short',
        ...(long ? { year: 'numeric' } : {}),
      })
    : 'Not set';
}
export function initials(value: string) {
  return value
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}
export function fileSize(bytes: number) {
  return bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
export type UploadedAttachment = {
  id: string;
  filename: string;
  mime: string;
  size: number;
  shareInMemories: boolean;
};
/** XMLHttpRequest reports upload progress, which fetch cannot; large videos take a while. */
export function uploadWithProgress(
  url: string,
  form: FormData,
  onProgress: (fraction: number) => void
) {
  return new Promise<{
    status: number;
    data: { error?: string; attachment?: UploadedAttachment } | null;
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => resolve({ status: xhr.status, data: xhr.response });
    xhr.onerror = () =>
      reject(
        new Error('The upload stopped. Check your connection and try again.')
      );
    xhr.send(form);
  });
}
export class RequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function request(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(`/api/minutes/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw new RequestError(
      data.error || 'Something went wrong. Please try again.',
      response.status
    );
  return data;
}
// Open dialogs, newest last: only the top one answers Escape and keeps focus.
const openDialogs: object[] = [];
export function Dialog({
  title,
  children,
  onClose,
  wide = false,
  small = false,
  eyebrow = 'MINUTES WORKSPACE',
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  small?: boolean;
  eyebrow?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The latest onClose, so a parent re-rendering with a new function never re-runs the setup below
  // (which would move focus away from whatever the person is using inside the dialog).
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const token = {};
    openDialogs.push(token);
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    function keyboard(event: KeyboardEvent) {
      if (openDialogs.at(-1) !== token) return;
      if (event.key === 'Escape') close.current();
      if (event.key === 'Tab') {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'
        );
        if (!nodes?.length) {
          event.preventDefault();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === ref.current)
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', keyboard);
    return () => {
      openDialogs.splice(openDialogs.indexOf(token), 1);
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', keyboard);
      previous?.focus();
    };
  }, []);
  // Dialogs render at the app's root, so the styles of whatever opened them (a narrow card, a
  // centred column, full-width buttons) can never leak into the dialog.
  const client = useSyncExternalStore(noSubscription, () => true, () => false);
  const host = client ? document.querySelector('.mn-app') || document.body : null;
  const dialog = (
    <div
      className="mn-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close.current();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`mn-dialog ${wide ? 'mn-dialog-wide' : ''} ${small ? 'mn-dialog-small' : ''}`}
      >
        <div className="mn-dialog-heading">
          <div>
            <span className="mn-eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
          </div>
          <button
            className="mn-icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <FiX />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
  return host ? createPortal(dialog, host) : dialog;
}
const noSubscription = () => () => {};

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  /** Destructive or hard-to-undo actions get a red confirm button. */
  danger?: boolean;
}
type Confirm = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<Confirm | null>(null);

/** Every action asks first: `await confirm({...})` resolves true only when the person confirms. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [asking, setAsking] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const confirm = useCallback<Confirm>(
    (options) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setAsking(options);
      }),
    []
  );
  const answer = useCallback((ok: boolean) => {
    const resolve = resolver.current;
    resolver.current = null;
    setAsking(null);
    resolve?.(ok);
  }, []);
  const cancel = useCallback(() => answer(false), [answer]);
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {asking && (
        // Rendered beside the app, so it brings the app's colours and type with it.
        <div className="mn-app mn-layer">
          <Dialog
            title={asking.title}
            onClose={cancel}
            small
            eyebrow="PLEASE CONFIRM"
          >
            <div className="mn-confirm">
              {asking.message && (
                <div className="mn-confirm-message">{asking.message}</div>
              )}
              <div className="mn-dialog-footer">
                <button
                  type="button"
                  className="mn-button mn-secondary"
                  onClick={cancel}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`mn-button ${asking.danger ? 'mn-danger' : 'mn-primary'}`}
                  onClick={() => answer(true)}
                >
                  {asking.confirmLabel || 'Continue'}
                </button>
              </div>
            </div>
          </Dialog>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  return (
    confirm || ((options) => Promise.resolve(window.confirm(options.title)))
  );
}
