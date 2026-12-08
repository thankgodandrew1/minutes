import { useEffect, useState } from 'react';
import { FiFile, FiFileText, FiFilm, FiImage } from 'react-icons/fi';
import { demoFileUrl } from '@/lib/minutes/demoFiles';
import { LOCAL_PREFS, useLocalPref } from './localPrefs';

export interface AttachmentItem {
  id: string;
  filename: string;
  mime: string;
  size: number;
  shareInMemories: boolean;
  createdAt?: string;
  caption?: string;
  /** Demo sample files are static; demo uploads live in IndexedDB; real files use the download route. */
  src?: string;
}
export const isMedia = (mime: string) =>
  mime.startsWith('image/') || mime.startsWith('video/');

export function useMediaUrl(
  item: Pick<AttachmentItem, 'id' | 'src'>,
  demo: boolean
) {
  const [url, setUrl] = useState<string | undefined>(
    item.src ||
      (demo ? undefined : `/api/attachments?id=${encodeURIComponent(item.id)}`)
  );
  useEffect(() => {
    if (!demo || item.src) return;
    let active = true;
    demoFileUrl(item.id)
      .then((value) => active && setUrl(value))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [demo, item.id, item.src]);
  return url;
}
export function FileIcon({ mime }: { mime: string }) {
  if (mime.startsWith('image/')) return <FiImage />;
  if (mime.startsWith('video/')) return <FiFilm />;
  if (mime === 'application/pdf' || mime.startsWith('text/'))
    return <FiFileText />;
  return <FiFile />;
}
/** Image or video, with lazy loading; videos show their first frame until played. */
export function Media({
  item,
  demo,
  controls = false,
  className,
}: {
  item: Pick<AttachmentItem, 'id' | 'src' | 'mime' | 'filename' | 'caption'>;
  demo: boolean;
  controls?: boolean;
  className?: string;
}) {
  const url = useMediaUrl(item, demo);
  const [dataSaver] = useLocalPref(LOCAL_PREFS.dataSaver, false);
  // With data saver on, thumbnails stay as icons; opening the photo or video (controls) loads it.
  if (!url || (dataSaver && !controls))
    return (
      <span className={`mn-media-placeholder ${dataSaver && url ? 'mn-media-saved' : ''} ${className || ''}`} title={dataSaver && url ? 'Data saver: open to load' : undefined}>
        <FileIcon mime={item.mime} />
        {dataSaver && url && <small>Open to load</small>}
      </span>
    );
  return item.mime.startsWith('video/') ? (
    <video
      className={className}
      src={controls ? url : `${url}#t=0.1`}
      controls={controls}
      preload={dataSaver ? 'none' : 'metadata'}
      playsInline
      muted={!controls}
    />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className}
      src={url}
      alt={item.caption || item.filename}
      loading="lazy"
    />
  );
}
export function DownloadLink({
  item,
  demo,
  children,
  forceDownload = false,
  className,
}: {
  item: Pick<AttachmentItem, 'id' | 'src' | 'filename'>;
  demo: boolean;
  children: React.ReactNode;
  /** Save the file instead of opening it (photos and videos otherwise open in the browser). */
  forceDownload?: boolean;
  className?: string;
}) {
  const url = useMediaUrl(item, demo);
  return (
    <a
      className={className}
      href={url}
      target="_blank"
      rel="noreferrer"
      download={demo || forceDownload ? item.filename : undefined}
    >
      {children}
    </a>
  );
}
