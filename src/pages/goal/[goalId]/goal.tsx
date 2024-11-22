import { useState, useEffect } from 'react';
import GoalDetails from '@/components/Individual/PJournal/GoalDetails';
import { EditGoal } from '@/components/Individual/PJournal/EditGoal';
import Layout from '@/components/Layout';
import Head from 'next/head';
import { useRouter } from 'next/router';
import GoBackButton from '@/components/GoBackButton';
import { DeleteGoalButton } from '@/components/Individual/PJournal/DeleteGoalButton';
import { FaCheckCircle } from 'react-icons/fa';
import { AiOutlineEdit } from 'react-icons/ai';
import { useUser } from '@auth0/nextjs-auth0/client';

export const siteTitle = 'Goal Details Page | Minutes';

interface Goal {
  _id: string;
  title: string;
  description: string;
  deadline: string;
  status: string;
  tasks: string[];
  priority: string;
  category: string;
}

export default function GoalPage() {
  const router = useRouter();
  const { goalId } = router.query;
  const [isDeleted, setIsDeleted] = useState(false);
  const [contentLoaded, setContentLoaded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [goal, setGoal] = useState<Goal | null>(null);
  // const { user } = useUser();
  // const [error, setError] = useState<string>('');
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

  if (!goalId) {
    return <p className="font-mono">Loading...</p>;
  }
  return (
    <Layout>
      <Head>
        <title>{siteTitle}</title>
        <meta
          name="description"
          content="User Goal Details Page | Minutes Website"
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
                      title="Edit Goal"
                      onClick={handleEdit}
                      className="bg-blue-700 hover:bg-blue-800 px-2 py-1 text-white  mt-3 mr-3 mb-4 rounded"
                    >
                      <AiOutlineEdit className="font-[100%] text-[25px] transition-all duration-300 hover:-translate-y-1" />
                    </button>
                    <DeleteGoalButton
                      goalId={goalId as string}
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
            <div className="font-mono text-semibold flex items-center absolute top-[-26px] right-0 mr-4 mt-[-95px] bg-green-700 text-white p-1 rounded shadow-md animate-slide-in-right ">
              Goal deleted successfully!
              <FaCheckCircle className="ml-1" />
            </div>
          )}
          {/* Render EditGoal or GoalDetails based on isEditing */}
          {isEditing ? (
            <EditGoal
              goalId={goalId as string}
              // goal={goal}
              onEdit={(updatedGoal) => {
                setIsEditing(false);
                setGoal(updatedGoal);
                handleSuccessMessage('Goal edited successfully!');
              }}
              onCancel={handleCancelEdit}
              onSuccess={handleSuccessMessage}
            />
          ) : (
            <GoalDetails
              goalId={goalId as string}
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
