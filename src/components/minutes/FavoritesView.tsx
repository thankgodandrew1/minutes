import { useState } from 'react';
import { FiHeart, FiImage, FiMessageCircle, FiStar } from 'react-icons/fi';
import { formatDate } from './shared';
import LikeButton from './LikeButton';
import {
  AlbumLightbox,
  AlbumWall,
  buildAlbums,
  type MemoryActions,
  type MemoryItem,
} from './MemoriesView';
import type { QuoteItem } from './QuotesView';

export type FavoriteQuote = QuoteItem & {
  workspaceId: string;
  workspaceName: string;
  savedAt?: string;
};
type Tab = 'all' | 'memories' | 'quotes';

/** Everything you marked with a heart, across all your workspaces, still limited to what you can see. */
export default function FavoritesView({
  demo,
  memories,
  quotes,
  loading,
  actions,
  onToggleQuoteLike,
}: {
  demo: boolean;
  memories: MemoryItem[];
  quotes: FavoriteQuote[];
  loading: boolean;
  actions: MemoryActions;
  onToggleQuoteLike: (quote: FavoriteQuote) => void;
}) {
  const [tab, setTab] = useState<Tab>('all');
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Hearted photos from the same record stay together, like in Memories.
  const albums = buildAlbums(memories);
  const open = albums.find((album) => album.key === openKey);
  const showMemories = tab !== 'quotes';
  const showQuotes = tab !== 'memories';

  return (
    <>
      <section className="mn-memories-hero mn-favorites-hero">
        <div>
          <span className="mn-eyebrow">
            <FiStar /> Kept by you
          </span>
          <h2>Your favorites.</h2>
          <p>
            The memories and quotes you marked with a heart, from every
            workspace you belong to. Only you see this list; others see how many
            people like an item, not who keeps what.
          </p>
        </div>
        <dl>
          <div>
            <dt>Memories</dt>
            <dd>{memories.length}</dd>
          </div>
          <div>
            <dt>Quotes</dt>
            <dd>{quotes.length}</dd>
          </div>
        </dl>
      </section>
      <div className="mn-memory-filters">
        <div className="mn-tabs" role="tablist" aria-label="Favorites">
          {(['all', 'memories', 'quotes'] as Tab[]).map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? 'mn-active' : ''}
              onClick={() => setTab(value)}
            >
              {value === 'memories' ? (
                <FiImage />
              ) : value === 'quotes' ? (
                <FiMessageCircle />
              ) : null}
              {value === 'all'
                ? 'All'
                : value[0].toUpperCase() + value.slice(1)}
              <span>
                {value === 'all'
                  ? memories.length + quotes.length
                  : value === 'memories'
                    ? memories.length
                    : quotes.length}
              </span>
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <div className="mn-empty mn-loading">
          <span className="mn-loading-spinner" />
          <p>Gathering your favorites…</p>
        </div>
      ) : !memories.length && !quotes.length ? (
        <div className="mn-panel mn-empty">
          <FiHeart />
          <h3>Nothing here yet</h3>
          <p>Tap the heart on a memory or a quote to keep it here.</p>
        </div>
      ) : (
        <>
          {showQuotes && !!quotes.length && (
            <section
              className="mn-favorite-section"
              aria-labelledby="favorite-quotes"
            >
              {tab === 'all' && (
                <h2 id="favorite-quotes">
                  <FiMessageCircle /> Quotes
                </h2>
              )}
              <div className="mn-favorite-quotes">
                {quotes.map((quote) => (
                  <article key={quote.id} className="mn-favorite-quote">
                    <span className="mn-quote-mark" aria-hidden="true">
                      “
                    </span>
                    <blockquote>{quote.text}</blockquote>
                    {quote.attribution && <cite>— {quote.attribution}</cite>}
                    <footer>
                      <small>
                        {quote.workspaceName} · shown{' '}
                        {formatDate(quote.startAt)}–{formatDate(quote.endAt)}
                      </small>
                      <LikeButton
                        likes={quote.likes}
                        onToggle={() => onToggleQuoteLike(quote)}
                        busy={actions.busy}
                      />
                    </footer>
                  </article>
                ))}
              </div>
            </section>
          )}
          {showMemories && !!memories.length && (
            <section
              className="mn-favorite-section"
              aria-labelledby="favorite-memories"
            >
              {tab === 'all' && (
                <h2 id="favorite-memories">
                  <FiImage /> Memories
                </h2>
              )}
              <AlbumWall
                albums={albums}
                demo={demo}
                onOpen={(album) => setOpenKey(album.key)}
                onToggleLike={actions.onToggleLike}
                busy={actions.busy}
              />
            </section>
          )}
          {tab === 'quotes' && !quotes.length && (
            <div className="mn-panel mn-empty">
              <h3>No favorite quotes yet</h3>
            </div>
          )}
          {tab === 'memories' && !memories.length && (
            <div className="mn-panel mn-empty">
              <h3>No favorite memories yet</h3>
            </div>
          )}
        </>
      )}
      {open && (
        <AlbumLightbox
          key={open.key}
          album={open}
          demo={demo}
          actions={actions}
          onClose={() => setOpenKey(null)}
        />
      )}
    </>
  );
}
