import React, { useState, useEffect, useCallback } from 'react';
import QuoteCard from './QuoteCard';
import { useUser } from "@auth0/nextjs-auth0/client";
import debounce from 'lodash.debounce';

interface Quote {
  _id: string;
  quoteText: string;
  authorName: string;
  tags: string[];
  backgroundColor: string;
  likes: string[];
}

const ExploreQuotes: React.FC = () => {
  const { user } = useUser();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [gradient, setGradient] = useState<string>("bg-gradient-to-r from-purple-900 to-blue-900");

  const fetchQuotes = useCallback(async (page: number) => {
    try {
      const res = await fetch(`/api/quotes?random=true&page=${page}`);
      if (res.ok) {
        const data = await res.json();
        setQuotes(prevQuotes => [...prevQuotes, ...data.quotes]);
        if (data.quotes.length === 0) {
          setHasMore(false);
        }
      } else {
        setError("Failed to fetch quotes");
      }
    } catch (error) {
      setError("Error fetching quotes");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQuotes(page);
  }, [page, fetchQuotes]);

  useEffect(() => {
    const gradients = [
      "bg-gradient-to-r from-blue-500 to-teal-500",
      "bg-gradient-to-r from-blue-400 to-indigo-500",
      "bg-gradient-to-r from-blue-600 to-gray-600",
      "bg-gradient-to-r from-blue-300 to-blue-600",
      "bg-gradient-to-r from-cyan-400 to-blue-500",
      "bg-gradient-to-r from-blue-200 to-blue-400",
      "bg-gradient-to-r from-blue-700 to-blue-900",
      "bg-gradient-to-r from-sky-400 to-blue-500",
      "bg-gradient-to-r from-blue-500 to-purple-500",
      "bg-gradient-to-r from-blue-600 to-pink-400"
    ];

    const randomGradient = gradients[Math.floor(Math.random() * gradients.length)];
    setGradient(randomGradient);
  }, []);

  const handleScroll = debounce(() => {
    if (window.innerHeight + document.documentElement.scrollTop !== document.documentElement.offsetHeight || loading) {
      return;
    }
    if (hasMore) {
      setPage(prevPage => prevPage + 1);
    }
  }, 200);

  useEffect(() => {
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [handleScroll]);

  if (loading && quotes.length === 0) {
    return <p>Loading...</p>;
  }

  return (
    <div className={`min-h-screen ${gradient} flex flex-col items-center font-body`}>
      <div className="bg-white m-4 rounded-lg shadow-lg overflow-hidden w-full max-w-2xl p-8">
        <h1 className="text-4xl font-bold text-center font-heading text-gray-900 mb-8">Explore Quotes</h1>
        {error && <p className="text-red-500 text-center mb-4">{error}</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {quotes.map((quote) => (
            <div
              key={quote._id}
              className={`p-4 rounded-lg shadow-lg ${quote.backgroundColor || 'bg-gray-500'} text-white`}
            >
              <QuoteCard quote={quote} showEditAndDelete={false} />
            </div>
          ))}
        </div>
        {loading && <p className="text-center mt-4">Loading more...</p>}
      </div>
    </div>
  );
};

export default ExploreQuotes;
