// Helpers and the dialog shell shared by the Minutes views.
import { useEffect, useRef, type ReactNode } from 'react';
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
export function Dialog({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    function keyboard(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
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
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', keyboard);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="mn-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`mn-dialog ${wide ? 'mn-dialog-wide' : ''}`}
      >
        <div className="mn-dialog-heading">
          <div>
            <span className="mn-eyebrow">MINUTES WORKSPACE</span>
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
}
