import { FiHeart } from 'react-icons/fi';
import { likeSentence, type LikeSummary } from '@/lib/minutes/favorites';

const none: LikeSummary = { count: 0, liked: false, names: [], others: 0 };

/** A heart with the like count; the large form also says who likes it. */
export default function LikeButton({
  likes,
  onToggle,
  busy = false,
  size = 'small',
  tone = 'light',
}: {
  likes?: LikeSummary;
  onToggle: () => void;
  busy?: boolean;
  size?: 'small' | 'large';
  tone?: 'light' | 'dark';
}) {
  const summary = likes || none;
  const sentence = likeSentence(summary);
  return (
    <span className={`mn-like mn-like-${size} mn-like-${tone}`}>
      <button
        type="button"
        className={summary.liked ? 'mn-liked' : ''}
        aria-pressed={summary.liked}
        aria-label={`${summary.liked ? 'Remove from' : 'Add to'} your favorites. ${sentence}.`}
        title={sentence}
        disabled={busy}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
      >
        <FiHeart />
        <span>{summary.count}</span>
      </button>
      {size === 'large' && <small>{sentence}</small>}
    </span>
  );
}
