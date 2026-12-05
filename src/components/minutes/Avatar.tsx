import { useRef, useState, type ChangeEvent } from 'react';
import {
  FiAnchor, FiBook, FiCamera, FiCoffee, FiCompass, FiFeather, FiGlobe, FiHeart, FiMusic, FiSmile, FiStar, FiSun, FiUpload,
} from 'react-icons/fi';
import type { IconType } from 'react-icons';
import { AVATAR_COLOR_IDS, AVATAR_COLORS, AVATAR_ICONS, AVATAR_PIXELS, type Avatar, type AvatarColor, type AvatarIcon } from '@/lib/minutes/avatars';
import { saveDemoAvatar, setAvatar, shrinkPhoto, useAvatars } from './avatarStore';
import { initials, request } from './shared';

export const AVATAR_ICON_COMPONENTS: Record<AvatarIcon, IconType> = {
  sun: FiSun, smile: FiSmile, star: FiStar, heart: FiHeart, feather: FiFeather, music: FiMusic,
  book: FiBook, coffee: FiCoffee, anchor: FiAnchor, globe: FiGlobe, camera: FiCamera, compass: FiCompass,
};

function Face({ avatar }: { avatar: Avatar }) {
  if (avatar.kind === 'image')
    return (
      <span className="mn-face">
        {/* A few-kilobyte data URL: nothing for next/image to optimise. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={avatar.image} alt="" draggable={false} />
      </span>
    );
  const Icon = AVATAR_ICON_COMPONENTS[avatar.icon];
  const color = AVATAR_COLORS[avatar.color];
  return (
    <span className="mn-face" style={{ background: color.background, color: color.ink }}>
      <Icon />
    </span>
  );
}

/** What goes inside an avatar circle: the person's picture or icon, otherwise their initials. */
export function AvatarFace({ userId, name }: { userId?: string; name: string }) {
  const avatars = useAvatars();
  const avatar = userId ? avatars[userId] : undefined;
  return avatar ? <Face avatar={avatar} /> : <>{initials(name)}</>;
}

/** Profile picture choices: upload a photo, pick an icon and colour, or go back to initials. */
export function AvatarPicker({ userId, name, demo, notify }: { userId: string; name: string; demo: boolean; notify: (message: string) => void }) {
  const current = useAvatars()[userId];
  const [open, setOpen] = useState(false);
  const [icon, setIcon] = useState<AvatarIcon>(current?.kind === 'icon' ? current.icon : 'sun');
  const [color, setColor] = useState<AvatarColor>(current?.kind === 'icon' ? current.color : 'purple');
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function save(avatar: Avatar | null, message: string) {
    setSaving(true);
    try {
      if (demo) saveDemoAvatar(userId, avatar);
      else {
        if (avatar) await request('avatars', 'PUT', { avatar });
        else await request('avatars', 'DELETE');
        setAvatar(userId, avatar);
      }
      notify(message);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Your picture could not be saved.');
    } finally {
      setSaving(false);
    }
  }
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const image = await shrinkPhoto(file, AVATAR_PIXELS);
      await save({ kind: 'image', image }, 'Profile photo updated.');
      setOpen(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'That photo could not be used.');
    }
  }
  const preview: Avatar = { kind: 'icon', icon, color };
  return (
    <div className="mn-avatar-picker" role="group" aria-label={`Profile picture for ${name}`}>
      <div className="mn-avatar-picker-buttons">
        <button type="button" className="mn-button mn-secondary" onClick={() => fileInput.current?.click()} disabled={saving}>
          <FiUpload /> {current?.kind === 'image' ? 'Change photo' : 'Upload a photo'}
        </button>
        <button type="button" className="mn-button mn-secondary" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <FiSmile /> Choose an icon
        </button>
        {current && (
          <button type="button" className="mn-text-button" onClick={() => save(null, 'Back to your initials.')} disabled={saving}>
            Use my initials
          </button>
        )}
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden onChange={upload} />
      </div>
      {open && (
        <div className="mn-avatar-choices">
          <div className="mn-avatar-preview" aria-hidden="true">
            <span className="mn-profile-avatar">
              <Face avatar={preview} />
            </span>
          </div>
          <div role="radiogroup" aria-label="Icon" className="mn-avatar-icons">
            {AVATAR_ICONS.map((id) => {
              const Icon = AVATAR_ICON_COMPONENTS[id];
              return (
                <button key={id} type="button" role="radio" aria-checked={icon === id} aria-label={id} title={id}
                  className={icon === id ? 'mn-selected' : ''} onClick={() => setIcon(id)}>
                  <Icon />
                </button>
              );
            })}
          </div>
          <div role="radiogroup" aria-label="Colour" className="mn-avatar-colors">
            {AVATAR_COLOR_IDS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={color === id} aria-label={AVATAR_COLORS[id].label} title={AVATAR_COLORS[id].label}
                className={color === id ? 'mn-selected' : ''} style={{ background: AVATAR_COLORS[id].background, color: AVATAR_COLORS[id].ink }}
                onClick={() => setColor(id)}>
                <i style={{ background: AVATAR_COLORS[id].ink }} />
              </button>
            ))}
          </div>
          <button type="button" className="mn-button mn-primary" disabled={saving}
            onClick={async () => { await save(preview, 'Profile icon updated.'); setOpen(false); }}>
            Use this icon
          </button>
        </div>
      )}
      <small className="mn-avatar-note">People in your workspaces see this beside your name. Photos are cropped square and made small before upload.</small>
    </div>
  );
}
