import { useEffect, useState, type FormEvent } from 'react';
import { FiDownload, FiEdit3, FiKey, FiPrinter, FiZap } from 'react-icons/fi';
import { isHeadquarters } from '@/lib/minutes/permissions';
import { DESCRIPTION_LIMIT, PRINT_COLOR_IDS, PRINT_COLORS, printColorOf, type PrintColor } from '@/lib/minutes/printColors';
import { exportFileName, exportReadme, placeOf, recordFolder, recordMarkdown } from '@/lib/minutes/exportContent';
import { crc32, safeName, ZipWriter } from '@/lib/minutes/zip';
import { loadDemoFile } from '@/lib/minutes/demoFiles';
import type { DemoAttachment } from '@/lib/minutes/demo';
import type { MinutesRecord } from '@/lib/minutes/types';
import type { ViewContext } from './context';
import { request, useConfirm } from './shared';

export interface DemoExportData {
  votes: unknown[];
  goals: unknown[];
  quotes: unknown[];
  attachments: DemoAttachment[];
}

/** Workspace details, print colour, export and ownership: the settings only headquarters or the owner change. */
export default function WorkspaceSettings({ ctx, records, demoData }: { ctx: ViewContext; records: MinutesRecord[]; demoData?: DemoExportData }) {
  const { workspace, member, demo, identity, run, notify, updateWorkspace, busy } = ctx;
  const confirm = useConfirm();
  const headquarters = !!member && isHeadquarters(member);
  const owner = member?.role === 'owner';
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description || '');
  const [color, setColor] = useState<PrintColor>(workspace.printColor || 'purple');
  const [heir, setHeir] = useState('');
  const [typed, setTyped] = useState('');
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    setName(workspace.name);
    setDescription(workspace.description || '');
    setColor(workspace.printColor || 'purple');
    setHeir('');
    setTyped('');
  }, [workspace.id, workspace.name, workspace.description, workspace.printColor]);
  if (!headquarters) return null;
  const others = workspace.members.filter((person) => person.userId !== identity.id);
  const changed = name.trim() !== workspace.name || description.trim() !== (workspace.description || '') || color !== (workspace.printColor || 'purple');

  async function saveDetails(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const changes = { name: name.trim(), description: description.replace(/\s+/g, ' ').trim(), printColor: color };
      if (!demo) await request('workspaces', 'PATCH', { workspaceId: workspace.id, ...changes });
      updateWorkspace((space) => ({ ...space, ...changes }));
      notify('Workspace details saved.');
    });
  }
  async function transfer(event: FormEvent) {
    event.preventDefault();
    const person = others.find((entry) => entry.userId === heir);
    if (!person || typed !== workspace.name) return;
    const ok = await confirm({
      title: `Hand ${workspace.name} to ${person.name}?`,
      message: `${person.name} becomes the owner. You stay on as a headquarters administrator, and only the new owner can hand it back.`,
      confirmLabel: 'Hand over ownership',
      danger: true,
    });
    if (!ok) return;
    await run(async () => {
      if (!demo) await request('workspaces', 'PATCH', { workspaceId: workspace.id, action: 'transfer', toUserId: person.userId, confirmName: typed });
      updateWorkspace((space) => ({
        ...space,
        members: space.members.map((entry) =>
          entry.userId === identity.id ? { ...entry, role: 'head_admin' } : entry.userId === person.userId ? { ...entry, role: 'owner' } : entry
        ),
      }));
      notify(`${person.name} now owns ${workspace.name}.`);
      setHeir('');
      setTyped('');
    });
  }
  async function setAiDrafting(on: boolean) {
    if (on) {
      const ok = await confirm({
        title: `Turn on AI drafting for ${workspace.name}?`,
        message: (
          <>
            People who write records get a <strong>Draft from rough notes</strong> box. When someone presses it, the notes they pasted are sent to
            Claude, an AI model by Anthropic, which suggests the fields. Nothing else in the workspace is sent, and nothing is sent until someone
            presses the button. Drafts fill only empty fields and are checked by a person before saving.
          </>
        ),
        confirmLabel: 'Turn on AI drafting',
      });
      if (!ok) return;
    }
    await run(async () => {
      if (!demo) await request('workspaces', 'PATCH', { workspaceId: workspace.id, action: 'ai', aiDrafting: on });
      updateWorkspace((space) => ({ ...space, aiDrafting: on }));
      notify(on ? 'AI drafting is on. Writers will see "Draft from rough notes" in new records.' : 'AI drafting is off.');
    });
  }
  async function exportAll() {
    const ok = await confirm({
      title: `Download everything in ${workspace.name}?`,
      message: 'The file includes every record (private drafts too), attached files, votes, comments and the activity log. Keep it somewhere safe.',
      confirmLabel: 'Download export',
    });
    if (!ok) return;
    if (!demo) {
      // The browser downloads the archive as the server builds it.
      window.location.href = `/api/minutes/export?workspaceId=${encodeURIComponent(workspace.id)}`;
      notify('Your export is downloading. Large workspaces take a minute.');
      return;
    }
    setExporting(true);
    try {
      const parts: Uint8Array[] = [];
      const zip = new ZipWriter((chunk) => {
        parts.push(chunk.slice());
      });
      const at = new Date().toISOString();
      const own = records.filter((record) => record.workspaceId === workspace.id);
      const files = (demoData?.attachments || []).filter((file) => file.workspaceId === workspace.id);
      await zip.addText('README.txt', exportReadme({ workspace, byName: identity.name, at, demo: true,
        counts: { Records: own.length, Files: files.length, Votes: demoData?.votes.length || 0, Goals: demoData?.goals.length || 0 } }));
      await zip.addJson('workspace.json', workspace);
      for (const record of own) await zip.addText(`records/${recordFolder(record)}.md`, recordMarkdown(record, placeOf(record, workspace)));
      await zip.addJson('data/records.json', own);
      await zip.addJson('data/votes.json', demoData?.votes || []);
      await zip.addJson('data/goals.json', demoData?.goals || []);
      await zip.addJson('data/quotes.json', demoData?.quotes || []);
      await zip.addJson('data/attachments.json', files);
      for (const file of files) {
        const blob = file.src ? await fetch(file.src).then((response) => (response.ok ? response.blob() : undefined)).catch(() => undefined) : await loadDemoFile(file.id);
        if (!blob) continue;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const record = own.find((entry) => entry.id === file.recordId);
        await zip.addStream(`files/${record ? recordFolder(record) : 'Unfiled'}/${safeName(file.filename)}`, bytes.length, crc32(bytes), [bytes]);
      }
      await zip.finish();
      const url = URL.createObjectURL(new Blob(parts as BlobPart[], { type: 'application/zip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFileName(workspace, at);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      notify('Export downloaded.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The export could not be made.');
    } finally {
      setExporting(false);
    }
  }

  const accent = printColorOf(color);
  return (
    <div className="mn-settings-grid mn-workspace-settings">
      <form className="mn-panel mn-settings-card" onSubmit={saveDetails}>
        <span className="mn-stat-icon mn-purple">
          <FiEdit3 />
        </span>
        <h2>Workspace details</h2>
        <p>What members see at the top of the workspace, and how printed records look.</p>
        <label className="mn-settings-field">
          Name
          <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="mn-settings-field">
          <span>
            Description <small>{description.length}/{DESCRIPTION_LIMIT}</small>
          </span>
          <textarea rows={3} maxLength={DESCRIPTION_LIMIT} value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="What this workspace is for, in a sentence or two" />
        </label>
        <fieldset className="mn-print-colors">
          <legend>
            <FiPrinter /> Colour on printed records and PDFs
          </legend>
          <div role="radiogroup" aria-label="Print colour">
            {PRINT_COLOR_IDS.map((id) => (
              <button
                type="button"
                key={id}
                role="radio"
                aria-checked={color === id}
                className={color === id ? 'mn-selected' : ''}
                onClick={() => setColor(id)}
                title={PRINT_COLORS[id].label}
              >
                <i style={{ background: PRINT_COLORS[id].accent }} />
                {PRINT_COLORS[id].label}
              </button>
            ))}
          </div>
          <div className="mn-print-sample" aria-hidden="true" style={{ borderTopColor: accent.accent }}>
            <span style={{ background: accent.accent }}>{workspace.name.slice(0, 2).toUpperCase()}</span>
            <strong style={{ color: accent.accent }}>{name || workspace.name}</strong>
            <small style={{ background: accent.tint, color: accent.accent }}>Approved</small>
          </div>
        </fieldset>
        <button className="mn-button mn-primary" disabled={busy || !changed || !name.trim()}>
          Save details
        </button>
      </form>
      <div className="mn-settings-stack">
        <section className="mn-panel mn-settings-card">
          <span className="mn-stat-icon mn-blue">
            <FiDownload />
          </span>
          <h2>Export the workspace</h2>
          <p>
            One ZIP file with every record as readable text, the photos, videos and documents attached to them, and the same data as JSON for moving
            to another system.
          </p>
          <button className="mn-button mn-secondary" onClick={exportAll} disabled={exporting}>
            <FiDownload /> {exporting ? 'Preparing…' : 'Download everything'}
          </button>
        </section>
        {owner && (
          <section className="mn-panel mn-settings-card">
            <span className="mn-stat-icon mn-purple">
              <FiZap />
            </span>
            <h2>Draft from notes with AI</h2>
            <p>
              Optional. Writers paste rough notes and Claude suggests the title, attendees, decisions and action items. Off unless you turn it on.
              {demo ? ' In the demo, drafting is a simple offline reading of the notes.' : ''}
            </p>
            <label className="mn-switch-row">
              <span>
                <strong>{workspace.aiDrafting ? 'On for this workspace' : 'Off'}</strong>
                <small>Only notes someone chooses to draft are sent, only when they press the button.</small>
              </span>
              <span className="mn-switch">
                <input type="checkbox" role="switch" checked={!!workspace.aiDrafting} disabled={busy} onChange={(event) => setAiDrafting(event.target.checked)} />
                <i aria-hidden="true" />
              </span>
            </label>
          </section>
        )}
        {owner && workspace.kind !== 'personal' && (
          <form className="mn-panel mn-settings-card mn-danger-card" onSubmit={transfer}>
            <span className="mn-stat-icon mn-amber">
              <FiKey />
            </span>
            <h2>Hand over ownership</h2>
            <p>For when someone else takes charge. You stay on as a headquarters administrator.</p>
            <label className="mn-settings-field">
              New owner
              <select value={heir} onChange={(e) => setHeir(e.target.value)}>
                <option value="">Choose a member</option>
                {others.map((person) => (
                  <option key={person.userId} value={person.userId}>
                    {person.name || person.email}
                  </option>
                ))}
              </select>
            </label>
            {heir && (
              <label className="mn-settings-field">
                <span>
                  Type <strong>{workspace.name}</strong> to confirm
                </span>
                <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
              </label>
            )}
            <button className="mn-button mn-danger" disabled={busy || !heir || typed !== workspace.name}>
              Hand over ownership
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
