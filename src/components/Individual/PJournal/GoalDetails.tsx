import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@auth0/nextjs-auth0/client';
import LoadingSpinner from '../../LoadingSpinner';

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

const GoalDetails = ({
  goalId,
  onContentLoad,
}: {
  goalId: string;
  onContentLoad: () => void;
}) => {
  // const router = useRouter();
  const { user } = useUser();
  const [goal, setGoal] = useState<Goal | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [expandedDescription, setExpandedDescription] = useState<string | null>(
    null,
  );

  const fetchGoal = useCallback(async () => {
    if (user) {
      try {
        const res = await fetch(
          `/api/goals?goalId=${goalId}&userSub=${user.sub}`,
          {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );

        if (res.ok) {
          const data = await res.json();
          setGoal(data.goal);
          onContentLoad();
        } else {
          console.error('Failed to fetch user goal');
        }
      } catch (error) {
        console.error('Error fetching user goal:', error);
      } finally {
        setIsLoading(false);
      }
    }
  }, [goalId, user, onContentLoad]);

  useEffect(() => {
    fetchGoal();
  }, [fetchGoal]);

  if (!goal) {
    return <LoadingSpinner isLoading={isLoading} />;
  }
  const toggleDescriptionExpansion = (goalId: string) => {
    setExpandedDescription((prevId) => (prevId === goalId ? null : goalId));
  };

  return (
    <div className="flex justify-center items-center py-3 min-h-screen lg:bg-gradient-to-br from-milk to-blue-200 font-body">
      <div className="w-full max-w-6xl p-4 my-3 bg-white rounded-lg shadow-lg">
        <h1 className="text-2xl md:text-4xl font-bold text-center mb-8 text-purple-900 font-heading">
          {goal.title}
        </h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="flex flex-col justify-between p-6 md:p-8 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg shadow-xl">
            <p className="text-lg md:text-xl font-semibold text-purple-800">
              Description:
            </p>
            <p className="text-base md:text-lg text-purple-900 mb-4 md:mb-6">
              {expandedDescription === goal._id
                ? goal.description
                : goal.description.length > 350
                  ? goal.description.substring(0, 350) + '...'
                  : goal.description}
              {goal.description.length > 350 && (
                <>
                  {''}
                  <button
                    onClick={() => toggleDescriptionExpansion(goal._id)}
                    className="text-blue-900 font-bold hover:underline focus:outline-none ml-1"
                  >
                    {expandedDescription === goal._id ? 'See Less' : 'See More'}
                  </button>
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2 md:gap-4">
              <div className="w-full md:w-1/2">
                <p className="text-lg md:text-xl font-semibold text-purple-800">
                  Deadline:
                </p>
                <p className="text-base md:text-lg text-purple-900 mb-4 md:mb-6">
                  {goal.deadline}
                </p>
              </div>
              <div className="w-full md:w-1/2">
                <p className="text-lg md:text-xl font-semibold text-purple-800">
                  Status:
                </p>
                <p className="text-base md:text-lg text-purple-900 mb-4 md:mb-6">
                  {goal.status}
                </p>
              </div>
            </div>
          </div>
          <div className="p-6 md:p-8 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg shadow-xl">
            <p className="text-lg md:text-xl font-semibold text-purple-800">
              Priority:
            </p>
            <p className="text-base md:text-lg text-purple-900 mb-4 md:mb-6">
              {goal.priority}
            </p>
            <p className="text-lg md:text-xl font-semibold text-purple-800">
              Category:
            </p>
            <p className="text-base md:text-lg text-purple-900 mb-4 md:mb-6">
              {goal.category}
            </p>
            <div>
              <h2 className="text-lg md:text-xl font-semibold text-purple-800 mb-2 md:mb-4">
                Tasks:
              </h2>
              {goal.tasks.map((task, index) => (
                <ul key={index} className="list-disc list-inside">
                  <li className="text-base md:text-lg text-purple-900 mb-2">
                    {task}
                  </li>
                </ul>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GoalDetails;
