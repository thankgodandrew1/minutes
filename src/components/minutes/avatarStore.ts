import { useSyncExternalStore } from 'react';
import { safeAvatar, type Avatar } from '@/lib/minutes/avatars';
import { DEMO_EXTRA_PREFIX } from './demoStore';

/** Everyone's profile picture, shared by every avatar on the page. */
let avatars: Record<string, Avatar> = {};
const EMPTY: Record<string, Avatar> = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useAvatars = () => useSyncExternalStore(subscribe, () => avatars, () => EMPTY);

export function mergeAvatars(next: Record<string, unknown>, replace = false) {
  const clean = Object.fromEntries(Object.entries(next).flatMap(([id, value]) => {
    const avatar = safeAvatar(value);
    return avatar ? [[id, avatar]] : [];
  }));
  avatars = replace ? clean : { ...avatars, ...clean };
  emit();
}
export function setAvatar(userId: string, avatar: Avatar | null) {
  const { [userId]: _old, ...rest } = avatars;
  avatars = avatar ? { ...rest, [userId]: avatar } : rest;
  emit();
}

/* The demo keeps pictures in this browser; a few sample people start with an icon. */
const DEMO_KEY = `${DEMO_EXTRA_PREFIX}avatars`;
export const SAMPLE_AVATARS: Record<string, Avatar> = {
  'p-ada': { kind: 'icon', icon: 'star', color: 'purple' },
  'p-tunde': { kind: 'icon', icon: 'anchor', color: 'blue' },
  'p-sarah': { kind: 'icon', icon: 'feather', color: 'teal' },
  'p-grace': { kind: 'icon', icon: 'heart', color: 'rose' },
  'p-kemi': { kind: 'icon', icon: 'music', color: 'amber' },
};
export function loadDemoAvatars() {
  let saved: Record<string, unknown> | null = null;
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) saved = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    /* Unreadable: start from the samples. */
  }
  mergeAvatars(saved || SAMPLE_AVATARS, true);
}
export function saveDemoAvatar(userId: string, avatar: Avatar | null) {
  setAvatar(userId, avatar);
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(avatars));
  } catch {
    /* Storage full or unavailable: the picture lasts for this visit. */
  }
}

/** Crops a photo to a centred square and shrinks it, so only a few kilobytes are uploaded. */
export async function shrinkPhoto(file: File, pixels: number): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo (JPEG, PNG or WebP).');
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('That photo could not be opened. Try a JPEG or PNG.'));
      element.src = url;
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) throw new Error('That photo is empty.');
    const canvas = document.createElement('canvas');
    canvas.width = pixels;
    canvas.height = pixels;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot resize photos.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, pixels, pixels);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, pixels, pixels);
    const webp = canvas.toDataURL('image/webp', 0.86);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}
