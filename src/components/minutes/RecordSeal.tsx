import { useEffect, useMemo, useState } from 'react';
import { encodeQr, qrPath } from '@/lib/minutes/qr';
import { canonicalRecord, formatFingerprint } from '@/lib/minutes/sealCanonical';
import type { MinutesRecord } from '@/lib/minutes/types';

interface Seal {
  url: string;
  fingerprint: string;
  demo: boolean;
}
async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The QR code and fingerprint printed on an approved record, so anyone holding a copy can verify it. */
export default function RecordSeal({ record, demo }: { record: MinutesRecord; demo: boolean }) {
  const [seal, setSeal] = useState<Seal | null>(null);
  const approval = useMemo(() => [...record.history].reverse().find((event) => event.action === 'approve'), [record.history]);
  const approved = record.approval === 'approved' && !!approval;
  useEffect(() => {
    setSeal(null);
    if (!approved || !approval) return;
    let active = true;
    if (demo) {
      // The demo has no server key, but its fingerprint is computed exactly as a real one is.
      if (!crypto?.subtle) return;
      sha256(canonicalRecord({ ...approval.content, id: record.id, workspaceId: record.workspaceId }, approval.at))
        .then((fingerprint) => active && setSeal({ fingerprint, url: `${window.location.origin}/verify/demo`, demo: true }))
        .catch(() => {});
    } else {
      fetch(`/api/minutes/seal?workspaceId=${encodeURIComponent(record.workspaceId)}&recordId=${encodeURIComponent(record.id)}`)
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => active && data && setSeal({ fingerprint: data.fingerprint, url: data.url, demo: false }))
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [approved, approval, demo, record.id, record.workspaceId]);
  const qr = useMemo(() => {
    if (!seal) return null;
    try {
      return qrPath(encodeQr(seal.url));
    } catch {
      return null;
    }
  }, [seal]);
  if (!seal) return null;
  return (
    <div className="mn-print-seal">
      {qr && (
        <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="QR code to verify this record" shapeRendering="crispEdges">
          <rect width={qr.size} height={qr.size} fill="#fff" />
          <path d={qr.path} fill="#000" />
        </svg>
      )}
      <div>
        <strong>{seal.demo ? 'Sample verification seal' : 'Verify this record'}</strong>
        <span>
          Scan the code or visit the address below to confirm this copy was approved in Minutes and is still the current version.
        </span>
        <code className="mn-print-seal-url">{seal.url}</code>
        <span className="mn-print-seal-fingerprint">
          Fingerprint <b>{formatFingerprint(seal.fingerprint)}</b>
        </span>
      </div>
    </div>
  );
}
