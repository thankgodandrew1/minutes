import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AiOutlineCheckCircle } from 'react-icons/ai';
import { useUser } from '@auth0/nextjs-auth0/client';
import LoadingSpinner from '../../LoadingSpinner';
import Pagination from '../../Pagination';
import { useRouter } from 'next/router';
import SearchBar from './SearchBar';
import QuoteCard from './QuoteCard';

interface Quote {
  _id: string;
  userId: string;
  quoteText: string;
  authorName: string;
  tags: string[];
  backgroundColor: string;
  likes: string[];
}

const MyQuotes: React.FC = () => {
  const { user } = useUser();
  const [state, setState] = useState({
    quotes: [] as Quote[],
    searchQuery: '',
    searchBy: 'quoteText',
    currentPage: 1,
    loading: true,
    quoteDeleted: false,
  });
  const [gradient, setGradient] = useState<string>(
    'bg-gradient-to-r from-purple-900 to-blue-900'
  );
  const router = useRouter();

  const fetchQuotes = useCallback(async () => {
    setState((prevState) => ({ ...prevState, loading: true }));
    if (user) {
      try {
        const res = await fetch(`/api/quotes?userSub=${user.sub}`);
        if (res.ok) {
          const data = await res.json();
          setState((prevState) => ({
            ...prevState,
            quotes: data.quotes,
            loading: false,
          }));
        } else {
          console.error('Failed to fetch quotes');
        }
      } catch (error) {
        console.error('Error fetching quotes:', error);
      }
    }
    setState((prevState) => ({ ...prevState, loading: false }));
  }, [user]);

  useEffect(() => {
    fetchQuotes();
  }, [fetchQuotes]);

  useEffect(() => {
    if (state.quoteDeleted) {
      const timer = setTimeout(() => {
        setState((prevState) => ({
          ...prevState,
          quoteDeleted: false,
        }));
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [state.quoteDeleted]);

  useEffect(() => {
    const gradients = [
      'bg-gradient-to-r from-blue-500 to-teal-500',
      'bg-gradient-to-r from-blue-400 to-indigo-500',
      'bg-gradient-to-r from-blue-600 to-gray-600',
      'bg-gradient-to-r from-blue-300 to-blue-600',
      'bg-gradient-to-r from-cyan-400 to-blue-500',
      'bg-gradient-to-r from-blue-200 to-blue-400',
      'bg-gradient-to-r from-blue-700 to-blue-900',
      'bg-gradient-to-r from-sky-400 to-blue-500',
      'bg-gradient-to-r from-blue-500 to-purple-500',
      'bg-gradient-to-r from-blue-600 to-pink-400',
    ];

    const randomGradient =
      gradients[Math.floor(Math.random() * gradients.length)];
    setGradient(randomGradient);
  }, []);

  const handlePageChange = useCallback((page: number) => {
    setState((prevState) => ({ ...prevState, currentPage: page }));
  }, []);

  const handleSearchChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setState((prevState) => ({
        ...prevState,
        searchQuery: event.target.value,
        currentPage: 1,
      }));
    },
    []
  );

  const handleSearchByChange = useCallback((value: string) => {
    setState((prevState) => ({ ...prevState, searchBy: value }));
  }, []);

  const itemsPerPage = 9;

  const filteredQuotes = useMemo(() => {
    return state.quotes.filter((quote: Quote) => {
      if (state.searchBy === 'authorName') {
        return quote.authorName
          .toLowerCase()
          .includes(state.searchQuery.toLowerCase());
      } else if (state.searchBy === 'tags') {
        return quote.tags.some((tag: string) =>
          tag.toLowerCase().includes(state.searchQuery.toLowerCase())
        );
      } else {
        return quote.quoteText
          .toLowerCase()
          .includes(state.searchQuery.toLowerCase());
      }
    });
  }, [state.quotes, state.searchQuery, state.searchBy]);

  const totalSearchResults = filteredQuotes.length;
  const defaultText = `You have ${state.quotes.length} quotes.`;

  return (
    <div
      className={`min-h-screen ${gradient} flex flex-col font-body justify-center items-center`}
    >
      <div className="bg-white md:my-7 m-4 rounded-lg shadow-lg overflow-hidden w-full max-w-3xl p-8">
        <h1 className="text-4xl font-bold text-center font-heading text-gray-900 mb-8">
          My Quotes
        </h1>
        {state.loading ? (
          <LoadingSpinner isLoading={state.loading} />
        ) : (
          <>
            {state.quotes.length === 0 ? (
              <p className="text-lg text-center text-gray-700">
                You haven't created any quotes yet.{' '}
                <span
                  className="text-blue-500 cursor-pointer"
                  onClick={() => router.push('/create-quote')}
                >
                  Create one!
                </span>
              </p>
            ) : (
              <>
                <SearchBar
                  searchQuery={state.searchQuery}
                  handleSearchChange={handleSearchChange}
                  searchBy={state.searchBy}
                  handleSearchByChange={handleSearchByChange}
                />
                <p className="mt-4 text-gray-700">
                  {state.searchQuery
                    ? `Returned ${totalSearchResults} result${totalSearchResults !== 1 ? 's' : ''} for: ${state.searchQuery}`
                    : defaultText}
                </p>
                <div className="text-white grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredQuotes
                    .slice(
                      (state.currentPage - 1) * itemsPerPage,
                      state.currentPage * itemsPerPage
                    )
                    .map((quote: Quote) => (
                      <div
                        key={quote._id}
                        className={`p-4 rounded-lg shadow-lg ${quote.backgroundColor} text-white`}
                      >
                        <QuoteCard
                          quote={quote}
                          onDelete={(deletedQuoteId: string) => {
                            setState((prevState) => ({
                              ...prevState,
                              quotes: prevState.quotes.filter(
                                (q) => q._id !== deletedQuoteId
                              ),
                              quoteDeleted: true,
                            }));
                          }}
                          showEditAndDelete={true}
                        />
                      </div>
                    ))}
                </div>
                {totalSearchResults > itemsPerPage && (
                  <div className="p-4 mb-2 bg-gradient-to-r from-blue-700 to-purple-700 rounded">
                    <Pagination
                      currentPage={state.currentPage}
                      totalPages={Math.ceil(totalSearchResults / itemsPerPage)}
                      onPageChange={handlePageChange}
                    />
                  </div>
                )}
                {state.quoteDeleted && (
                  <div className="font-body text-semibold flex items-center absolute top-[90px] right-0 mr-4 bg-green-700 text-white p-1 rounded shadow-md animate-slide-in-right ">
                    Quote deleted successfully!
                    <AiOutlineCheckCircle className="ml-1" />
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default MyQuotes;
