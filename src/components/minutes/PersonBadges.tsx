import type { ReactNode } from 'react';
import type { IconType } from 'react-icons';
import { FiBookOpen, FiCalendar, FiCheckCircle, FiFeather, FiLayers, FiShield, FiTarget, FiThumbsUp } from 'react-icons/fi';
import { LuBadgeCheck, LuCrown, LuScrollText } from 'react-icons/lu';
import { personMark, type PersonMark, type Recognition, type RecognitionId } from '@/lib/minutes/badges';
import { roleLabels, type Role, type WorkspaceKind } from '@/lib/minutes/types';

const MARK_ICONS: Record<PersonMark, IconType> = {
  owner: LuCrown,
  head_admin: FiShield,
  branch_admin: FiLayers,
  secretary: FiFeather,
  verified: LuBadgeCheck,
};
export const RECOGNITION_ICONS: Record<RecognitionId, IconType> = {
  'first-record': LuScrollText,
  scribe: FiBookOpen,
  'follow-through': FiCheckCircle,
  reviewer: FiThumbsUp,
  rhythm: FiCalendar,
  milestones: FiTarget,
};

/**
 * A person's picture with its badges: the mark for their role (or a verified tick for members) in the
 * corner, and a green dot when they have been active this week. Wrap the avatar element itself.
 */
export function Badged({
  role,
  roleLabel,
  active = false,
  large = false,
  children,
}: {
  role?: Role;
  /** The role as this workspace names it, e.g. "Group administrator". */
  roleLabel?: string;
  active?: boolean;
  large?: boolean;
  children: ReactNode;
}) {
  const mark = role ? personMark(role) : null;
  const Icon = mark ? MARK_ICONS[mark] : null;
  const label = mark === 'verified' ? 'Verified member' : `${roleLabel} · verified`;
  return (
    <span className={`mn-badged${large ? ' mn-badged-large' : ''}`}>
      {children}
      {mark && Icon && (
        <span className={`mn-person-mark mn-mark-${mark}`} role="img" aria-label={label} title={label}>
          <Icon aria-hidden="true" />
        </span>
      )}
      {active && <span className="mn-active-dot" role="img" aria-label="Active this week" title="Active this week" />}
    </span>
  );
}

/** The recognition someone has earned, as a short row of icons beside their name. */
export function EarnedBadges({ items }: { items: Recognition[] }) {
  const earned = items.filter((item) => item.earned);
  if (!earned.length) return null;
  return (
    <span className="mn-earned" aria-label={`Badges: ${earned.map((item) => item.label).join(', ')}`}>
      {earned.map((item) => {
        const Icon = RECOGNITION_ICONS[item.id];
        return (
          <span key={item.id} className="mn-earned-badge" title={`${item.label}: ${item.description}`}>
            <Icon aria-hidden="true" />
          </span>
        );
      })}
    </span>
  );
}

/** Every badge, earned or on the way, for the profile page. */
export function BadgeShelf({ items }: { items: Recognition[] }) {
  return (
    <ul className="mn-badge-shelf">
      {items.map((item) => {
        const Icon = RECOGNITION_ICONS[item.id];
        return (
          <li key={item.id} className={item.earned ? 'mn-earned-card' : ''}>
            <span className="mn-badge-icon">
              <Icon aria-hidden="true" />
            </span>
            <span>
              <strong>{item.label}</strong>
              <small>{item.description}</small>
              {!item.earned && (
                <span className="mn-badge-progress" role="progressbar" aria-label={`${item.label} progress`} aria-valuemin={0} aria-valuemax={item.goal} aria-valuenow={item.count}>
                  <span className="mn-badge-track">
                    <span style={{ width: `${(item.count / item.goal) * 100}%` }} />
                  </span>
                  <em>
                    {item.count} of {item.goal}
                  </em>
                </span>
              )}
              {item.earned && <em className="mn-badge-earned">Earned</em>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The role as a workspace of this kind names it. */
export const roleName = (kind: WorkspaceKind, role: Role) => (kind === 'group' && role === 'head_admin' ? 'Group administrator' : roleLabels[role]);
