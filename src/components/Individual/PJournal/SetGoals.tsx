import React, { useState } from 'react';
import axios from 'axios';
import { useUser } from '@auth0/nextjs-auth0/client';
import { FaCheckCircle } from 'react-icons/fa';

export default function SetGoals() {
  const { user } = useUser();
  const [error, setError] = useState('');
  const [creatingGoal, setCreatingGoal] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalDescription, setNewGoalDescription] = useState('');
  const [newGoalDeadline, setNewGoalDeadline] = useState('');
  const [newGoalStatus, setNewGoalStatus] = useState('');
  const [newGoalPriority, setNewGoalPriority] = useState('');
  const [newGoalCategory, setNewGoalCategory] = useState('');
  const [newGoalTasks, setNewGoalTasks] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const createGoal = async () => {
    if (!user) {
      console.error('User is not authenticated');
      return;
    }

    if (
      !newGoalTitle ||
      !newGoalDescription ||
      !newGoalDeadline ||
      !newGoalStatus ||
      !newGoalPriority ||
      !newGoalCategory ||
      !newGoalTasks
    ) {
      setError('Please fill in all fields!');
      return;
    }

    setCreatingGoal(true);
    setError('');

    try {
      const response = await axios.post('/api/goals', {
        userSub: user.sub,
        title: newGoalTitle,
        description: newGoalDescription,
        deadline: newGoalDeadline,
        status: newGoalStatus,
        priority: newGoalPriority,
        category: newGoalCategory,
        tasks: newGoalTasks.split(',').map((task) => task.trim()), // thid convert tasks string to an array
      });

      if (response.status === 201) {
        setNewGoalTitle('');
        setNewGoalDescription('');
        setNewGoalDeadline('');
        setNewGoalStatus('');
        setNewGoalPriority('');
        setNewGoalCategory('');
        setNewGoalTasks('');
        setCreatingGoal(false);
        setSuccessMessage('Goal created successfully!');

        setTimeout(() => {
          setSuccessMessage('');
        }, 5000);
      } else {
        console.error('Failed to create goal');
      }
    } catch (error) {
      console.error('Error creating goal:', error);
      setCreatingGoal(false);
    }
  };

  return (
    <div>
      <div className="p-4 md:m-6 bg-gradient-to-bl from-milk to-blue-200 font-body rounded-md mt-4 relative">
        <h2 className="text-2xl font-bold mb-4 font-heading">
          Create New Goal
        </h2>
        {error && (
          <p className="text-reds bg-milk w-fit font-bold mb-2 m-2 p-1 rounded text-lg">
            {error}
          </p>
        )}
        <input
          type="text"
          placeholder="Title"
          value={newGoalTitle}
          onChange={(e) => setNewGoalTitle(e.target.value)}
          className="w-full border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        <textarea
          rows={3}
          placeholder="Description"
          value={newGoalDescription}
          onChange={(e) => setNewGoalDescription(e.target.value)}
          className="w-full border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        <div className="block md:flex">
          <input
            type="date"
            value={newGoalDeadline}
            onChange={(e) => setNewGoalDeadline(e.target.value)}
            className="border w-full rounded-md p-2 mb-4 md:m-2 focus:outline-none focus:border-blue-500"
          />
          <select
            value={newGoalStatus}
            onChange={(e) => setNewGoalStatus(e.target.value)}
            className="border rounded-md p-2 mb-4 w-full md:m-2 focus:outline-none focus:border-blue-500"
          >
            <option value="">Select status</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
          </select>
          <select
            value={newGoalPriority}
            onChange={(e) => setNewGoalPriority(e.target.value)}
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
            value={newGoalTasks}
            onChange={(e) => setNewGoalTasks(e.target.value)}
            className="w-full border rounded-md p-2 mb-4 md:m-2 focus:outline-none focus:border-blue-500"
          />
          <input
            type="text"
            placeholder="Category"
            value={newGoalCategory}
            onChange={(e) => setNewGoalCategory(e.target.value)}
            className="w-full border rounded-md p-2 mb-4 md:m-2 focus:outline-none focus:border-blue-500"
          />
        </div>
        <button
          onClick={createGoal}
          disabled={creatingGoal}
          className="w-full block md:text-left md:w-fit bg-blue-700 text-white rounded-md px-4 py-2 mt-4 hover:bg-blue-800 transition duration-300 md:flex items-center justify-center space-x-2"
        >
          {creatingGoal ? (
            <>
              <FaCheckCircle />
              <span>Adding Goal...</span>
            </>
          ) : (
            <>
              <FaCheckCircle />
              <span>Create Goal</span>
            </>
          )}
        </button>
        {successMessage && (
          <div
            className="flex items-center absolute top-[-26px] right-0 mr-4 mt-[-95px] bg-green-700 text-white p-1 rounded
          shadow-md animate-slide-in-right font-semibold z-10"
          >
            {successMessage}
            <FaCheckCircle className="ml-1" />
          </div>
        )}
      </div>
    </div>
  );
}
