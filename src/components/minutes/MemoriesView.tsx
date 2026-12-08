import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  FiArrowRight,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiEdit3,
  FiFilm,
  FiHeart,
  FiImage,
  FiLayers,
  FiPlay,
  FiSunrise,
} from 'react-icons/fi';
import { buildAlbums as groupAlbums, onThisDay, type Album as AlbumOf } from '@/lib/minutes/albums';
import type { LikeSummary } from '@/lib/minutes/favorites';
import { MAX_CAPTION } from '@/lib/minutes/favorites';
import { Dialog, fileSize, formatDate } from './shared';
import { DownloadLink, FileIcon, Media } from './media';
import LikeButton from './LikeButton';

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
  likes?: LikeSummary;
  canEditCaption?: boolean;
  createdAt?: string;
  savedAt?: string;
}
/** A PDF, text or Word file attached to the same record as an album's photos. */
export interface MemoryDocument {
  id: string;
  workspaceId: string;
  recordId: string;
  filename: string;
  mime: string;
  size: number;
  createdAt?: string;
  src?: string;
}
export interface MemoryActions {
  onOpenRecord: (workspaceId: string, recordId: string) => void;
  onToggleLike: (item: MemoryItem) => void;
  onSaveCaption: (item: MemoryItem, caption: string) => Promise<boolean>;
  busy: boolean;
}
/** Everything one record shared: its photos and videos first, then its documents. */
export type Album = AlbumOf<MemoryItem, MemoryDocument>;
type Slide =
  | { kind: 'media'; item: MemoryItem }
  | { kind: 'document'; item: MemoryDocument };
type Kind = 'all' | 'photos' | 'videos';

const untitled = (item: MemoryItem) =>
  item.mime.startsWith('video/') ? 'Untitled video' : 'Untitled photo';
const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;
const DOCUMENT_TYPES: Record<string, string> = {
  'application/pdf': 'PDF document',
  'text/plain': 'Text file',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'Word document',
};
const documentType = (mime: string) => DOCUMENT_TYPES[mime] || 'Document';

export const buildAlbums = (items: MemoryItem[], documents: MemoryDocument[] = []): Album[] =>
  groupAlbums(items, documents);
const albumLoves = (album: Album) =>
  album.media.reduce((total, item) => total + (item.likes?.count || 0), 0);
function albumSummary(album: Album) {
  const videos = album.media.filter((item) => item.mime.startsWith('video/')).length;
  const photos = album.media.length - videos;
  return [
    photos && plural(photos, 'photo'),
    videos && plural(videos, 'video'),
    album.documents.length && plural(album.documents.length, 'document'),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** One tile per album. A single photo keeps its own heart; a larger album shows its size. */
export function AlbumWall({
  albums,
  demo,
  onOpen,
  onToggleLike,
  busy,
}: {
  albums: Album[];
  demo: boolean;
  onOpen: (album: Album) => void;
  onToggleLike: (item: MemoryItem) => void;
  busy: boolean;
}) {
  return (
    <div className="mn-memory-wall">
      {albums.map((album) => {
        const cover = album.media[0];
        const count = album.media.length + album.documents.length;
        const single = count === 1;
        const loves = albumLoves(album);
        return (
          <div
            key={album.key}
            className={`mn-memory-tile ${single ? '' : 'mn-album-tile'}`}
          >
            <button
              className="mn-memory-open"
              onClick={() => onOpen(album)}
              aria-label={
                single
                  ? `Open ${cover.caption || untitled(cover)}`
                  : `Open album “${album.recordTitle}”, ${albumSummary(album)}`
              }
            >
              <Media item={cover} demo={demo} />
              {cover.mime.startsWith('video/') && (
                <span className="mn-play-badge">
                  <FiPlay />
                </span>
              )}
              {!single && (
                <span className="mn-album-count" aria-hidden="true">
                  <FiLayers /> {count}
                </span>
              )}
              <span className="mn-memory-caption">
                <strong>
                  {single ? cover.caption || album.recordTitle : album.recordTitle}
                </strong>
                <small>
                  {single
                    ? `${album.workspaceName} · ${formatDate(album.recordDate)}`
                    : `${albumSummary(album)} · ${formatDate(album.recordDate)}`}
                </small>
              </span>
            </button>
            {single ? (
              <span className="mn-memory-like">
                <LikeButton
                  likes={cover.likes}
                  onToggle={() => onToggleLike(cover)}
                  busy={busy}
                  tone="dark"
                />
              </span>
            ) : (
              loves > 0 && (
                <span
                  className="mn-album-loves"
                  title={`${plural(loves, 'like')} across this album`}
                >
                  <FiHeart /> {loves}
                </span>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The caption, hearts and record link for the photo or video on screen. */
function MediaDetails({
  item,
  demo,
  actions,
}: {
  item: MemoryItem;
  demo: boolean;
  actions: MemoryActions;
}) {
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState(item.caption || '');
  async function save(event: FormEvent) {
    event.preventDefault();
    if (await actions.onSaveCaption(item, caption)) setEditing(false);
  }
  return (
    <div className="mn-album-details">
      {editing ? (
        <form className="mn-caption-form" onSubmit={save}>
          <label>
            Caption
            <input
              autoFocus
              maxLength={MAX_CAPTION}
              value={caption}
              placeholder="Say what this moment is"
              onChange={(event) => setCaption(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="mn-button mn-secondary"
            onClick={() => {
              setEditing(false);
              setCaption(item.caption || '');
            }}
          >
            Cancel
          </button>
          <button className="mn-button mn-primary" disabled={actions.busy}>
            Save caption
          </button>
        </form>
      ) : (
        <div className="mn-album-detail-row">
          <span>
            <small>{item.filename}</small>
          </span>
          {item.canEditCaption && (
            <button
              className="mn-text-button mn-caption-edit"
              onClick={() => setEditing(true)}
            >
              <FiEdit3 /> {item.caption ? 'Edit caption' : 'Add a caption'}
            </button>
          )}
          <DownloadLink
            item={item}
            demo={demo}
            forceDownload
            className="mn-text-button"
          >
            <FiDownload /> Download
          </DownloadLink>
          <LikeButton
            likes={item.likes}
            onToggle={() => actions.onToggleLike(item)}
            busy={actions.busy}
            size="large"
          />
        </div>
      )}
    </div>
  );
}

/**
 * An album, one file at a time. Arrows, the arrow keys, a swipe or the thumbnails move between
 * its photos, videos and documents; documents can be downloaded from their slide.
 */
export function AlbumLightbox({
  album,
  demo,
  actions,
  onClose,
  startId,
}: {
  album: Album;
  demo: boolean;
  actions: MemoryActions;
  onClose: () => void;
  startId?: string;
}) {
  const slides: Slide[] = [
    ...album.media.map((item) => ({ kind: 'media' as const, item })),
    ...album.documents.map((item) => ({ kind: 'document' as const, item })),
  ];
  const [index, setIndex] = useState(() =>
    Math.max(0, slides.findIndex((slide) => slide.item.id === startId))
  );
  const position = Math.min(index, slides.length - 1);
  const slide = slides[position];
  const many = slides.length > 1;
  const touchStart = useRef<number | null>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const go = (step: number) =>
    setIndex((current) => (current + step + slides.length) % slides.length);

  useEffect(() => {
    if (!many) return;
    function keyboard(event: KeyboardEvent) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const target = event.target as HTMLElement | null;
      // Leave arrow keys to text fields and to a playing video's own seek bar.
      if (target?.closest('input, textarea, select, video, audio, [contenteditable="true"]'))
        return;
      event.preventDefault();
      setIndex((current) =>
        (current + (event.key === 'ArrowRight' ? 1 : -1) + slides.length) % slides.length
      );
    }
    document.addEventListener('keydown', keyboard);
    return () => document.removeEventListener('keydown', keyboard);
  }, [many, slides.length]);
  useEffect(() => {
    thumbs.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [position]);

  if (!slide) return null;
  const title =
    slide.kind === 'media'
      ? slide.item.caption || untitled(slide.item)
      : slide.item.filename;
  return (
    <Dialog
      title={title}
      onClose={onClose}
      wide
      eyebrow={
        many
          ? `${album.workspaceName.toUpperCase()} · ALBUM`
          : album.workspaceName.toUpperCase()
      }
    >
      <div className="mn-memory-lightbox mn-album-lightbox">
        <div
          className={`mn-album-stage ${slide.kind === 'document' ? 'mn-album-stage-document' : ''}`}
          onTouchStart={(event) => {
            touchStart.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            const end = event.changedTouches[0]?.clientX;
            touchStart.current = null;
            if (!many || start === null || end === undefined) return;
            if (Math.abs(end - start) > 50) go(end < start ? 1 : -1);
          }}
        >
          {slide.kind === 'media' ? (
            <Media key={slide.item.id} item={slide.item} demo={demo} controls />
          ) : (
            <div className="mn-album-document" key={slide.item.id}>
              <span className="mn-album-document-icon">
                <FileIcon mime={slide.item.mime} />
              </span>
              <strong>{slide.item.filename}</strong>
              <small>
                {documentType(slide.item.mime)} · {fileSize(slide.item.size)}
              </small>
              <DownloadLink
                item={slide.item}
                demo={demo}
                forceDownload
                className="mn-button mn-primary"
              >
                <FiDownload /> Download
              </DownloadLink>
            </div>
          )}
          {many && (
            <>
              <button
                className="mn-album-arrow mn-album-prev"
                onClick={() => go(-1)}
                aria-label="Previous"
              >
                <FiChevronLeft />
              </button>
              <button
                className="mn-album-arrow mn-album-next"
                onClick={() => go(1)}
                aria-label="Next"
              >
                <FiChevronRight />
              </button>
              <span className="mn-album-counter" aria-live="polite">
                {position + 1} / {slides.length}
              </span>
            </>
          )}
        </div>
        {slide.kind === 'media' && (
          <MediaDetails
            key={slide.item.id}
            item={slide.item}
            demo={demo}
            actions={actions}
          />
        )}
        {many && (
          <div className="mn-album-thumbs" ref={thumbs} aria-label="Album contents">
            {slides.map((entry, number) => (
              <button
                key={entry.item.id}
                aria-current={number === position}
                aria-label={
                  entry.kind === 'media'
                    ? `${number + 1}: ${entry.item.caption || untitled(entry.item)}`
                    : `${number + 1}: ${entry.item.filename}`
                }
                onClick={() => setIndex(number)}
              >
                {entry.kind === 'media' ? (
                  <>
                    <Media item={entry.item} demo={demo} />
                    {entry.item.mime.startsWith('video/') && (
                      <span className="mn-album-thumb-play">
                        <FiPlay />
                      </span>
                    )}
                  </>
                ) : (
                  <span className="mn-album-thumb-doc">
                    <FileIcon mime={entry.item.mime} />
                    <small>
                      {entry.item.filename.split('.').pop()?.toUpperCase().slice(0, 4)}
                    </small>
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        <div className="mn-memory-lightbox-meta">
          <span>
            <strong>{album.recordTitle}</strong>
            <small>
              {formatDate(album.recordDate, true)}
              {many ? ` · ${albumSummary(album)}` : ''}
            </small>
          </span>
          <button
            className="mn-button mn-primary"
            onClick={() => {
              onClose();
              actions.onOpenRecord(album.workspaceId, album.recordId);
            }}
          >
            Open record <FiArrowRight />
          </button>
        </div>
      </div>
    </Dialog>
  );
}

export default function MemoriesView({
  demo,
  items,
  documents,
  loading,
  actions,
}: {
  demo: boolean;
  items: MemoryItem[];
  documents: MemoryDocument[];
  loading: boolean;
  actions: MemoryActions;
}) {
  const [kind, setKind] = useState<Kind>('all');
  const [space, setSpace] = useState('all');
  const [order, setOrder] = useState<'newest' | 'loved'>('newest');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const spaces = Array.from(
    new Map(items.map((item) => [item.workspaceId, item.workspaceName]))
  );
  // A photo or video filter narrows each album to that kind; documents stay with "All".
  const albums = buildAlbums(
    items.filter(
      (item) =>
        (space === 'all' || item.workspaceId === space) &&
        (kind === 'all' ||
          (kind === 'videos'
            ? item.mime.startsWith('video/')
            : item.mime.startsWith('image/')))
    ),
    kind === 'all' ? documents : []
  ).sort((a, b) =>
    order === 'loved'
      ? albumLoves(b) - albumLoves(a)
      : b.recordDate.localeCompare(a.recordDate)
  );
  // Every album, whatever the filters, for "On this day" and for opening one from there.
  const everything = buildAlbums(items, documents);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
  const remembered = onThisDay(everything, today).slice(0, 4);
  const open = albums.find((album) => album.key === openKey) || everything.find((album) => album.key === openKey);
  const photos = items.filter((item) => item.mime.startsWith('image/')).length;
  const albumCount = new Set(
    items.map((item) => `${item.workspaceId}:${item.recordId}`)
  ).size;
  const loved = items.filter((item) => item.likes?.liked).length;

  return (
    <>
      <section className="mn-memories-hero">
        <div>
          <span className="mn-eyebrow">
            <FiHeart /> Across all your workspaces
          </span>
          <h2>Moments worth keeping.</h2>
          <p>
            Photos and videos shared from your records, gathered into one album
            per record with its documents. You only ever see what you can see in
            the record itself — if a record is unpublished or you lose access,
            its memories leave this page too.
          </p>
        </div>
        <dl>
          <div>
            <dt>Albums</dt>
            <dd>{albumCount}</dd>
          </div>
          <div>
            <dt>Photos</dt>
            <dd>{photos}</dd>
          </div>
          <div>
            <dt>Videos</dt>
            <dd>{items.length - photos}</dd>
          </div>
          <div>
            <dt>Your favorites</dt>
            <dd>{loved}</dd>
          </div>
        </dl>
      </section>
      {!loading && remembered.length > 0 && (
        <section className="mn-onthisday" aria-labelledby="on-this-day">
          <header>
            <FiSunrise />
            <span>
              <strong id="on-this-day">{remembered.some((entry) => entry.distance === 0) ? 'On this day' : 'This week, in years past'}</strong>
              <small>Moments recorded around today’s date in earlier years.</small>
            </span>
          </header>
          <div className="mn-onthisday-list">
            {remembered.map(({ album, distance, yearsAgo }) => (
              <button key={album.key} onClick={() => setOpenKey(album.key)}>
                <Media item={album.media[0]} demo={demo} />
                <span>
                  <small>
                    {yearsAgo} {yearsAgo === 1 ? 'year' : 'years'} ago{distance === 0 ? ' today' : ''}
                  </small>
                  <strong>{album.recordTitle}</strong>
                  <em>
                    {album.workspaceName} · {formatDate(album.recordDate, true)}
                  </em>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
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
        <div className="mn-chip-row" aria-label="Order and workspace">
          <button
            className={order === 'newest' ? 'mn-selected' : ''}
            onClick={() => setOrder('newest')}
          >
            Newest
          </button>
          <button
            className={order === 'loved' ? 'mn-selected' : ''}
            onClick={() => setOrder('loved')}
          >
            Most loved
          </button>
          {spaces.length > 1 && (
            <>
              <span className="mn-chip-divider" aria-hidden="true" />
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
            </>
          )}
        </div>
      </div>
      {loading ? (
        <div className="mn-empty mn-loading">
          <span className="mn-loading-spinner" />
          <p>Gathering your memories…</p>
        </div>
      ) : albums.length ? (
        <AlbumWall
          albums={albums}
          demo={demo}
          onOpen={(album) => setOpenKey(album.key)}
          onToggleLike={actions.onToggleLike}
          busy={actions.busy}
        />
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
        <AlbumLightbox
          key={open.key}
          album={open}
          demo={demo}
          actions={actions}
          onClose={() => setOpenKey(null)}
        />
      )}
    </>
  );
}
