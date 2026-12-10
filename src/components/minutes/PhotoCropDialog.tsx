import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { FiMinus, FiPlus, FiRotateCw } from 'react-icons/fi';
import { MAX_ZOOM, clampOffset, clampZoom, coverScale, zoomAround, type Point } from '@/lib/minutes/photoCrop';
import { cropPhoto, preparePhoto, rotatePhoto, type PhotoSource } from './avatarStore';
import { Dialog } from './shared';

/** The circle sits inside the stage, so the rest of the photo stays visible, dimmed, around it. */
const INSET = 0.08;
const CENTRE: Point = { x: 0, y: 0 };

/**
 * Lets a person frame their photo before it is saved: drag to move it, pinch, scroll or use the
 * slider to zoom, rotate it, and see exactly what the circle will show. Offsets are kept as a share
 * of the circle's size, so resizing the window never moves the crop.
 */
export default function PhotoCropDialog({
  file,
  pixels,
  saving,
  onCancel,
  onSave,
}: {
  file: File;
  pixels: number;
  saving: boolean;
  onCancel: () => void;
  onSave: (image: string) => void;
}) {
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>(CENTRE);
  const [stageSize, setStageSize] = useState(320);
  const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Point; offset: Point; zoom: number; distance: number } | null>(null);
  const current = useRef<string | null>(null);

  /** Swaps in a new working copy of the photo and frees the old one. */
  const adopt = useCallback((next: PhotoSource) => {
    if (current.current) URL.revokeObjectURL(current.current);
    current.current = next.url;
    setSource(next);
    setZoom(1);
    setOffset(CENTRE);
  }, []);
  useEffect(() => {
    let active = true;
    preparePhoto(file)
      .then((next) => (active ? adopt(next) : URL.revokeObjectURL(next.url)))
      .catch((e) => active && setError(e instanceof Error ? e.message : 'That photo could not be opened.'));
    return () => {
      active = false;
    };
  }, [file, adopt]);
  useEffect(
    () => () => {
      if (current.current) URL.revokeObjectURL(current.current);
    },
    []
  );

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => setStageSize(element.clientWidth || 320);
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [source]);

  const inset = Math.round(stageSize * INSET);
  const frame = stageSize - inset * 2;
  const width = source?.width || 1;
  const height = source?.height || 1;
  const place = useCallback((next: Point, at: number) => setOffset(clampOffset(next, width, height, 1, at)), [width, height]);
  const zoomTo = useCallback(
    (next: number, from = zoom, around = offset) => {
      const to = clampZoom(next);
      setZoom(to);
      setOffset(zoomAround(around, from, to, width, height, 1));
    },
    [zoom, offset, width, height]
  );

  // Scrolling over the photo zooms it instead of scrolling the page (React's wheel handler is passive).
  useEffect(() => {
    const element = stage.current;
    if (!element || !source) return;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      zoomTo(zoom * Math.exp(-event.deltaY * 0.0015));
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [source, zoom, zoomTo]);

  function snapshot() {
    const points = Array.from(pointers.current.values());
    gesture.current = points.length
      ? {
          start: points[0],
          offset,
          zoom,
          distance: points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0,
        }
      : null;
  }
  function down(event: PointerEvent<HTMLDivElement>) {
    if (!source || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    snapshot();
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = Array.from(pointers.current.values());
    const g = gesture.current;
    if (points.length > 1 && g.distance) {
      // Pinch: zoom by how far the fingers have spread.
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      zoomTo(g.zoom * (distance / g.distance), g.zoom, g.offset);
    } else {
      place({ x: g.offset.x + (points[0].x - g.start.x) / frame, y: g.offset.y + (points[0].y - g.start.y) / frame }, zoom);
    }
  }
  function up(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    snapshot();
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 0.08 : 0.02;
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    if (moves[event.key]) place({ x: offset.x + moves[event.key].x, y: offset.y + moves[event.key].y }, zoom);
    else if (event.key === '+' || event.key === '=') zoomTo(zoom + 0.1);
    else if (event.key === '-' || event.key === '_') zoomTo(zoom - 0.1);
    else if (event.key === '0') zoomTo(1, zoom, CENTRE);
    else return;
    event.preventDefault();
  }
  async function rotate() {
    if (!source) return;
    setBusy(true);
    try {
      adopt(await rotatePhoto(source));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That photo could not be rotated.');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!source) return;
    setBusy(true);
    try {
      onSave(await cropPhoto(source, zoom, offset, pixels));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That photo could not be used.');
    } finally {
      setBusy(false);
    }
  }

  const scale = coverScale(width, height, 1) * zoom * frame;
  return (
    <Dialog title="Crop your photo" eyebrow="PROFILE PHOTO" onClose={onCancel}>
      <div className="mn-crop">
        <div
          ref={stage}
          className={`mn-crop-stage${source ? '' : ' mn-crop-loading'}`}
          tabIndex={source ? 0 : -1}
          role="group"
          aria-label="Photo position. Drag to move it, or use the arrow keys. Plus and minus zoom."
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={keyboard}
        >
          {source ? (
            <>
              {/* A local preview of the person's own photo: nothing for next/image to optimise. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={source.url}
                alt=""
                draggable={false}
                style={{
                  width: width * scale,
                  height: height * scale,
                  transform: `translate(-50%, -50%) translate(${offset.x * frame}px, ${offset.y * frame}px)`,
                }}
              />
              <span className="mn-crop-circle" aria-hidden="true" style={{ inset }} />
            </>
          ) : (
            <span className="mn-crop-status">{error || 'Opening your photo…'}</span>
          )}
        </div>
        {source && (
          <>
            <p className="mn-crop-hint">Drag to reposition. Pinch, scroll or use the slider to zoom.</p>
            <div className="mn-crop-controls">
              <button type="button" className="mn-icon-button" aria-label="Zoom out" onClick={() => zoomTo(zoom - 0.25)} disabled={zoom <= 1}>
                <FiMinus />
              </button>
              <input
                type="range"
                min={1}
                max={MAX_ZOOM}
                step={0.01}
                value={zoom}
                aria-label="Zoom"
                aria-valuetext={`${Math.round(zoom * 100)}%`}
                onChange={(event) => zoomTo(Number(event.target.value))}
                style={{ ['--mn-fill' as string]: `${((zoom - 1) / (MAX_ZOOM - 1)) * 100}%` }}
              />
              <button type="button" className="mn-icon-button" aria-label="Zoom in" onClick={() => zoomTo(zoom + 0.25)} disabled={zoom >= MAX_ZOOM}>
                <FiPlus />
              </button>
              <button type="button" className="mn-button mn-secondary mn-crop-rotate" onClick={rotate} disabled={busy}>
                <FiRotateCw /> Rotate
              </button>
            </div>
          </>
        )}
        {error && source && <p className="mn-crop-error" role="alert">{error}</p>}
        <div className="mn-dialog-footer">
          <button type="button" className="mn-button mn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="mn-button mn-primary" onClick={save} disabled={!source || busy || saving}>
            {saving ? 'Saving…' : 'Save photo'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
