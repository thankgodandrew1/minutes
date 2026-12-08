import type { Member } from './types';

export const FAVORITE_KINDS = ['memory', 'quote'] as const;
export type FavoriteKind = (typeof FAVORITE_KINDS)[number];
export interface FavoriteEntry {
  kind: FavoriteKind;
  itemId: string;
  userId: string;
  workspaceId: string;
}
/** How many people like an item, and the names the viewer is allowed to see. */
export interface LikeSummary {
  count: number;
  liked: boolean;
  names: string[];
  others: number;
}
export const MAX_CAPTION = 200;

export class FavoriteError extends Error {}
export function parseFavoriteKind(value: unknown): FavoriteKind {
  if (
    typeof value !== 'string' ||
    !(FAVORITE_KINDS as readonly string[]).includes(value)
  )
    throw new FavoriteError('Choose a memory or a quote.');
  return value as FavoriteKind;
}
/** Captions are short plain text: trimmed, single-line, at most 200 characters. */
export function parseCaption(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string')
    throw new FavoriteError('Write the caption as text.');
  const caption = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (caption.length > MAX_CAPTION)
    throw new FavoriteError(
      `Keep the caption under ${MAX_CAPTION} characters.`
    );
  return caption;
}

/**
 * Counts everyone who liked the item, but names only people the viewer can already see
 * in this workspace, so a branch member never learns the names of people outside it.
 */
export function summarizeLikes(
  entries: Pick<FavoriteEntry, 'userId'>[],
  viewerId: string,
  visibleMembers: Pick<Member, 'userId' | 'name'>[]
): LikeSummary {
  const likers = Array.from(new Set(entries.map((entry) => entry.userId)));
  const visible = new Map(
    visibleMembers.map((person) => [person.userId, person.name])
  );
  const names = likers
    .filter((id) => id !== viewerId && visible.has(id))
    .map((id) => visible.get(id)!)
    .sort((a, b) => a.localeCompare(b));
  const liked = likers.includes(viewerId);
  return {
    count: likers.length,
    liked,
    names,
    others: likers.length - names.length - (liked ? 1 : 0),
  };
}

/** "You, Ruth Morgan and 2 others like this" */
export function likeSentence(summary: LikeSummary) {
  if (!summary.count) return 'No likes yet';
  const people = [
    ...(summary.liked ? ['You'] : []),
    ...summary.names.slice(0, 2),
  ];
  const rest = summary.count - people.length;
  if (!people.length)
    return `${rest} ${rest === 1 ? 'person likes' : 'people like'} this`;
  const parts =
    rest > 0
      ? [...people, `${rest} ${rest === 1 ? 'other' : 'others'}`]
      : people;
  const list =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
      : parts[0];
  return `${list} ${parts.length === 1 && !summary.liked ? 'likes' : 'like'} this`;
}
