/**
 * The geometry behind cropping a profile photo: a square frame (shown as a circle) over a photo the
 * person can drag and zoom. The photo always covers the frame, so a crop never has empty corners.
 *
 * `offset` is how far the photo's centre sits from the frame's centre, in screen pixels.
 */
export const MAX_ZOOM = 4;
export interface Point {
  x: number;
  y: number;
}

/** The scale at which the photo's shorter side exactly fills the frame (zoom 1). */
export const coverScale = (width: number, height: number, frame: number) => frame / Math.max(1, Math.min(width, height));

export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(1, Number.isFinite(zoom) ? zoom : 1));

/** Keeps the photo covering the frame: it can move only as far as its overhang. */
export function clampOffset(offset: Point, width: number, height: number, frame: number, zoom: number): Point {
  const scale = coverScale(width, height, frame) * clampZoom(zoom);
  const maxX = Math.max(0, (width * scale - frame) / 2);
  const maxY = Math.max(0, (height * scale - frame) / 2);
  const clamp = (value: number, max: number) => Math.min(max, Math.max(-max, value)) || 0;
  return { x: clamp(offset.x, maxX), y: clamp(offset.y, maxY) };
}

/** Zooming keeps whatever is at the centre of the frame at the centre. */
export function zoomAround(offset: Point, from: number, to: number, width: number, height: number, frame: number): Point {
  const ratio = clampZoom(to) / clampZoom(from);
  return clampOffset({ x: offset.x * ratio, y: offset.y * ratio }, width, height, frame, to);
}

/** The square of the original photo, in its own pixels, that the frame shows. */
export function cropSquare(width: number, height: number, frame: number, zoom: number, offset: Point) {
  const scale = coverScale(width, height, frame) * clampZoom(zoom);
  const safe = clampOffset(offset, width, height, frame, zoom);
  const side = Math.min(frame / scale, width, height);
  const x = Math.min(width - side, Math.max(0, width / 2 - safe.x / scale - side / 2));
  const y = Math.min(height - side, Math.max(0, height / 2 - safe.y / scale - side / 2));
  return { x, y, side };
}
