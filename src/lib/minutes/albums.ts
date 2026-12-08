/** What an album needs to know about each photo or video. */
export interface AlbumMedia {
  workspaceId: string;
  workspaceName: string;
  recordId: string;
  recordTitle: string;
  recordDate: string;
  createdAt?: string;
}
/** What an album needs to know about each document. */
export interface AlbumDocument {
  workspaceId: string;
  recordId: string;
  createdAt?: string;
}
/** Everything one record shared: its photos and videos first, then its documents. */
export interface Album<M extends AlbumMedia = AlbumMedia, D extends AlbumDocument = AlbumDocument> {
  key: string;
  workspaceId: string;
  workspaceName: string;
  recordId: string;
  recordTitle: string;
  recordDate: string;
  media: M[];
  documents: D[];
}

const byUpload = (a: { createdAt?: string }, b: { createdAt?: string }) =>
  (a.createdAt || '').localeCompare(b.createdAt || '');
export const albumKey = (item: { workspaceId: string; recordId: string }) =>
  `${item.workspaceId}:${item.recordId}`;

const dayOfYear = (date: string, year: number) => {
  const [, month, day] = date.split('-').map(Number);
  return (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000;
};
/**
 * Albums from around today's date in earlier years, closest first: "On this day" and this week.
 * Dates wrap at the year's end, so 30 December is two days from 1 January.
 */
export function onThisDay<A extends { recordDate: string }>(albums: A[], today: string, window = 3) {
  const year = Number(today.slice(0, 4));
  const now = dayOfYear(today, year);
  return albums
    .flatMap((album) => {
      const albumYear = Number(album.recordDate.slice(0, 4));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(album.recordDate) || albumYear >= year) return [];
      const raw = Math.abs(dayOfYear(album.recordDate, year) - now);
      const distance = Math.min(raw, 365 - raw);
      if (distance > window) return [];
      const days = (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${album.recordDate}T12:00:00Z`)) / 86400000;
      return [{ album, distance, yearsAgo: Math.max(1, Math.round(days / 365.2425)) }];
    })
    .sort((a, b) => a.distance - b.distance || a.yearsAgo - b.yearsAgo);
}

/**
 * Files attached to one record travel together as an album. Albums keep the order in which
 * their records first appear; inside an album, files keep the order they were attached in.
 * Documents only join an album that has a photo or video — they never make one on their own.
 */
export function buildAlbums<M extends AlbumMedia, D extends AlbumDocument>(
  items: M[],
  documents: D[] = []
): Album<M, D>[] {
  const albums = new Map<string, Album<M, D>>();
  for (const item of items) {
    const key = albumKey(item);
    const album = albums.get(key) || {
      key,
      workspaceId: item.workspaceId,
      workspaceName: item.workspaceName,
      recordId: item.recordId,
      recordTitle: item.recordTitle,
      recordDate: item.recordDate,
      media: [],
      documents: [],
    };
    album.media.push(item);
    albums.set(key, album);
  }
  for (const document of documents) albums.get(albumKey(document))?.documents.push(document);
  return Array.from(albums.values()).map((album) => ({
    ...album,
    media: [...album.media].sort(byUpload),
    documents: [...album.documents].sort(byUpload),
  }));
}
