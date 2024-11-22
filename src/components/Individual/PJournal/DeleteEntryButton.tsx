import { useRouter } from 'next/router';
import { useUser } from '@auth0/nextjs-auth0/client';
import { AiOutlineDelete } from 'react-icons/ai';
import Modal from '../../Modal';
import { useState } from 'react';

interface DeleteEntryProps {
  entryId: string;
  onDelete: (entryId: string) => void;
}

export const DeleteEntryButton: React.FC<DeleteEntryProps> = ({
  entryId,
  onDelete,
}) => {
  const router = useRouter();
  const { user } = useUser();
  const [showModal, setShowModal] = useState<boolean>(false);

  const handleDelete = async (entryId: string) => {
    try {
      if (!user) {
        console.error('User is not authenticated');
        return;
      }

      const res = await fetch(
        `/api/entries?id=${entryId}&userSub=${user.sub}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      if (res.status === 200) {
        onDelete(entryId);
        setShowModal(false);
        router.push('/journal');
      } else {
        console.error('Failed to delete entry');
      }
    } catch (error) {
      console.error('Error deleting entry:', error);
    }
  };

  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        className="ml-[-7px] mt-[-7px] bg-reds hover:bg-red-600 text-white px-2 py-1 rounded transition duration-300 opacity-100"
        title="Delete Entry"
      >
        <AiOutlineDelete className="font-[100%] text-[25px] transition-all duration-300 hover:-translate-y-1" />
      </button>
      {showModal && (
        <Modal
          title="Delete Entry"
          message="Are you sure you want to delete this entry?"
          onConfirm={() => handleDelete(entryId)}
          onClose={() => setShowModal(false)}
        />
      )}
    </>
  );
};
