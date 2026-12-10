import { useSyncExternalStore } from 'react';
import { safeAvatar, type Avatar } from '@/lib/minutes/avatars';
import { cropSquare, type Point } from '@/lib/minutes/photoCrop';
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

/** A working copy of the photo being cropped: a local object URL and its size in pixels. */
export interface PhotoSource {
  url: string;
  width: number;
  height: number;
}
/** Working copies stay under this, so dragging a 12-megapixel phone photo stays smooth. */
const WORKING_SIDE = 1600;

function openImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('That photo could not be opened. Try a JPEG or PNG.'));
    element.src = url;
  });
}
function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot edit photos.');
  // Transparent pictures get a white background, as they would on a profile.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  return { canvas, context };
}
async function sourceFrom(canvas: HTMLCanvasElement): Promise<PhotoSource> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('This browser cannot edit photos.');
  return { url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height };
}

/** Opens a chosen photo as a working copy, upright and no larger than needed. */
export async function preparePhoto(file: File): Promise<PhotoSource> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo (JPEG, PNG or WebP).');
  const url = URL.createObjectURL(file);
  try {
    const image = await openImage(url);
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('That photo is empty.');
    const shrink = Math.min(1, WORKING_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const { canvas, context } = canvasOf(image.naturalWidth * shrink, image.naturalHeight * shrink);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await sourceFrom(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A quarter turn clockwise. */
export async function rotatePhoto(source: PhotoSource): Promise<PhotoSource> {
  const image = await openImage(source.url);
  const { canvas, context } = canvasOf(source.height, source.width);
  context.translate(canvas.width, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(image, 0, 0, source.width, source.height);
  return sourceFrom(canvas);
}

/** The part of the photo inside the circle, made small: only a few kilobytes are uploaded. */
export async function cropPhoto(source: PhotoSource, zoom: number, offset: Point, pixels: number): Promise<string> {
  const image = await openImage(source.url);
  const square = cropSquare(source.width, source.height, 1, zoom, offset);
  const { canvas, context } = canvasOf(pixels, pixels);
  context.drawImage(image, square.x, square.y, square.side, square.side, 0, 0, pixels, pixels);
  const webp = canvas.toDataURL('image/webp', 0.86);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.86);
}
