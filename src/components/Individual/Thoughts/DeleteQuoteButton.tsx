// import { useRouter } from 'next/router';
import { useUser } from '@auth0/nextjs-auth0/client';
import { AiOutlineDelete } from 'react-icons/ai';
import Modal from '../../Modal';
import { useState } from 'react';

interface DeleteQuoteProps {
  quoteId: string;
  onDelete: (quoteId: string) => void;
}

export const DeleteQuoteButton: React.FC<DeleteQuoteProps> = ({
  quoteId,
  onDelete,
}) => {
  // const router = useRouter();
  const { user } = useUser();
  const [showModal, setShowModal] = useState<boolean>(false);

  const handleDelete = async (quoteId: string) => {
    try {
      if (!user) {
        console.error('User is not authenticated');
        return;
      }

      const res = await fetch(`/api/quotes?id=${quoteId}&userSub=${user.sub}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (res.status === 200) {
        onDelete(quoteId);
        setShowModal(false);
        // router.push('/journal');
      } else {
        console.error('Failed to delete quote');
      }
    } catch (error) {
      console.error('Error deleting quote:', error);
    }
  };

  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        className="bg-red-500 hover:bg-red-700 px-2 py-1 rounded transition duration-300"
        title="Delete Quote"
      >
        <AiOutlineDelete className="text-lg" />
      </button>
      {showModal && (
        <Modal
          title="Delete Quote"
          message="Are you sure you want to delete this quote?"
          onConfirm={() => handleDelete(quoteId)}
          onClose={() => setShowModal(false)}
        />
      )}
    </>
  );
};
