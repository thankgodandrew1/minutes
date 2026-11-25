import DOMPurify from 'dompurify';
import { useState, useEffect, useCallback } from 'react';
// import { useRouter } from 'next/router';
// import Link from 'next/link';
// import axios from 'axios';
import { useUser } from '@/lib/auth/client';
// import Image from 'next/image';
import LoadingSpinner from '../../LoadingSpinner';

interface Entry {
  _id: string;
  title: string;
  description: string;
  content: string;
  date: string;
  tags: string[];
}

const parseHTMLContent = (htmlContent: string): string => {
  const parser = new DOMParser();
  const parsedHtml = parser.parseFromString(htmlContent, 'text/html');

  // his function Applies TailwindCSS classes to specific elements in reactb quill
  parsedHtml.querySelectorAll('h2').forEach((element) => {
    element.classList.add('text-xl', 'font-medium', 'text-left');
  });

  parsedHtml.querySelectorAll('h3').forEach((element) => {
    element.classList.add('text-lg', 'font-medium', 'text-left');
  });

  parsedHtml.querySelectorAll('h4').forEach((element) => {
    element.classList.add('text-lg', 'font-medium', 'text-left');
  });

  parsedHtml.querySelectorAll('sub').forEach((element) => {
    element.classList.add('text-xs', 'text-red-500');
  });

  parsedHtml.querySelectorAll('sup').forEach((element) => {
    element.classList.add('text-xs', 'text-blue-500');
  });

  parsedHtml.querySelectorAll('ol').forEach((element) => {
    element.classList.add('ml-4', 'list-decimal');
  });

  // parsedHtml.querySelectorAll('li').forEach((element) => {
  //   element.classList.add('list-disc',);
  // });
  parsedHtml.querySelectorAll('ul').forEach((element) => {
    element.classList.add('ml-4', 'mb-4');
  });
  parsedHtml.querySelectorAll('blockquote').forEach((element) => {
    element.classList.add(
      'border-l-4',
      'pl-4',
      'italic',
      'text-gray-400',
      'my-2'
    );
  });

  parsedHtml.querySelectorAll('pre').forEach((preElement) => {
    preElement.classList.add('bg-gray-200', 'p-4', 'rounded', 'text-sm');
    preElement.style.whiteSpace = 'pre-wrap';
    preElement.style.overflowX = 'auto';
  });

  parsedHtml.querySelectorAll('a').forEach((element) => {
    element.classList.add('h-8', 'w-8', 'underline');
  });

  parsedHtml.querySelectorAll('p').forEach((element) => {
    element.classList.add('text-[17px]');
  });

  parsedHtml.querySelectorAll('img').forEach((imgElement) => {
    // imgElement.classList.add( 'py-3');
    imgElement.style.width = 'auto';
    imgElement.style.height = '550px';
  });

  parsedHtml.querySelectorAll('iframe').forEach((iframe) => {
    // iframe.classList.add('mx-auto');
    iframe.style.width = '55%';
    iframe.style.height = '300px';
  });

  return DOMPurify.sanitize(parsedHtml.body.innerHTML);
};

const EntryDetails = ({
  entryId,
  onContentLoad,
}: {
  entryId: string;
  onContentLoad: () => void;
}) => {
  // const router = useRouter();
  const { user } = useUser();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchEntry = useCallback(async () => {
    if (user) {
      try {
        const res = await fetch(
          `/api/entries?entryId=${entryId}&userSub=${user.sub}`,
          {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
            },
          }
        );

        if (res.ok) {
          const data = await res.json();
          setEntry(data.entry);
          onContentLoad();
        } else {
          console.error('Failed to fetch journal entry');
        }
      } catch (error) {
        console.error('Error fetching journal entry:', error);
      } finally {
        setIsLoading(false);
      }
    }
  }, [entryId, user, onContentLoad]);

  useEffect(() => {
    fetchEntry();
  }, [fetchEntry]);

  if (!entry) {
    return <LoadingSpinner isLoading={isLoading} />;
  }

  return (
    <div className="flex justify-center items-center py-3 min-h-screen lg:bg-gradient-to-br from-milk to-blue-200 font-body rounded-[.7rem]">
      <div className="w-full max-w-6xl my-3 bg-white rounded-lg shadow-lg">
        <div className="max-w-3xl mx-auto py-8 px-4">
          <h1 className="text-3xl font-bold mb-4 font-heading">
            {entry.title}
          </h1>
          <p className="text-gray-600 mb-4">Date: {entry.date}</p>
          <p className="text-gray-700 mb-6">{entry.description}</p>
          <div
            dangerouslySetInnerHTML={{
              __html: parseHTMLContent(entry.content),
            }}
          />
          <hr className="my-8 border-t-2 border-gray-300" />
          <div className="flex items-center">
            <p className="text-sm font-semibold mr-2">Entry Tags:</p>
            <div className="flex flex-wrap">
              {entry.tags.map((tag, index) => (
                <span
                  key={index}
                  className="mr-2 mb-2 px-2 py-1 bg-gray-200 text-gray-800 text-xs font-[500] font-mono rounded-md"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EntryDetails;
