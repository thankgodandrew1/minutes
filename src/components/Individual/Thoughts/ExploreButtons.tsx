import React from 'react';
import { FaFacebook, FaCopy, FaVolumeUp } from 'react-icons/fa';
import { FaXTwitter } from 'react-icons/fa6';

interface DQuote {
  quoteContent: string;
  authorName: string;
}

export default function ExploreButtons({ quoteContent, authorName }: DQuote) {
  const tweetUrl = `https://twitter.com/intent/tweet?text=${quoteContent} - ${authorName}`;
  const isClient = typeof window !== 'undefined';

  let facebookShareUrl = '';
  if (isClient) {
    facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${window.location.href}`;
  }

  const copyToClipboard = () => {
    if (isClient) {
      navigator.clipboard.writeText(`${quoteContent} - ${authorName}`);
      alert('Quote copied to clipboard!');
    }
  };

  const speakQuote = () => {
    if (isClient) {
      const speech = new SpeechSynthesisUtterance(
        `${quoteContent} by ${authorName}`
      );
      window.speechSynthesis.speak(speech);
    }
  };

  return (
    <div className="mt-2 rounded flex items-center p-2 bg-transparent">
      {/* Twitter button */}
      <a
        href={tweetUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-black my-1 mx-2 h-12 w-12 flex items-center justify-center rounded-full 
                   bg-white shadow-lg hover:bg-black hover:text-white transition-all duration-200"
      >
        <FaXTwitter className="text-xl" />
      </a>

      {/* Facebook button */}
      {isClient && (
        <a
          href={facebookShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-700 my-1 mx-2 h-12 w-12 flex items-center justify-center rounded-full 
                     bg-white shadow-lg hover:bg-blue-700 hover:text-white transition-all duration-200"
        >
          <FaFacebook className="text-xl" />
        </a>
      )}

      {/* Copy button */}
      <button
        onClick={copyToClipboard}
        className="text-gray-500 my-1 mx-2 h-12 w-12 flex items-center justify-center rounded-full 
                   bg-white shadow-lg hover:bg-gray-500 hover:text-white transition-all duration-200"
      >
        <FaCopy className="text-xl" />
      </button>

      {/* Voice button */}
      <button
        onClick={speakQuote}
        className="text-purple-500 my-1 mx-2 h-12 w-12 flex items-center justify-center rounded-full 
                   bg-white shadow-lg hover:bg-purple-500 hover:text-white transition-all duration-200"
      >
        <FaVolumeUp className="text-xl" />
      </button>
    </div>
  );
}
