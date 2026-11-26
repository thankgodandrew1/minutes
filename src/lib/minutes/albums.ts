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
