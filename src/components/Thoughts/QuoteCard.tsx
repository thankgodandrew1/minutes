import React, { useState, useEffect } from 'react';
import {
  AiOutlineEdit,
  AiOutlineStar,
  AiFillStar,
  AiOutlineHeart,
  AiFillHeart,
} from 'react-icons/ai';
import { DeleteQuoteButton } from './DeleteQuoteButton';
import { useRouter } from 'next/router';
import { useUser } from '@auth0/nextjs-auth0/client';
import { formatLikes } from '@/utils/formatLikes';
import Modal from './QuoteModal';

interface QuoteCardProps {
  quote: {
    _id: string;
    quoteText: string;
    authorName: string;
    tags: string[];
    backgroundColor: string;
    likes: string[];
  };
  onDelete?: (deletedQuoteId: string) => void;
  showEditAndDelete?: boolean;
}

const QuoteCard: React.FC<QuoteCardProps> = ({
  quote,
  onDelete,
  showEditAndDelete = true,
}) => {
  const { user } = useUser();
  const [isFavorited, setIsFavorited] = useState(false);
  const [likes, setLikes] = useState(quote.likes?.length ?? 0);
  const [hasLiked, setHasLiked] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false); // State for the modal
  const router = useRouter();

  useEffect(() => {
    const checkFavoriteStatus = async () => {
      if (user) {
        try {
          const res = await fetch(
            `/api/favorites?userSub=${user.sub}&quoteId=${quote._id}`,
          );
          if (res.ok) {
            const data = await res.json();
            setIsFavorited(data.isFavorited);
          } else {
            console.error('Failed to fetch favorite status');
          }
        } catch (error) {
          console.error('Error checking favorite status:', error);
        }
      }
    };

    const checkLikeStatus = async () => {
      if (user) {
        try {
          const res = await fetch(
            `/api/likes?userSub=${user.sub}&quoteId=${quote._id}`,
          );
          if (res.ok) {
            const data = await res.json();
            setHasLiked(data.hasLiked);
          } else {
            console.error('Failed to fetch like status');
          }
        } catch (error) {
          console.error('Error checking like status:', error);
        }
      }
    };

    checkFavoriteStatus();
    checkLikeStatus();
  }, [user, quote._id]);

  const handleEdit = () => {
    router.push(`/quote/${quote._id}/edit`);
  };

  const handleFavoriteToggle = async () => {
    if (user) {
      try {
        const res = await fetch(
          `/api/favorites?userSub=${user.sub}&quoteId=${quote._id}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
          },
        );
        if (res.ok) {
          const data = await res.json();
          setIsFavorited(data.action === 'added');
        } else {
          console.error('Failed to update favorite status');
        }
      } catch (error) {
        console.error('Error updating favorite status:', error);
      }
    }
  };

  const handleLikeToggle = async () => {
    if (user) {
      try {
        const res = await fetch(
          `/api/likes?userSub=${user.sub}&quoteId=${quote._id}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
          },
        );
        if (res.ok) {
          const data = await res.json();
          setHasLiked(data.action === 'added');
          setLikes(
            (prevLikes) => prevLikes + (data.action === 'added' ? 1 : -1),
          );
        } else {
          console.error('Failed to update like status');
        }
      } catch (error) {
        console.error('Error updating like status:', error);
      }
    }
  };

  const handleModalOpen = () => {
    setIsModalOpen(true);
  };

  const handleModalClose = () => {
    setIsModalOpen(false);
  };

  const truncatedQuoteText = quote.quoteText.slice(0, 80);
  const additionalQuoteText = quote.quoteText.slice(80);

  return (
    <div
      className={`${quote.backgroundColor}  border-${quote.backgroundColor}-300 rounded-lg p-6 relative font-heading`}
    >
      {showEditAndDelete && (
        <div className="absolute top-2 right-2 flex space-x-2">
          <button
            className="bg-orange-500 hover:bg-orange-700 px-2 py-1 rounded transition duration-300"
            title="Edit"
            onClick={handleEdit}
          >
            <AiOutlineEdit className="text-lg" />
          </button>
          <DeleteQuoteButton
            quoteId={quote._id}
            onDelete={onDelete ? onDelete : () => {}}
          />
        </div>
      )}
      <p className="text-lg font-semibold mb-4 mt-4">
        &quot;
        {truncatedQuoteText}
        {additionalQuoteText && '...'}
        &quot;
      </p>
      {additionalQuoteText && (
        <button
          className="font-bold text-blue-800 underline"
          onClick={handleModalOpen}
        >
          See more
        </button>
      )}

      <p className="text-sm mb-2 font-heading font-bold">
        - {quote.authorName}
      </p>
      <hr className="my-2" />
      <div className="flex justify-between items-center">
        <div className="flex space-x-2">
          <button
            className="bg-[rgba(255,255,255,0.7)] text-yellow-500 hover:bg-yellow-500 hover:text-white 
               px-2 h-12 w-12 rounded shadow-lg transition-all duration-200 border border-solid border-gray-300"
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
               px-2 h-12 w-12 rounded shadow-lg transition-all duration-200 border border-solid border-gray-300"
            title={hasLiked ? 'Unlike' : 'Like'}
            onClick={handleLikeToggle}
          >
            {hasLiked ? (
              <AiFillHeart className="text-3xl" />
            ) : (
              <AiOutlineHeart className="text-3xl" />
            )}
          </button>
          {likes > 0 && (
            <span
              className="absolute  bg-white text-black opacity-1 font-bold font-heading text-xs rounded-full w-6 h-6 
                      flex items-center justify-center transform translate-x-20 -translate-y-2"
            >
              {formatLikes(likes)}
            </span>
          )}
        </div>
      </div>

      {/* Modal for displaying the full quote */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        backgroundColor={quote.backgroundColor}
      >
        <p className="text-lg font-semibold mb-4">
          &quot;{quote.quoteText}&quot;
        </p>
        <p className="text-sm mb-2 font-heading font-bold">
          - {quote.authorName}
        </p>
      </Modal>
    </div>
  );
};

export default QuoteCard;
