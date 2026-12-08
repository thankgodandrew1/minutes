import type { RecordContent } from './types';

/**
 * Unsaved record drafts kept in this browser, so a dropped connection, a closed tab or an accidental
 * Escape never loses the minutes being written. Nothing here is sent anywhere.
 */
export interface SavedDraft {
  content: RecordContent;
  branchId: string;
  subspaceId: string;
  savedAt: string;
}
export const draftKey = (userId: string, workspaceId: string, recordId?: string | null) =>
  `minutes-draft:v1:${userId}:${workspaceId}:${recordId || 'new'}`;

export function readDraft(key: string): SavedDraft | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    if (!value || typeof value !== 'object' || !value.content || typeof value.content.title !== 'string' || !Array.isArray(value.content.actions))
      return null;
    return value as SavedDraft;
  } catch {
    return null;
  }
}
export function writeDraft(key: string, draft: SavedDraft) {
  try {
    localStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
export function clearDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Storage unavailable: nothing was kept. */
  }
}
/** "just now", "5 minutes ago", "yesterday at 18:04". */
export function keptAgo(savedAt: string, now = Date.now()) {
  const minutes = Math.round((now - new Date(savedAt).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  return new Date(savedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
