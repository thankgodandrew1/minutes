import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useUser } from '@auth0/nextjs-auth0/client';
import Pagination from '../../Pagination';
import LoadingSpinner from '../../LoadingSpinner';
import SearchInput from '../../SearchInput';
import moment from 'moment';

interface Entry {
  _id: string;
  title: string;
  description: string;
  content: string;
  date: string;
  tags: string[];
}

export default function EntryList() {
  const { user } = useUser();
  const [initialEntries, setInitialEntries] = useState<Entry[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [searchResultCount, setSearchResultCount] = useState<number>(0);
  const [displayedSearchTerm, setDisplayedSearchTerm] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [searchTriggered, setSearchTriggered] = useState<boolean>(false);

  useEffect(() => {
    const fetchInitialEntries = async () => {
      if (user) {
        try {
          const res = await fetch(`/api/entries?userSub=${user.sub}`, {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
            },
          });

          if (res.ok) {
            const data = await res.json();
            setInitialEntries(data.entries); // Set initial entries when fetched
            setEntries(data.entries);
          } else {
            console.error('Failed to fetch journal entries');
          }
        } catch (error) {
          console.error('Error fetching journal entries:', error);
        } finally {
          setIsLoading(false);
        }
      }
    };

    fetchInitialEntries();
  }, [user]);
  const itemsPerPage = 10;
  const totalPages = Math.ceil(entries.length / itemsPerPage);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };
  const paginatedEntries = entries.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  );
  const handleSearch = () => {
    const disallowedCharacters = /[!@#$%^&*_+={}\[\]:;"'<>,.?/~\\|]/;

    if (disallowedCharacters.test(searchTerm)) {
      setErrorMessage('Search term contains disallowed characters.');
      return;
    }

    const searchTermLower = searchTerm.toLowerCase();

    const filteredEntries = entries.filter((entry) => {
      const containsKeyword =
        entry.description.toLowerCase().includes(searchTermLower) ||
        entry.content.toLowerCase().includes(searchTermLower) ||
        entry.title.toLowerCase().includes(searchTermLower);

      // const matchesDate = entry.date.toLowerCase().includes(searchTermLower);
        const searchDate = new Date(searchTermLower);
        const matchesDate = new Date(entry.date).getTime() === searchDate.getTime();

      const matchesTag = entry.tags.some((tag) =>
        tag.toLowerCase().includes(searchTermLower),
      );

      return containsKeyword || matchesDate || matchesTag;
    });

    setSearchResultCount(filteredEntries.length);
    setDisplayedSearchTerm(searchTerm);
    setCurrentPage(1);
    setEntries(filteredEntries);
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
    setEntries(initialEntries);
  };
  if (isLoading) {
    return <LoadingSpinner isLoading={isLoading} />;
  }

  // Check if entries are empty and display a message accordingly
  if (entries.length === 0 && searchTerm.trim() === '') {
    return (
      <div>
        <p className="text-base font-bold mt-4 animate-pulse">
          No entries found. Create one!
        </p>
      </div>
    );
  }

  // Display entries
  return (
    <div className="flex flex-col items-center font-body">
      <div className="md:w-[85%]">
        <h1 className="text-3xl font-bold sm:text-center md:text-left mt-4 font-heading">
          Entry List
        </h1>
      </div>
      <SearchInput
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        handleSearch={handleSearch}
        handleClearSearch={handleClearSearch}
        placeholder="Search by keyword, title, date(YYYY-MM-DD), or tag"
      />
      <div className="md:w-[85%]">
        {' '}
        {errorMessage && (
          <p className="text-red-500 mt-2 sm:text-center md:text-left">
            {errorMessage}
          </p>
        )}
      </div>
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
              No matching entries found for: {displayedSearchTerm}
            </p>
          </div>
        )}
      {/* {totalPages > 1 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={handlePageChange}
        />
      )} */}
      <ul className="sm:w-[94%] md:w-[85%] mt-4">
        {paginatedEntries.map((entry) => (
          <li
            key={entry._id}
            className="mb-4 bg-gradient-to-br from-blue-200 to-blue-100 rounded-lg shadow-md p-4"
          >
            <div className="m-1">
              <Link href={`/entry/${entry._id}/entry`} legacyBehavior>
                <a>
                  <h2 className="text-blue-800 underline text-lg font-extrabold ">
                    {entry.title}
                  </h2>
                </a>
              </Link>
            <p className="font-medium mt-2 mb-1 text-base">
              {entry.description}
              <span className="text-sm font-extrabold text-blue-900">
                {' '}
                ~{' '}
                {moment(entry.date).format('MMMM D, YYYY')}
              </span>
            </p>

            </div>
          </li>
        ))}
      </ul>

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
