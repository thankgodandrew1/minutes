import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { sealPublicKey, sealSigningKey } from '@/lib/minutes/seal';

type Props = { spki: string | null; fingerprint: string | null };

export default function SealKeyPage({ spki, fingerprint }: Props) {
  const [code, setCode] = useState('');
  const [digest, setDigest] = useState('');
  const [result, setResult] = useState('');
  async function check() {
    try {
      if (!spki || !crypto.subtle) throw new Error('A public key or secure browser context is unavailable.');
      const input = code.trim();
      const seal = input.includes('/verify/') ? decodeURIComponent(new URL(input).pathname.split('/verify/')[1] || '') : input;
      const parts = seal.split('.');
      const printedDigest = digest.replace(/\s/g, '').toLowerCase();
      if (parts.length !== 4 || parts[0] !== 'v2' || !/^[0-9a-f]{64}$/.test(printedDigest)) throw new Error('Enter a v2 seal code and its full fingerprint.');
      const bytes = Uint8Array.from(atob(spki), (char) => char.charCodeAt(0));
      const key = await crypto.subtle.importKey('spki', bytes, { name: 'Ed25519' }, false, ['verify']);
      const signature = Uint8Array.from(atob(parts[3].replace(/-/g, '+').replace(/_/g, '/') + '=='), (char) => char.charCodeAt(0));
      const payload = new TextEncoder().encode(`minutes-seal-v2|${parts[1]}|${parts[2]}|${printedDigest}`);
      const valid = await crypto.subtle.verify('Ed25519', key, signature, payload);
      setResult(valid ? 'Signature valid for this record ID, approval time and fingerprint. Check the printed text against the fingerprint separately.' : 'Signature invalid. Do not rely on this copy.');
    } catch (error) { setResult(error instanceof Error ? error.message : 'Verification failed.'); }
  }
  return <div className="mn-app mn-public-page mn-verify-page">
    <Head><title>Minutes public seal key</title><meta name="robots" content="noindex" /></Head>
    <header><Link href="/" className="mn-brand">minutes.</Link><span>Public seal key</span></header>
    <article className="mn-public-document mn-verify-card">
      <h1>Verify a Minutes seal offline</h1>
      <p>Save this page while online. The public key lets this browser check Ed25519 signatures without contacting Minutes. A valid signature proves that the seal code and fingerprint were issued with the matching private key. It does not prove that the record is still current.</p>
      {spki ? <>
        <p><strong>Public key fingerprint</strong><br /><code>{fingerprint}</code></p>
        <details><summary>Public key (SPKI, Base64)</summary><pre style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{spki}</pre></details>
        <label>Seal code or printed verification address<input value={code} onChange={(event) => setCode(event.target.value)} placeholder="v2.record-id.time.signature" /></label>
        <label>Printed fingerprint<input value={digest} onChange={(event) => setDigest(event.target.value)} placeholder="64 hexadecimal characters" /></label>
        <button className="mn-button mn-primary" onClick={check}>Verify signature</button>
        {result && <p role="status">{result}</p>}
      </> : <p>Public seal key is not configured.</p>}
      <p>For live status, open the verification address printed on the record while online.</p>
    </article>
  </div>;
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ res }) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  const key = sealSigningKey();
  const publicKey = key ? sealPublicKey(key) : null;
  return { props: { spki: publicKey?.spki || null, fingerprint: publicKey?.fingerprint || null } };
};
