import { useState } from 'react';
import { FiArrowRight, FiFilm, FiHeart, FiImage, FiPlay } from 'react-icons/fi';
import { Dialog, formatDate } from './shared';
import { Media } from './media';

export interface MemoryItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  recordId: string;
  recordTitle: string;
  recordDate: string;
  filename: string;
  mime: string;
  caption?: string;
  src?: string;
}
type Kind = 'all' | 'photos' | 'videos';

export default function MemoriesView({
  demo,
  items,
  loading,
  onOpenRecord,
}: {
  demo: boolean;
  items: MemoryItem[];
  loading: boolean;
  onOpenRecord: (workspaceId: string, recordId: string) => void;
}) {
  const [kind, setKind] = useState<Kind>('all');
  const [space, setSpace] = useState('all');
  const [open, setOpen] = useState<MemoryItem | null>(null);
  const spaces = Array.from(
    new Map(items.map((item) => [item.workspaceId, item.workspaceName]))
  );
  const shown = items.filter(
    (item) =>
      (space === 'all' || item.workspaceId === space) &&
      (kind === 'all' ||
        (kind === 'videos'
          ? item.mime.startsWith('video/')
          : item.mime.startsWith('image/')))
  );
  const photos = items.filter((item) => item.mime.startsWith('image/')).length;

  return (
    <>
      <section className="mn-memories-hero">
        <div>
          <span className="mn-eyebrow">
            <FiHeart /> Across all your workspaces
          </span>
          <h2>Moments worth keeping.</h2>
          <p>
            Photos and videos shared from your records. You only ever see what
            you can see in the record itself — if a record is unpublished or you
            lose access, its memories leave this page too.
          </p>
        </div>
        <dl>
          <div>
            <dt>Photos</dt>
            <dd>{photos}</dd>
          </div>
          <div>
            <dt>Videos</dt>
            <dd>{items.length - photos}</dd>
          </div>
          <div>
            <dt>Workspaces</dt>
            <dd>{spaces.length}</dd>
          </div>
        </dl>
      </section>
      <div className="mn-memory-filters">
        <div className="mn-tabs" role="tablist" aria-label="Media type">
          {(['all', 'photos', 'videos'] as Kind[]).map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={kind === value}
              className={kind === value ? 'mn-active' : ''}
              onClick={() => setKind(value)}
            >
              {value === 'photos' ? (
                <FiImage />
              ) : value === 'videos' ? (
                <FiFilm />
              ) : null}
              {value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </div>
        {spaces.length > 1 && (
          <div className="mn-chip-row" aria-label="Workspace">
            <button
              className={space === 'all' ? 'mn-selected' : ''}
              onClick={() => setSpace('all')}
            >
              Everywhere
            </button>
            {spaces.map(([id, name]) => (
              <button
                key={id}
                className={space === id ? 'mn-selected' : ''}
                onClick={() => setSpace(id)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
      {loading ? (
        <div className="mn-empty mn-loading">
          <span className="mn-loading-spinner" />
          <p>Gathering your memories…</p>
        </div>
      ) : shown.length ? (
        <div className="mn-memory-wall">
          {shown.map((item) => (
            <button
              key={item.id}
              className="mn-memory-tile"
              onClick={() => setOpen(item)}
            >
              <Media item={item} demo={demo} />
              {item.mime.startsWith('video/') && (
                <span className="mn-play-badge">
                  <FiPlay />
                </span>
              )}
              <span className="mn-memory-caption">
                <strong>{item.caption || item.recordTitle}</strong>
                <small>
                  {item.workspaceName} · {formatDate(item.recordDate)}
                </small>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mn-panel mn-empty">
          <FiHeart />
          <h3>No memories here yet</h3>
          <p>
            When you attach a photo or video to a record, tick “Share to
            Memories” and it will appear here for everyone who can read that
            record.
          </p>
        </div>
      )}
      {open && (
        <Dialog
          title={open.caption || open.recordTitle}
          onClose={() => setOpen(null)}
          wide
        >
          <div className="mn-memory-lightbox">
            <Media item={open} demo={demo} controls />
            <div className="mn-memory-lightbox-meta">
              <span>
                <strong>{open.recordTitle}</strong>
                <small>
                  {open.workspaceName} · {formatDate(open.recordDate, true)} ·{' '}
                  {open.filename}
                </small>
              </span>
              <button
                className="mn-button mn-primary"
                onClick={() => {
                  setOpen(null);
                  onOpenRecord(open.workspaceId, open.recordId);
                }}
              >
                Open record <FiArrowRight />
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
