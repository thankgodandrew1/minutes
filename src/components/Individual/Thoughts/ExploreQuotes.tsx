import React, { useState, useEffect, useCallback } from 'react';
import { useUser } from '@auth0/nextjs-auth0/client';
import ExploreDisplay from './ExploreDisplay';
import ExploreButtons from './ExploreButtons';
import LoadingSpinner from '../../LoadingSpinner';
import {
  AiOutlineStar,
  AiFillStar,
  AiOutlineHeart,
  AiFillHeart,
} from 'react-icons/ai';
import { formatLikes } from '@/utils/formatLikes';

interface Quote {
  _id: string;
  quoteText: string;
  authorName: string;
  tags: string[];
  backgroundColor: string;
  likes: string[];
}

const ExploreQuotes: React.FC = () => {
  const { user } = useUser();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFavorited, setIsFavorited] = useState(false);
  const [likes, setLikes] = useState(0);
  const [hasLiked, setHasLiked] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>(''); // Search term for tag filtering

  // Fetch tags from the backend
  const fetchTags = useCallback(async () => {
    try {
      const res = await fetch('/api/quotes?tags=true');
      if (res.ok) {
        const data = await res.json();
        setTags(data.tags);
      }
    } catch (error) {
      console.error('Error fetching tags:', error);
    }
  }, []);

  const fetchSingleQuote = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let queryUrl = `/api/quotes?random=true&page=1&limit=1`;

      if (selectedTag) {
        queryUrl += `&tag=${selectedTag}`;
      }

      const res = await fetch(queryUrl);
      if (res.ok) {
        const data = await res.json();
        const fetchedQuote = data.quotes[0];
        setQuote(fetchedQuote);
        setLikes(fetchedQuote.likes?.length || 0);

        if (user) {
          const favoriteRes = await fetch(
            `/api/favorites?userSub=${user.sub}&quoteId=${fetchedQuote._id}`
          );
          if (favoriteRes.ok) {
            const favoriteData = await favoriteRes.json();
            setIsFavorited(favoriteData.isFavorited);
          }

          const likeRes = await fetch(
            `/api/likes?userSub=${user.sub}&quoteId=${fetchedQuote._id}`
          );
          if (likeRes.ok) {
            const likeData = await likeRes.json();
            setHasLiked(likeData.hasLiked);
          }
        }
      } else {
        setError('Failed to fetch quote');
      }
    } catch (error) {
      setError('Error fetching quote');
    } finally {
      setLoading(false);
    }
  }, [user, selectedTag]);

  useEffect(() => {
    fetchTags(); // Fetch tags when the component mounts
    fetchSingleQuote(); // Fetch a quote based on the selected tag
  }, [fetchSingleQuote, fetchTags]);

  const handleNewQuote = () => {
    fetchSingleQuote();
  };

  const handleFavoriteToggle = async () => {
    if (user && quote) {
      try {
        const res = await fetch(
          `/api/favorites?userSub=${user.sub}&quoteId=${quote._id}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
          }
        );
        if (res.ok) {
          const data = await res.json();
          setIsFavorited(data.action === 'added');
        }
      } catch (error) {
        console.error('Error updating favorite status:', error);
      }
    }
  };

  const handleLikeToggle = async () => {
    if (user && quote) {
      try {
        const res = await fetch(
          `/api/likes?userSub=${user.sub}&quoteId=${quote._id}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
          }
        );
        if (res.ok) {
          const data = await res.json();
          setHasLiked(data.action === 'added');
          setLikes(
            (prevLikes) => prevLikes + (data.action === 'added' ? 1 : -1)
          );
        }
      } catch (error) {
        console.error('Error updating like status:', error);
      }
    }
  };

  // Filter tags based on search term
  const filteredTags = tags.filter((tag) =>
    tag.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-blue-100 rounded-3xl relative">
      <LoadingSpinner isLoading={loading} />
      {error && <p className="text-red-500 text-center mb-4">{error}</p>}

      {/* Tag selection with search */}
      <div className="mb-4 w-80 font-body">
        <label
          htmlFor="tag-select"
          className="block text-left font-heading text-xl mb-1 font-semibold"
        >
          Filter by Tag:
        </label>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search tags..."
          className="border p-2 w-full rounded-lg mb-2 shadow-md"
        />
        <div className="border rounded-lg shadow-md max-h-20 overflow-y-auto bg-white">
          <div
            onClick={() => {
              setSelectedTag(null);
              setSearchTerm('');
            }}
            className={`p-2 hover:bg-blue-100 cursor-pointer ${!selectedTag ? 'bg-blue-100 font-semibold' : ''}`}
          >
            All Tags
          </div>
          {filteredTags.map((tag) => (
            <div
              key={tag}
              onClick={() => {
                setSelectedTag(tag);
                setSearchTerm(tag); // Update search term with selected tag
              }}
              className={`p-2 hover:bg-blue-100 cursor-pointer ${selectedTag === tag ? 'bg-blue-100 font-semibold' : ''}`}
            >
              {tag}
            </div>
          ))}
        </div>
      </div>

      {quote && (
        <ExploreDisplay
          quote={quote.quoteText}
          author={quote.authorName}
          backgroundColor={quote.backgroundColor}
          onNewQuote={handleNewQuote}
          loading
        >
          <ExploreButtons
            quoteContent={quote.quoteText}
            authorName={quote.authorName}
          />

          <div className="absolute top-4 right-4 flex space-x-[-7px]">
            <button
              className="bg-[rgba(255,255,255,0.7)] text-yellow-500 hover:bg-yellow-500 hover:text-white 
               px-2 h-12 w-12 mr-3 flex items-center justify-center rounded-full shadow-lg 
               transition-all duration-200 border border-solid border-gray-300"
              title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
              onClick={handleFavoriteToggle}
            >
              {isFavorited ? (
                <AiFillStar className="text-3xl" />
              ) : (
                <AiOutlineStar className="text-3xl" />
              )}
            </button>

            <button
              className="bg-[rgba(255,255,255,0.7)] text-pink-500 hover:bg-pink-500 hover:text-white 
               px-2 h-12 w-12 flex items-center justify-center rounded-full shadow-lg 
               transition-all duration-200 border border-solid border-gray-300"
              title={hasLiked ? 'Unlike' : 'Like'}
              onClick={handleLikeToggle}
            >
              {hasLiked ? (
                <AiFillHeart className="text-3xl" />
              ) : (
                <AiOutlineHeart className="text-3xl" />
              )}

              {likes > 0 && (
                <span
                  className="absolute top-0 right-0 bg-white text-black opacity-1 font-bold font-heading text-xs rounded-full w-6 h-6 
                      flex items-center justify-center transform translate-x-2 -translate-y-2"
                >
                  {formatLikes(likes)}
                </span>
              )}
            </button>
          </div>
        </ExploreDisplay>
      )}
    </div>
  );
};

export default ExploreQuotes;
