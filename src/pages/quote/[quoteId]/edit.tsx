import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import { useUser } from '@auth0/nextjs-auth0/client';
import LoadingSpinner from '@/components/LoadingSpinner';
import { motion } from 'framer-motion';
import Head from 'next/head';
import Layout from '@/components/Layout';
import { FaCheckCircle } from 'react-icons/fa';

const EditQuotePage: React.FC = () => {
  const router = useRouter();
  const { quoteId } = router.query;
  const { user } = useUser();
  const [quoteText, setQuoteText] = useState<string>('');
  const [authorName, setAuthorName] = useState<string>('');
  const [tags, setTags] = useState<string>('');
  const [backgroundGradient, setBackgroundGradient] = useState<string>(
    'bg-gradient-to-br from-blue-400 to-blue-600'
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [creatingQuote, setCreatingQuote] = useState<boolean>(false);
  const [isModified, setIsModified] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string>('');

  useEffect(() => {
    const fetchQuote = async () => {
      if (!user || !quoteId) return;

      try {
        const res = await fetch(
          `/api/quotes?quoteId=${quoteId}&userSub=${user.sub}`
        );
        if (!res.ok) throw new Error('Failed to fetch quote');

        const { quote } = await res.json();
        setQuoteText(quote.quoteText);
        setAuthorName(quote.authorName);
        setTags(quote.tags.join(', '));
        setBackgroundGradient(quote.backgroundColor);
        setLoading(false);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'An unexpected error occurred'
        );
        setLoading(false);
      }
    };

    fetchQuote();
  }, [user, quoteId]);

  const handleInputChange =
    (setter: React.Dispatch<React.SetStateAction<string>>) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setter(event.target.value);
      setIsModified(true);
    };

  const validateQuote = () => {
    if (!quoteText || !authorName || !tags) {
      setError('Please fill in all fields!');
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!user || !quoteId) {
      console.error('Edit ID or user is undefined');
      return;
    }

    if (!validateQuote()) {
      return;
    }

    setCreatingQuote(true);
    try {
      const res = await fetch(
        `/api/quotes?quoteId=${quoteId}&userSub=${user.sub}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            quoteText,
            authorName,
            tags: tags.split(',').map((tag) => tag.trim()),
            backgroundColor: backgroundGradient,
          }),
        }
      );

      if (res.status === 200) {
        setSuccessMessage('Quote edited successfully!');
        setTimeout(() => {
          router.push('/my-quotes');
        }, 2000);
      } else {
        console.error('Failed to save quote');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `Failed to save quote: ${err.message}`
          : 'An unexpected error occurred'
      );
    } finally {
      setCreatingQuote(false);
    }
  };

  const handleCancel = () => {
    router.push('/my-quotes');
  };

  if (loading) return <LoadingSpinner isLoading={loading} />;

  return (
    // <div>
    <Layout>
      <Head>
        <title>Edit Quote Page</title>
        <meta
          name="description"
          content="User Quote Edit Page | Minutes Website"
        />
      </Head>
      <div
        className={`${backgroundGradient} min-h-screen p-3 md:p-9 flex font-heading flex-col justify-center items-center`}
      >
        <div className="container mx-auto p-6 bg-white rounded-lg shadow-lg">
          <motion.h1
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-3xl font-bold text-center mb-6 font-heading"
          >
            Edit Quote
          </motion.h1>
          {error && (
            <p className="text-red-600 bg-milk w-fit p-2 rounded text-lg animate-pulse">
              {error}
            </p>
          )}
          <div className="block md:grid md:grid-cols-2 md:gap-6 font-heading">
            <div>
              <label className="block mb-2 text-base font-semibold">
                Quote Text
              </label>
              <textarea
                className="w-full p-4 border border-gray-300 font-body rounded-lg focus:outline-none focus:border-blue-500"
                rows={5}
                value={quoteText}
                onChange={handleInputChange(setQuoteText)}
                placeholder="Enter your quote text..."
              />
            </div>
            <div>
              <label className="block mb-2 text-base font-semibold">
                Author Name
              </label>
              <input
                type="text"
                className="w-full p-4 border border-gray-300 rounded-lg font-body focus:outline-none focus:border-blue-500"
                value={authorName}
                onChange={handleInputChange(setAuthorName)}
                placeholder="Enter author name..."
              />
            </div>
            <div>
              <label className="block mb-2 text-base font-semibold">Tags</label>
              <input
                type="text"
                className="w-full p-4 border border-gray-300 rounded-lg font-body focus:outline-none focus:border-blue-500"
                value={tags}
                onChange={handleInputChange(setTags)}
                placeholder="Enter tags (comma-separated)..."
              />
            </div>
            <div className="col-span-2 text-left">
              <motion.h2
                initial={{ opacity: 0, y: -50 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="text-lg font-semibold mb-2 mt-2 font-heading text-left"
              >
                Preview
              </motion.h2>
              <motion.div
                initial={{ opacity: 0, y: -50 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className={`p-4 border border-gray-300 rounded-lg font-body text-white ${backgroundGradient}`}
              >
                {`"${quoteText}"`}
              </motion.div>
              <div className="flex mt-4">
                <button
                  className={`bg-blue-600 mr-2 hover:bg-blue-700 text-white font-bold font-heading py-2 px-4 rounded-lg focus:outline-none ${creatingQuote ? 'opacity-50 cursor-not-allowed' : ''}`}
                  onClick={handleSave}
                  disabled={!isModified || creatingQuote}
                >
                  {creatingQuote ? 'Saving...' : 'Save'}
                </button>
                <button
                  className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 font-heading rounded-lg focus:outline-none"
                  onClick={handleCancel}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
          {successMessage && (
            <motion.div
              initial={{ opacity: 0, y: -50 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="fixed bottom-14  bg-green-700 text-white rounded shadow-lg font-mono
               text-semibold flex items-centertop-[-26px] left-2 p-1 "
            >
              {successMessage}
              <FaCheckCircle className="ml-1 mt-1" />
            </motion.div>
          )}
        </div>
      </div>
      {/* </div> */}
    </Layout>
  );
};

export default EditQuotePage;
