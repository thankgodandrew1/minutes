import DOMPurify from 'dompurify';
import { useState } from 'react';
import axios from 'axios';
import 'react-quill-new/dist/quill.snow.css';
import { WithContext as ReactTags } from 'react-tag-input';
import { useUser } from '@/lib/auth/client';
// import { useRouter } from 'next/router';n

import ReactQuill from 'react-quill-new';
import { FaCheckCircle } from 'react-icons/fa';

interface Entry {
  _id: string;
  userId: string;
  title: string;
  description: string;
  content: string;
  date: string;
  tags: string[];
}

const journalSuggestionsTags = [
  { id: '1', text: 'Work' },
  { id: '2', text: 'Travel' },
  { id: '3', text: 'Family' },
  { id: '4', text: 'Health' },
  { id: '5', text: 'Fitness' },
  { id: '6', text: 'Food' },
  { id: '7', text: 'Hobbies' },
  { id: '8', text: 'Emotions' },
  { id: '9', text: 'Goals' },
  { id: '10', text: 'Dreams' },
  { id: '11', text: 'Challenges' },
  { id: '12', text: 'Gratitude' },
  { id: '13', text: 'Mindfulness' },
  { id: '14', text: 'Reflections' },
  { id: '15', text: 'Inspiration' },
  { id: '16', text: 'Learning' },
  { id: '17', text: 'Books' },
  { id: '18', text: 'Movies' },
  { id: '19', text: 'Music' },
  { id: '20', text: 'Art' },
  { id: '21', text: 'Creativity' },
  { id: '22', text: 'Nature' },
  { id: '23', text: 'Technology' },
  { id: '24', text: 'Relationships' },
  { id: '25', text: 'Socializing' },
  { id: '26', text: 'Productivity' },
  { id: '27', text: 'Self-care' },
  { id: '28', text: 'Achievements' },
  { id: '29', text: 'Failures' },
  { id: '30', text: 'Journey' },
  { id: '31', text: 'Love' },
];

// const parseHTMLContent = (htmlContent: string): string => {
//   const parser = new DOMParser();
//   const parsedHtml = parser.parseFromString(htmlContent, 'text/html');

//   // his function Applies TailwindCSS classes to specific elements in reactb quill
//   parsedHtml.querySelectorAll('h2').forEach((element) => {
//     element.classList.add('text-xl', 'font-medium', 'text-left');
//   });

//   parsedHtml.querySelectorAll('h3').forEach((element) => {
//     element.classList.add('text-lg', 'font-medium', 'text-left');
//   });

//   parsedHtml.querySelectorAll('h4').forEach((element) => {
//     element.classList.add('text-lg', 'font-medium', 'text-left');
//   });

//   parsedHtml.querySelectorAll('sub').forEach((element) => {
//     element.classList.add('text-xs', 'text-red-500');
//   });

//   parsedHtml.querySelectorAll('sup').forEach((element) => {
//     element.classList.add('text-xs', 'text-blue-500');
//   });

//   parsedHtml.querySelectorAll('ol').forEach((element) => {
//     element.classList.add('ml-4', 'list-decimal');
//   });

//   // parsedHtml.querySelectorAll('li').forEach((element) => {
//   //   element.classList.add('list-disc',);
//   // });
//   parsedHtml.querySelectorAll('ul').forEach((element) => {
//     element.classList.add('ml-4', 'mb-4');
//   });
//   parsedHtml.querySelectorAll('blockquote').forEach((element) => {
//     element.classList.add('border-l-4', 'pl-4', 'italic', 'text-gray-400', 'my-2');
//   });

//   parsedHtml.querySelectorAll('pre').forEach((preElement) => {
//     preElement.classList.add('bg-gray-200', 'p-4', 'rounded', 'text-sm');
//     preElement.style.whiteSpace = 'pre-wrap';
//     preElement.style.overflowX = 'auto';
//   });

//   parsedHtml.querySelectorAll('a').forEach((element) => {
//     element.classList.add('h-8', 'w-8', 'underline');
//   });

//   parsedHtml.querySelectorAll('p').forEach((element) => {
//     element.classList.add('text-[17px]');
//   });

// parsedHtml.querySelectorAll('img').forEach((imgElement) => {
//   // imgElement.classList.add( 'py-3');
//   imgElement.style.width = 'auto';
//   imgElement.style.height = '550px';
// });

// parsedHtml.querySelectorAll('iframe').forEach((iframe) => {
//   // iframe.classList.add('mx-auto');
//   iframe.style.width = '55%';
//    iframe.style.height = '300px';
// });

//   return DOMPurify.sanitize(parsedHtml.body.innerHTML);
// };

export default function EntryCreation() {
  const { user, isLoading } = useUser();
  // const router = useRouter();
  const [error, setError] = useState<string>('');
  const [creatingEntry, setCreatingEntry] = useState(false);
  const [newEntryTitle, setNewEntryTitle] = useState('');
  const [newEntryDescription, setNewEntryDescription] = useState('');
  const [newEntryContent, setNewEntryContent] = useState('');
  const [newEntryDate, setNewEntryDate] = useState('');
  const [newEntryTags, setNewEntryTags] = useState<
    { id: string; text: string }[]
  >([]);
  const [successMessage, setSuccessMessage] = useState<string>('');
  // const [entries, setEntries] = useState<Entry[]>([]);

  // const fetchEntries = useCallback(async () => {
  //   if (user) {
  //     try {
  //       const res = await fetch(/api/entries?userSub=${user.sub}, {
  //         method: 'GET',
  //         headers: {
  //           'Content-Type': 'application/json',
  //         }
  //       });

  //       if (res.ok) {
  //         const data = await res.json();
  //         setEntries(data.entries);
  //       } else {
  //         console.error('Failed to fetch journal entries');
  //       }
  //     } catch (error) {
  //       console.error('Error fetching journal entries:', error);
  //     }
  //   }
  // }, [user]);

  // useEffect(() => {
  //   // if (!isLoading && !user) {
  //   //   console.error('User is not authenticated');
  //   //   router.push('/index');
  //   // } user, isLoading, router,
  //   fetchEntries();
  // }, [fetchEntries]);

  const createEntry = async () => {
    if (!user) {
      console.error('User is not authenticated');
      return;
    }

    if (
      !newEntryTitle ||
      !newEntryDescription ||
      !newEntryContent ||
      !newEntryDate ||
      newEntryTags.length === 0
    ) {
      setError('Please fill in all fields!');
      return;
    }
    setCreatingEntry(true);
    setError('');
    const tagStrings = newEntryTags.map((tag) => tag.text);
    try {
      const response = await axios.post('/api/entries', {
        userSub: user.sub,
        title: newEntryTitle,
        description: newEntryDescription,
        content: newEntryContent,
        date: new Date(newEntryDate).toISOString().split('T')[0],
        tags: tagStrings,
      });

      if (response.status === 201) {
        // await fetchEntries();
        setNewEntryTitle('');
        setNewEntryDescription('');
        setNewEntryContent('');
        setNewEntryDate('');
        setNewEntryTags([]);
        setCreatingEntry(false);
        setSuccessMessage('Entry created successfully!');

        setTimeout(() => {
          setSuccessMessage('');
        }, 5000);
      } else {
        console.error('Failed to create entry');
      }
    } catch (error) {
      console.error('Error creating entry:', error);
      setCreatingEntry(false);
    }
  };

  const modules = {
    toolbar: [
      [{ header: [false, 2, 3, 4] }],
      [
        'bold',
        'italic',
        'underline',
        'strike',
        { color: 'Text Color' },
        { background: 'Background Color' },
      ],
      [{ script: 'sub' }, { script: 'super' }],
      [
        { list: 'ordered' },
        { list: 'bullet' },
        { indent: '-1' },
        { indent: '+1' },
      ],
      ['blockquote', 'code-block'],
      ['link', 'image', 'video', 'audio'],
      ['clean'],
    ],
  };
  return (
    <div>
      <div className="p-4 bg-gradient-to-bl from-milk to-blue-200 rounded-md font-body mt-4 relative">
        <h2 className="text-2xl font-bold mb-4 font-heading">
          Create New Journal Entry
        </h2>
        {error && (
          <p className="w-fit text-reds rounded bg-white font-bold p-1 mb-2 text-lg">
            {error}
          </p>
        )}
        <input
          type="text"
          placeholder="Title"
          value={newEntryTitle}
          onChange={(e) => setNewEntryTitle(e.target.value)}
          className="w-full border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        <input
          type="text"
          placeholder="Add entry description"
          value={newEntryDescription}
          onChange={(e) => setNewEntryDescription(e.target.value)}
          className="w-full border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        {typeof window !== 'undefined' && (
          <ReactQuill
            value={newEntryContent}
            onChange={setNewEntryContent}
            placeholder="Write your journal entry..."
            className="bg-white rounded-md mb-4 focus:outline-none focus:border-blue-500 p-2"
            modules={modules}
          />
        )}
        <input
          type="date"
          name="date"
          value={newEntryDate}
          onChange={(e) => setNewEntryDate(e.target.value)}
          className="w-full md:w-[12%] border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />

        <div className="my-tags-container">
          <ReactTags
            tags={newEntryTags.map((tag) => ({
              id: tag.id,
              text: tag.text,
              className: 'my-tag-class',
            }))}
            suggestions={journalSuggestionsTags.map((suggestion) => ({
              id: suggestion.id,
              text: suggestion.text,
              className: 'my-suggestion-class',
            }))}
            handleDelete={(index) => {
              const tagsCopy = [...newEntryTags];
              tagsCopy.splice(index, 1);
              setNewEntryTags(tagsCopy);
            }}
            handleAddition={(tag) => {
              const newTag = {
                id: crypto.randomUUID(),
                text: tag.text,
                className: 'my-tag-class',
              };
              setNewEntryTags([...newEntryTags, newTag]);
            }}
            handleDrag={(tag, currPos, newPos) => {
              const newTags = [...newEntryTags];
              const newTag = newTags.splice(currPos, 1)[0];
              newTags.splice(newPos, 0, newTag);
              setNewEntryTags(newTags);
            }}
            placeholder="Press enter to add a tag"
            classNames={{
              tags: 'my-tags',
              tagInput: 'my-tag-input',
              tagInputField: 'my-tag-input-field',
              selected: 'my-selected-tag',
              tag: 'my-tag',
              remove: 'my-tag-remove',
              suggestions: 'my-tag-suggestions',
              activeSuggestion: 'my-active-suggestion',
              editTagInput: 'my-edit-tag-input',
              editTagInputField: 'my-edit-tag-input-field',
              clearAll: 'my-clear-all-tags',
            }}
          />
        </div>

        <button
          onClick={createEntry}
          disabled={creatingEntry}
          className="w-full md:text-left md:w-fit bg-blue-700 text-white rounded-md px-4 py-2 mt-4 hover:bg-blue-800 transition duration-300 flex items-center justify-center space-x-2"
        >
          {creatingEntry ? (
            <>
              <FaCheckCircle />
              <span>Adding Entry...</span>
            </>
          ) : (
            <>
              <FaCheckCircle />
              <span>Create Entry</span>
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

      {/* <h2 className="text-3xl font-semibold mb-6 p-3 text-center w-fit rounded-[10px] mt-[20px]">{user? user.name : 'user'}&apos;s Journal Entry</h2>
    
     {entries.length === 0 ? (
       <p>Hello {user ? user.name : 'user'}, you are yet to create a Journal Entry. Create one!</p>
     ) : (
      // bg-gradient-to-r from-blue-400 to-blue-500
      <div className="grid sm:grid-cols-1 gap-4">
        {entries.map((entry) => (
          <div key={entry._id} className="border shadow-lg p-7 rounded-[7px]">
          <p className='text-[20px] font-bold'>Entry Tags: {entry.tags.join(', ')}</p>
          <p className='pb-4 text-[17px] font-bold'>Date: {entry.date}</p>
          <p className='pb-4 text-[17px] font-bold'>Description: {entry.description}</p>
          <hr></hr>
          <h2 className="text-[27px] font-bold mb-4">{entry.title}</h2>
          <div dangerouslySetInnerHTML={{ __html: parseHTMLContent(entry.content) }} />
          </div>
        ))}
      </div>

      )} */}
    </div>
  );
}
