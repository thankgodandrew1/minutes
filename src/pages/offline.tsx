import { useEffect, useState, type FormEvent } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import RecordEditor from '@/components/minutes/RecordEditor';
import { clearDraft, draftKey } from '@/lib/minutes/drafts';
import { queueRecordSave, countQueuedSaves } from '@/lib/minutes/offlineQueue';
import { canCreate } from '@/lib/minutes/permissions';
import { emptyContent, type RecordContent, type Workspace } from '@/lib/minutes/types';

type Context = { user: { id: string; name: string; email: string }; workspaces: Workspace[]; savedAt: string };
export default function OfflinePage() {
  const [context, setContext] = useState<Context | null>(null);
  const [workspaceId, setWorkspaceId] = useState('');
  const [content, setContent] = useState<RecordContent>(emptyContent);
  const [branchId, setBranchId] = useState('');
  const [subspaceId, setSubspaceId] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState('');
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('minutes-offline-context-v1') || 'null') as Context | null;
      if (saved?.user?.id && Array.isArray(saved.workspaces)) {
        setContext(saved); setWorkspaceId(saved.workspaces[0]?.id || '');
        countQueuedSaves(saved.user.id).then(setCount).catch(() => undefined);
      }
    } catch { setMessage('Saved workspace information could not be read on this device.'); }
  }, []);
  useEffect(() => {
    if (!context || !('serviceWorker' in navigator)) return;
    const received = (event: MessageEvent) => {
      if (event.data?.type === 'RECORD_SAVE_REPLAYED') {
        countQueuedSaves(context.user.id).then(setCount).catch(() => undefined);
        setMessage('An offline draft was saved to Minutes.');
      } else if (event.data?.type === 'RECORD_SAVE_REJECTED') {
        setMessage(`A queued save needs review (server response ${event.data.status}). It remains on this device.`);
      }
    };
    navigator.serviceWorker.addEventListener('message', received);
    return () => navigator.serviceWorker.removeEventListener('message', received);
  }, [context]);
  const workspace = context?.workspaces.find((item) => item.id === workspaceId);
  const member = workspace?.members.find((person) => person.userId === context?.user.id);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!context || !workspace || !member || !content.title.trim()) return;
    if (!canCreate(member, branchId || null, subspaceId || null)) { setMessage('Your saved role does not allow writing in this space.'); return; }
    if (files.length) { setMessage('Files need a connection. Remove them, then queue the text draft.'); return; }
    setBusy(true); setMessage('');
    try {
      const mutationId = crypto.randomUUID();
      await queueRecordSave({ id: mutationId, ownerId: context.user.id, method: 'POST', createdAt: new Date().toISOString(), body: {
        workspaceId, branchId: branchId || null, subspaceId: subspaceId || null, content,
        offlineOwnerId: context.user.id, offlineMutationId: mutationId, clientRecordId: crypto.randomUUID(),
      } });
      clearDraft(draftKey(context.user.id, workspaceId));
      setContent(emptyContent()); setFiles([]); setCaption(''); setFormKey((value) => value + 1);
      setCount(await countQueuedSaves(context.user.id));
      setMessage('Draft queued on this device. Minutes will send it when you reconnect and sign in as the same person.');
    } catch { setMessage('Could not keep this draft on the device. Please leave this page open and try again.'); }
    finally { setBusy(false); }
  }
  return <div className="mn-app mn-public-page mn-offline-page">
    <Head><title>Offline drafting — Minutes</title></Head>
    <header><Link href="/" className="mn-brand">minutes.</Link><span>Offline drafting</span></header>
    <main className="mn-public-document mn-offline-card">
      <h1>Write wherever you are.</h1>
      <p>This device keeps the draft until it can send it. {count > 0 ? `${count} ${count === 1 ? 'save is' : 'saves are'} queued.` : 'No saves are queued.'}</p>
      {message && <p role="status" className="mn-editor-notice">{message}</p>}
      {!context || !workspace || !member ? <p>Open Minutes while online and sign in once to prepare this device for offline drafting.</p> : <>
        <p>Writing as {context.user.name}. The saved workspace list was last refreshed {new Date(context.savedAt).toLocaleString('en-GB')}.</p>
        <label>Workspace <select value={workspaceId} onChange={(event) => { setWorkspaceId(event.target.value); setBranchId(''); setSubspaceId(''); setContent(emptyContent()); setFormKey((value) => value + 1); }}>
          {context.workspaces.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}
        </select></label>
        <RecordEditor key={`${workspaceId}:${formKey}`} content={content} setContent={setContent} editing={false} workspace={workspace} member={member}
          recordBranch={branchId} setRecordBranch={(id) => { setBranchId(id); setSubspaceId(''); }} recordSubspace={subspaceId}
          setRecordSubspace={(id) => { setSubspaceId(id); setBranchId(''); }} branchLabel={(id) => workspace.branches.find((branch) => branch.id === id)?.name || 'Branch'}
          queuedFiles={files} setQueuedFiles={setFiles} queuedCaption={caption} setQueuedCaption={setCaption} busy={busy}
          onSubmit={save} onCancel={() => { setContent(emptyContent()); setFormKey((value) => value + 1); }} draftKey={draftKey(context.user.id, workspaceId)} />
      </>}
    </main>
  </div>;
}
