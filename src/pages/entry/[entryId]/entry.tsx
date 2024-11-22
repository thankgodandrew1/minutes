import { useState, useEffect } from 'react';
import { EditEntry } from '@/components/Individual/PJournal/EditEntry';
import EntryDetails from '@/components/Individual/PJournal/EntryDetails';
import Layout from '@/components/Layout';
import Head from 'next/head';
import { useRouter } from 'next/router';
import GoBackButton from '@/components/GoBackButton';
import { DeleteEntryButton } from '@/components/Individual/PJournal/DeleteEntryButton';
import { FaCheckCircle } from 'react-icons/fa';
import { AiOutlineEdit } from 'react-icons/ai';
import { useUser } from '@auth0/nextjs-auth0/client';

export const siteTitle = 'Entry Details Page | Minutes';
interface Entry {
  _id: string;
  userId: string;
  title: string;
  description: string;
  content: string;
  date: string;
  tags: string[];
}

export default function EntryPage() {
  const router = useRouter();
  const { entryId } = router.query;
  const [isDeleted, setIsDeleted] = useState(false);
  const [contentLoaded, setContentLoaded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [entry, setEntry] = useState<Entry | null>(null);
  const { user } = useUser();
  const [error, setError] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');

  const handleContentLoad = () => {
    setContentLoaded(true);
  };

  const handleEdit = () => {
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const handleSuccessMessage = (message: string) => {
    setSuccessMessage(message);
    setTimeout(() => {
      setSuccessMessage('');
    }, 5000);
  };

  if (!entryId) {
    return <p className="font-mono">Loading...</p>;
  }

  return (
    <Layout>
      <Head>
        <title>{siteTitle}</title>
        <meta
          name="description"
          content="User Entry Details Page | Minutes Website"
        />
      </Head>
      <div className="font-serif text-base leading-relaxed">
        <div
          className={`flex justify-between items-center w-full mb-4 ${isEditing ? 'hidden' : ''}`}
        >
          <div>
            <GoBackButton link="/journal" />
          </div>
          <div className="inline-block mt-[-1] px-4 py-2">
            {contentLoaded && (
              <>
                {!isEditing && (
                  <div className="flex items-center mt-3">
                    <button
                      title="Edit Entry"
                      onClick={handleEdit}
                      className="bg-blue-700 hover:bg-blue-800 px-2 py-1 text-white  mt-3 mr-3 mb-4 rounded"
                    >
                      <AiOutlineEdit className="font-[100%] text-[25px] transition-all duration-300 hover:-translate-y-1" />
                    </button>
                    <DeleteEntryButton
                      entryId={entryId as string}
                      onDelete={() => setIsDeleted(true)}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        <div className="relative">
          {isDeleted && (
            <div className="font-body text-semibold flex items-center absolute top-[-26px] right-0 mr-4 mt-[-95px] bg-green-700 text-white p-1 rounded shadow-md animate-slide-in-right ">
              Entry deleted successfully!
              <FaCheckCircle className="ml-1" />
            </div>
          )}
          {/* Render EditEntry or EntryDetails based on isEditing */}
          {isEditing ? (
            <EditEntry
              entryId={entryId as string}
              // entry={entry}
              onEdit={(updatedEntry) => {
                setIsEditing(false);
                setEntry(updatedEntry);
                handleSuccessMessage('Entry edited successfully!');
              }}
              onCancel={handleCancelEdit}
              onSuccess={handleSuccessMessage}
            />
          ) : (
            <EntryDetails
              entryId={entryId as string}
              onContentLoad={handleContentLoad}
            />
          )}
          {successMessage && (
            <div className="flex items-center absolute top-[-26px] right-0 mr-4 mt-[-95px] bg-green-700 text-white p-1 rounded shadow-md animate-slide-in-right font-semibold">
              {successMessage}
              <FaCheckCircle className="ml-1" />
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
