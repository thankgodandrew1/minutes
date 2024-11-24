import { useState, useEffect } from 'react';
import { useUser } from '@auth0/nextjs-auth0/client';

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

interface EditGoalProps {
  goalId: string;
  onEdit: (updatedGoal: Goal) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}

export const EditGoal: React.FC<EditGoalProps> = ({
  goalId,
  onEdit,
  onCancel,
  onSuccess,
}) => {
  const initialGoalState: Goal = {
    _id: '',
    title: '',
    description: '',
    deadline: '',
    status: '',
    tasks: [],
    priority: '',
    category: '',
  };
  const [updatedGoal, setUpdatedGoal] = useState<Goal>(initialGoalState);
  const { user } = useUser();
  const [error, setError] = useState<string>('');
  const [editingGoal, setEditingGoal] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (user && goalId) {
          const response = await fetch(
            `/api/goals?goalId=${goalId}&userSub=${user.sub}`,
            {
              method: 'GET',
              headers: {
                'Content-Type': 'application/json',
              },
            }
          );
          if (!response.ok) {
            throw new Error(`Failed to fetch goal: ${response.statusText}`);
          }

          const { goal } = await response.json();
          if (goal !== null) {
            setUpdatedGoal(goal);
          } else {
            setError('Goal not found');
          }
        }
      } catch (error) {
        console.error('Error fetching goal:', error);
        setError('Failed to fetch goal');
      }
    };
    fetchData();
  }, [user, goalId]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setUpdatedGoal((prevGoal) => ({
      ...prevGoal,
      [name]: value,
    }));
  };

  const handleTextAreaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const { value } = e.target;
    setUpdatedGoal((prevGoal) => ({
      ...prevGoal,
      description: value,
    }));
  };

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = e.target;
    setUpdatedGoal((prevGoal) => ({
      ...prevGoal,
      [name]: value,
    }));
  };

  const handleTasksChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    const tasksArray = value.split(',').map((task) => task.trim());
    setUpdatedGoal((prevGoal) => ({
      ...prevGoal,
      tasks: tasksArray,
    }));
  };

  const validateGoal = () => {
    if (
      !updatedGoal.title ||
      !updatedGoal.description ||
      !updatedGoal.deadline ||
      !updatedGoal.status ||
      !updatedGoal.priority ||
      !updatedGoal.category ||
      updatedGoal.tasks.length === 0
    ) {
      setError('Please fill in all fields!');
      return false;
    }
    return true;
  };

  const handleEdit = async () => {
    try {
      if (!goalId || !user) {
        console.error('Edit ID or user is undefined');
        return;
      }

      if (!validateGoal()) {
        return;
      }

      setEditingGoal(true);
      const res = await fetch(
        `/api/goals?goalId=${goalId}&userSub=${user.sub}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ id: goalId, ...updatedGoal }),
        }
      );
      if (res.status === 200) {
        onEdit(updatedGoal);
        setEditingGoal(false);
        onSuccess('Goal edited successfully!');
      } else {
        console.error('Failed to update goal');
      }
    } catch (error: any) {
      console.error('Error updating goal:', error);
      setEditingGoal(false);
    }
  };

  return (
    <div>
      <div className="p-4 md:m-6 bg-gradient-to-r from-blue-600 font-body to-blue-500 rounded-md mt-4 relative">
        <h2 className="text-2xl font-bold mb-4 text-white font-heading">
          Edit My Goal
        </h2>
        {error && (
          <p className="text-reds bg-milk w-fit font-bold mb-2 m-2 p-1 rounded text-lg">
            {error}
          </p>
        )}
        <input
          name="title"
          type="text"
          placeholder="Title"
          value={updatedGoal.title}
          onChange={handleInputChange}
          className="w-full border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        <textarea
          rows={3}
          placeholder="Description"
          value={updatedGoal.description}
          onChange={handleTextAreaChange}
          className="w-full border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        <div className="block md:flex">
          <input
            name="deadline"
            type="date"
            value={updatedGoal.deadline}
            onChange={handleInputChange}
            className="border w-full rounded-md p-2 mb-4 md:m-2 focus:outline-none focus:border-blue-500"
          />
          <select
            name="status"
            value={updatedGoal.status}
            onChange={handleSelectChange}
            className="border rounded-md p-2 mb-4 w-full md:m-2 focus:outline-none focus:border-blue-500"
          >
            <option value="">Select status</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
          </select>
          <select
            name="priority"
            value={updatedGoal.priority}
            onChange={handleSelectChange}
            className="border rounded-md p-2 mb-4 w-full md:m-2 focus:outline-none focus:border-blue-500"
          >
            <option value="">Select priority</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div className="md:flex">
          <input
            type="text"
            placeholder="Tasks (comma-separated)"
            value={updatedGoal.tasks.join(', ')}
            onChange={handleTasksChange}
            className="w-full border rounded-md p-2 mb-4 md:m-2 focus:outline-none focus:border-blue-500"
          />

          <input
            name="category"
            type="text"
            placeholder="Category"
            value={updatedGoal.category}
            onChange={handleInputChange}
            className="w-full border rounded-md p-2 mb-4 md:m-2 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="font-[500] font-heading">
          <button
            onClick={handleEdit}
            disabled={editingGoal}
            className="bg-blue-800 text-white rounded-md px-4 py-2 mt-4 hover:bg-blue-900"
          >
            {editingGoal ? 'Saving Changes...' : 'Save Changes'}
          </button>
          <button
            onClick={onCancel}
            className="bg-red-600 text-white rounded-md px-4 py-2 ml-3 mt-2 hover:bg-red-700"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
