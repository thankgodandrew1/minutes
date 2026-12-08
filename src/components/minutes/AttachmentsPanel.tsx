import { useRef, useState, type DragEvent } from 'react';
import {
  FiDownload,
  FiHeart,
  FiPaperclip,
  FiPlay,
  FiUploadCloud,
} from 'react-icons/fi';
import { fileSize } from './shared';
import {
  DownloadLink,
  FileIcon,
  Media,
  isMedia,
  type AttachmentItem,
} from './media';

export const ACCEPTED_FILES =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,.mov,video/webm,application/pdf,text/plain,.docx';

export default function AttachmentsPanel({
  demo,
  items,
  canUpload,
  busy,
  limitText,
  progress,
  onUpload,
}: {
  demo: boolean;
  items: AttachmentItem[];
  canUpload: boolean;
  busy: boolean;
  limitText: string;
  progress: number | null;
  /** Resolves true once the upload was confirmed and finished. */
  onUpload: (files: File[], shareInMemories: boolean, caption: string) => Promise<boolean>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [share, setShare] = useState(true);
  const [caption, setCaption] = useState('');
  const [dragging, setDragging] = useState(false);
  const media = items.filter((item) => isMedia(item.mime));
  const documents = items.filter((item) => !isMedia(item.mime));
  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!canUpload || busy) return;
    const files = Array.from(event.dataTransfer.files);
    if (files.length) onUpload(files, share, caption).then((done) => done && setCaption(''));
  }

  return (
    <section className="mn-attachments" aria-labelledby="record-files">
      <div className="mn-attachments-heading">
        <h3 id="record-files">
          <FiPaperclip /> Files & media{' '}
          <span className="mn-count">{items.length}</span>
        </h3>
        {canUpload && (
          <button
            type="button"
            className="mn-button mn-secondary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <FiUploadCloud /> Attach files
          </button>
        )}
      </div>
      {!!media.length && (
        <div className="mn-attachment-media">
          {media.map((item) => (
            <DownloadLink key={item.id} item={item} demo={demo}>
              <span className="mn-attachment-tile" title={item.filename}>
                <Media item={item} demo={demo} />
                {item.mime.startsWith('video/') && (
                  <span className="mn-play-badge">
                    <FiPlay />
                  </span>
                )}
                {item.shareInMemories && (
                  <span className="mn-memory-flag" title="Shared to Memories">
                    <FiHeart />
                  </span>
                )}
              </span>
            </DownloadLink>
          ))}
        </div>
      )}
      {!!documents.length && (
        <ul className="mn-attachment-files">
          {documents.map((item) => (
            <li key={item.id}>
              <span className="mn-file-icon">
                <FileIcon mime={item.mime} />
              </span>
              <span>
                <strong>{item.filename}</strong>
                <small>{fileSize(item.size)}</small>
              </span>
              <DownloadLink item={item} demo={demo}>
                <FiDownload /> Open
              </DownloadLink>
            </li>
          ))}
        </ul>
      )}
      {canUpload ? (
        <div
          className={`mn-dropzone ${dragging ? 'mn-dragging' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={ACCEPTED_FILES}
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = '';
              if (files.length) onUpload(files, share, caption).then((done) => done && setCaption(''));
            }}
          />
          {progress !== null ? (
            <p role="status" aria-live="polite" className="mn-upload-status">
              <progress max={1} value={progress} /> Uploading…{' '}
              {Math.round(progress * 100)}%
            </p>
          ) : (
            <p>
              <FiUploadCloud /> Drop photos, videos or documents here, or{' '}
              <button
                type="button"
                className="mn-text-button"
                onClick={() => input.current?.click()}
              >
                choose files
              </button>
              .<small>{limitText}</small>
            </p>
          )}
          <label className="mn-share-toggle">
            <input
              type="checkbox"
              checked={share}
              onChange={(event) => setShare(event.target.checked)}
            />
            Share photos and videos to Memories
          </label>
          <label className="mn-caption-input">
            Caption <small>Optional, shown in Memories</small>
            <input
              maxLength={200}
              value={caption}
              placeholder="e.g. Volunteers at the outreach"
              onChange={(event) => setCaption(event.target.value)}
            />
          </label>
        </div>
      ) : (
        !items.length && (
          <p className="mn-attachments-empty">No files attached.</p>
        )
      )}
    </section>
  );
}
