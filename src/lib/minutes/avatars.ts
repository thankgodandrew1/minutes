/**
 * Profile pictures: a small photo the browser has already cropped and shrunk, or an icon on a colour.
 * Without either, people keep their initials.
 */
export const AVATAR_ICONS = ['sun', 'smile', 'star', 'heart', 'feather', 'music', 'book', 'coffee', 'anchor', 'globe', 'camera', 'compass'] as const;
export type AvatarIcon = (typeof AVATAR_ICONS)[number];

export const AVATAR_COLORS = {
  purple: { label: 'Purple', background: '#ece6fb', ink: '#5f41c2' },
  green: { label: 'Green', background: '#e1f2e6', ink: '#2c7347' },
  blue: { label: 'Blue', background: '#e2ecfa', ink: '#2c5aa0' },
  amber: { label: 'Amber', background: '#fbedd6', ink: '#8f5410' },
  rose: { label: 'Rose', background: '#fbe4ea', ink: '#a03657' },
  teal: { label: 'Teal', background: '#dbf1ee', ink: '#1f6f68' },
} as const;
export type AvatarColor = keyof typeof AVATAR_COLORS;
export const AVATAR_COLOR_IDS = Object.keys(AVATAR_COLORS) as AvatarColor[];

export type Avatar = { kind: 'image'; image: string } | { kind: 'icon'; icon: AvatarIcon; color: AvatarColor };

/** Pictures are resized to AVATAR_PIXELS square before upload, which keeps them far under this. */
export const AVATAR_PIXELS = 160;
export const AVATAR_IMAGE_LIMIT = 80_000;
const IMAGE_URL = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/** Checks an avatar from a request or from storage. Throws a readable message when it is not usable. */
export function parseAvatar(input: unknown): Avatar {
  const value = input as Partial<{ kind: string; image: string; icon: string; color: string }> | null;
  if (value?.kind === 'image') {
    if (typeof value.image !== 'string' || value.image.length > AVATAR_IMAGE_LIMIT) throw new Error('That picture is too large. Try a smaller one.');
    if (!IMAGE_URL.test(value.image)) throw new Error('Choose a JPEG, PNG or WebP picture.');
    return { kind: 'image', image: value.image };
  }
  if (value?.kind === 'icon') {
    if (!AVATAR_ICONS.includes(value.icon as AvatarIcon)) throw new Error('Choose one of the icons.');
    if (!AVATAR_COLOR_IDS.includes(value.color as AvatarColor)) throw new Error('Choose one of the colours.');
    return { kind: 'icon', icon: value.icon as AvatarIcon, color: value.color as AvatarColor };
  }
  throw new Error('Choose a picture or an icon.');
}
export function safeAvatar(input: unknown): Avatar | null {
  try {
    return parseAvatar(input);
  } catch {
    return null;
  }
}
