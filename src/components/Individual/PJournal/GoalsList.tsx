import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useUser } from '@auth0/nextjs-auth0/client';
import Pagination from '../../Pagination';
import LoadingSpinner from '../../LoadingSpinner';
import SearchInput from '../../SearchInput';
import { FiGrid, FiList } from 'react-icons/fi';
import moment from 'moment';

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

export default function GoalsList() {
  const { user } = useUser();
  const [initialGoals, setInitialGoals] = useState<Goal[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [searchResultCount, setSearchResultCount] = useState<number>(0);
  const [displayedSearchTerm, setDisplayedSearchTerm] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [searchTriggered, setSearchTriggered] = useState<boolean>(false);
  const [displayFormat, setDisplayFormat] = useState<'card' | 'table'>('card');
  const [expandedDescription, setExpandedDescription] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const fetchInitialGoals = async () => {
      if (user) {
        try {
          const res = await fetch(`/api/goals?userSub=${user.sub}`, {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
            },
          });

          if (res.ok) {
            const data = await res.json();
            setInitialGoals(data.goals); // Set initial goals when fetched
            setGoals(data.goals);
          } else {
            console.error('Failed to fetch journal goals');
          }
        } catch (error) {
          console.error('Error fetching journal goals:', error);
        } finally {
          setIsLoading(false);
        }
      }
    };

    fetchInitialGoals();
  }, [user]);

  const itemsPerPage = 10;
  const totalPages = Math.ceil(goals.length / itemsPerPage);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };
  const paginatedGoals = goals.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  );
  const handleSearch = () => {
    const disallowedCharacters = /[!@#$%^&*()_+={}\[\]:;"'<>,.?/~\\|]/;

    if (disallowedCharacters.test(searchTerm)) {
      setErrorMessage('Search term contains disallowed characters.');
      return;
    }

    const searchTermLower = searchTerm.toLowerCase();

    const filteredGoals = goals.filter((goal) => {
      const containsKeyword =
        goal.description.toLowerCase().includes(searchTermLower) ||
        goal.title.toLowerCase().includes(searchTermLower);

      const matchesDate = goal.deadline.toLowerCase().includes(searchTermLower);

      const matchesCategory = goal.category
        .toLowerCase()
        .includes(searchTermLower);

      const matchesStatus = goal.status.toLowerCase().includes(searchTermLower);

      const matchesPriority = goal.priority
        .toLowerCase()
        .includes(searchTermLower);

      const matchesTasks = goal.tasks.some((task) =>
        task.toLowerCase().includes(searchTermLower),
      );

      return (
        containsKeyword ||
        matchesDate ||
        matchesCategory ||
        matchesPriority ||
        matchesStatus ||
        matchesTasks
      );
    });

    setSearchResultCount(filteredGoals.length);
    setDisplayedSearchTerm(searchTerm);
    setCurrentPage(1);
    setGoals(filteredGoals);
    setErrorMessage('');
    setSearchTriggered(true);
  };
  const handleClearSearch = () => {
    setSearchTerm('');
    setSearchTriggered(false);
    setDisplayedSearchTerm('');
    setErrorMessage('');
    setSearchResultCount(0);
    setCurrentPage(1);
    setGoals(initialGoals);
  };
  if (isLoading) {
    return <LoadingSpinner isLoading={isLoading} />;
  }

  // Check if goals are empty and display a message accordingly
  if (goals.length === 0 && searchTerm.trim() === '') {
    return (
      <div>
        <p className="text-base font-bold mt-4 animate-pulse">
          No goals found. Create one!
        </p>
      </div>
    );
  }
  const toggleDescriptionExpansion = (goalId: string) => {
    setExpandedDescription((prevId) => (prevId === goalId ? null : goalId));
  };

  // Display goals in card format
  const renderCardFormat = () => (
    <ul className="md:w-[85%] mt-4 w-full">
      {paginatedGoals.map((goal) => (
        <li
          key={goal._id}
          className="mb-4 bg-gradient-to-br from-blue-200 to-blue-100 rounded-lg shadow-md p-4"
        >
          <div>
            <Link href={`/goal/${goal._id}/goal`} legacyBehavior>
              <a>
                <h2 className="text-blue-800 underline text-lg font-extrabold mb-2">
                  {goal.title}
                </h2>
              </a>
            </Link>
            {/* Render only a portion of the description initially */}
            <p className="mt-2 mb-1 text-base font-medium">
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
            <div className="flex justify-between items-center">
              <p className="text-sm font-extrabold text-blue-900">
                {moment(goal.deadline).format('MMMM D, YYYY')}
              </p>
              <span className="px-2 py-1 bg-blue-900 text-white rounded-full text-xs font-bold">
                {goal.status}
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );

  // Display goals in table format
  const renderTableFormat = () => (
    <div
      className="sm:w-[100%] md:w-[85%] mt-4"
      style={{ maxWidth: '100%', overflowX: 'auto' }}
    >
      <table className="min-w-full divide-y divide-gray-900 pt-5">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Goal
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Status
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Priority
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Deadline
            </th>
          </tr>
        </thead>
        <tbody className="bg-blue-100 divide-y divide-gray-200">
          {paginatedGoals.map((goal) => (
            <tr key={goal._id}>
              <td className="px-6 py-4 whitespace-nowrap">{goal.title}</td>
              <td className="px-6 py-4 whitespace-nowrap">
                <span className="px-2 py-1">{goal.status}</span>
              </td>
              <td className="px-6 py-4 whitespace-nowrap">{goal.priority}</td>
              <td className="px-6 py-4 whitespace-nowrap">
              {moment(goal.deadline).format('MMMM D, YYYY')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  // Toggle between card and table formats
  const toggleDisplayFormat = () => {
    setDisplayFormat(displayFormat === 'card' ? 'table' : 'card');
  };

  return (
    <div className="flex flex-col items-center font-body">
      <div className="md:w-[85%]">
        <h1 className="text-3xl font-bold font-heading sm:text-center md:text-left mt-4">
          Goal List
        </h1>
      </div>
      <SearchInput
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        handleSearch={handleSearch}
        handleClearSearch={handleClearSearch}
        placeholder="Search by keyword, duedate(YYYY-MM-DD), priority, status, or tasks"
      />
      <div className="md:w-[85%]">
        {errorMessage && (
          <p className="text-red-500 mt-2 sm:text-center md:text-left">
            {errorMessage}
          </p>
        )}
      </div>
      {goals.length > 0 && ( // Check if there are goals available
        <button
          onClick={toggleDisplayFormat}
          className="mt-4 bg-blue-600 text-white px-4 py-2 rounded-md focus:outline-none hover:bg-blue-600"
        >
          {displayFormat === 'card' ? (
            <>
              <FiGrid className="inline-block mr-2 font-extrabold" />
              Switch to Table View
            </>
          ) : (
            <>
              <FiList className="inline-block mr-2 font-extrabold" />
              Switch to Card View
            </>
          )}
        </button>
      )}
      {searchResultCount > 0 && (
        <div className="md:w-[85%]">
          <p className="text-lg font-bold mt-4 sm:text-center md:text-left">
            Returned {searchResultCount} results for: {displayedSearchTerm}
          </p>
        </div>
      )}
      {searchTriggered &&
        searchTerm.trim() !== '' &&
        searchResultCount === 0 && (
          <div className="md:w-[85%]">
            <p className="text-lg text-reds font-bold mt-4 sm:text-center md:text-left">
              No matching goals found for: {displayedSearchTerm}
            </p>
          </div>
        )}
      {displayFormat === 'card' ? renderCardFormat() : renderTableFormat()}{' '}
      {/* Render based on current display format */}
      {totalPages > 1 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={handlePageChange}
        />
      )}
    </div>
  );
}
