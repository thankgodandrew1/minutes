import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useUser } from '@auth0/nextjs-auth0/client';
import axios from 'axios';

interface Quote {
  _id: string;
  userId: string;
  quoteText: string;
  authorName: string;
  tags: string[];
  backgroundColor: string;
}

interface EditQuoteProps {
  quoteId: string;
  onEdit: (updatedQuote: Quote) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}

const EditQuote: React.FC<EditQuoteProps> = ({
  quoteId,
  onEdit,
  onCancel,
  onSuccess,
}) => {
  const [quoteText, setQuoteText] = useState<string>('');
  const [authorName, setAuthorName] = useState<string>('');
  const [tags, setTags] = useState<string>('');
  const [preview, setPreview] = useState<string>('');
  const [backgroundGradient, setBackgroundGradient] = useState<string>(
    'bg-gradient-to-br from-blue-400 to-blue-600'
  );
  const [previewBackground, setPreviewBackground] = useState<string>(
    'bg-gradient-to-br from-blue-400 to-blue-600'
  );
  const { user } = useUser();
  const [editingQuote, setEditingQuote] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (user && quoteId) {
          const response = await fetch(
            `/api/quotes?quoteId=${quoteId}&userSub=${user.sub}`,
            {
              method: 'GET',
              headers: {
                'Content-Type': 'application/json',
              },
            }
          );
          if (!response.ok) {
            throw new Error(`Failed to fetch quote: ${response.statusText}`);
          }

          const { quote } = await response.json();
          if (quote !== null) {
            setQuoteText(quote.quoteText);
            setAuthorName(quote.authorName);
            setTags(quote.tags.join(', '));
            setPreviewBackground(quote.backgroundColor);
          } else {
            setError('Quote not found');
          }
        }
      } catch (error) {
        console.error('Error fetching quote:', error);
        setError('Failed to fetch quote');
      }
    };
    fetchData();
  }, [user, quoteId]);

  const handleInputChange =
    (setter: React.Dispatch<React.SetStateAction<string>>) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setter(event.target.value);
    };

  const handlePublish = async () => {
    if (!user || !user.sub) {
      console.error('User is not authenticated');
      return;
    }

    if (!quoteText || !authorName || !tags) {
      setError('Please fill in all fields!');
      return;
    }

    setEditingQuote(true);
    setError('');
    try {
      const res = await axios.put(`/api/quotes/${quoteId}`, {
        userSub: user.sub,
        quoteText,
        authorName,
        tags: tags.split(',').map((tag) => tag.trim()),
        backgroundColor: previewBackground,
      });

      if (res.status === 200) {
        onEdit({
          _id: quoteId,
          userId: user.sub,
          quoteText,
          authorName,
          tags: tags.split(',').map((tag) => tag.trim()),
          backgroundColor: previewBackground,
        });
        setEditingQuote(false);
        setSuccessMessage('Quote edited successfully!');
        onSuccess('Quote edited successfully!');

        setTimeout(() => {
          setSuccessMessage('');
        }, 5000);
      } else {
        setError('Failed to edit quote');
      }
    } catch (error) {
      console.error('Error editing quote:', error);
      setError('Error editing quote');
    } finally {
      setEditingQuote(false);
    }
  };

  const handlePreview = () => {
    setPreview(`"${quoteText}"`);
  };

  return (
    <div
      className={`${backgroundGradient} min-h-screen p-3 md:p-9 flex font-body flex-col justify-center items-center`}
    >
      <div className="container mx-auto p-6 bg-white rounded-lg shadow-lg">
        <motion.h1
          initial={{ opacity: 0, y: -50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-3xl font-bold text-center mb-6 font-heading"
        >
          Edit Your Quote
        </motion.h1>
        {error && (
          <p className="text-red-600 bg-milk w-fit p-2 rounded text-lg animate-pulse">
            {error}
          </p>
        )}
        <div className="block md:grid md:grid-cols-2 md:gap-6">
          <div>
            <label className="block mb-2 text-base font-semibold">
              Quote Text
            </label>
            <textarea
              className="w-full p-4 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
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
              className="w-full p-4 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
              value={authorName}
              onChange={handleInputChange(setAuthorName)}
              placeholder="Enter author name..."
            />
          </div>
          <div>
            <label className="block mb-2 text-base font-semibold">
              Tags (comma-seperated)
            </label>
            <input
              type="text"
              className="w-full p-4 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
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
              className={`p-4 border border-gray-300 rounded-lg text-white font-medium ${previewBackground}`}
            >
              <p className="text-xl font-bold mb-2">{preview}</p>
              <p className="text-base text-white">- {authorName}</p>
            </motion.div>
          </div>
          <div className="flex justify-start">
            {['blue', 'green', 'yellow', 'purple'].map((color) => (
              <button
                key={color}
                onClick={() =>
                  setPreviewBackground(
                    `bg-gradient-to-br from-${color}-400 to-${color}-600`
                  )
                }
                className={`w-9 h-9 rounded-full bg-gradient-to-br from-${color}-400 to-${color}-600 m-2 outline-slate-500`}
              />
            ))}
          </div>
          <div className="md:col-span-2 grid grid-cols-1 gap-3 md:flex md:justify-start">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="px-6 py-3 text-white bg-blue-500 m-2 md:m-0 rounded-lg shadow-md hover:bg-blue-600 transition duration-300"
              onClick={handlePreview}
            >
              Preview
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="px-6 py-3 text-white bg-green-500 rounded-lg shadow-md hover:bg-green-600 transition duration-300"
              onClick={handlePublish}
              disabled={editingQuote}
            >
              {editingQuote ? 'Saving Changes...' : 'Save Changes'}
            </motion.button>
            {successMessage && (
              <div className="flex items-center absolute top-[-26px] right-0 mr-4 mt-[130px] bg-green-700 text-white p-1 rounded shadow-md animate-slide-in-right font-semibold">
                {successMessage}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-center items-center">
        {['blue', 'green', 'yellow', 'purple'].map((color) => (
          <button
            key={color}
            onClick={() =>
              setBackgroundGradient(
                `bg-gradient-to-br from-${color}-400 to-${color}-600`
              )
            }
            className={`w-11 h-11 rounded-full bg-gradient-to-br from-${color}-400 to-${color}-600 m-2 outline-slate-500`}
          />
        ))}
      </div>
    </div>
  );
};

export default EditQuote;
