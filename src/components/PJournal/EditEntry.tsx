import { useState, useEffect } from 'react';
import { WithContext as ReactTags } from 'react-tag-input';
import { useUser } from '@auth0/nextjs-auth0/client';
import dynamic from 'next/dynamic';
import 'react-quill/dist/quill.snow.css';

const ReactQuill = dynamic(() => import('react-quill'), {
  ssr: false,
});

interface Entry {
  _id: string;
  userId: string;
  title: string;
  description: string;
  content: string;
  date: string;
  tags: string[];
}

interface EditEntryProps {
  entryId: string;
  onEdit: (updatedEntry: Entry) => void;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}

export const EditEntry: React.FC<EditEntryProps> = ({
  entryId,
  onEdit,
  onCancel,
  onSuccess,
}) => {
  const initialEntryState: Entry = {
    _id: '',
    userId: '',
    title: '',
    description: '',
    content: '',
    date: '',
    tags: [],
  };

  const [updatedEntry, setUpdatedEntry] = useState<Entry>(initialEntryState);
  const { user } = useUser();
  const [editError, setEditError] = useState<string>('');
  const [editingEntry, setEditingEntry] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (user && entryId) {
          const response = await fetch(
            `/api/entries?entryId=${entryId}&userSub=${user.sub}`,
            {
              method: 'GET',
              headers: {
                'Content-Type': 'application/json',
              },
            },
          );
          if (!response.ok) {
            throw new Error(`Failed to fetch entry: ${response.statusText}`);
          }

          const { entry } = await response.json();
          if (entry !== null) {
            setUpdatedEntry(entry);
          } else {
            setEditError('Entry not found');
          }
        }
      } catch (error) {
        console.error('Error fetching entry:', error);
        setEditError('Failed to fetch entry');
      }
    };
    fetchData();
  }, [user, entryId]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setUpdatedEntry((prevEntry) => ({
      ...prevEntry,
      [name]: value,
    }));
  };

  const handleContentChange = (content: string) => {
    setUpdatedEntry((prevEntry) => ({
      ...prevEntry,
      content,
    }));
  };

  const validateEntry = () => {
    if (
      !updatedEntry.title ||
      !updatedEntry.description ||
      !updatedEntry.content ||
      !updatedEntry.date ||
      updatedEntry.tags.length === 0
    ) {
      setEditError('Please fill in all fields!');
      return false;
    }
    return true;
  };

  const handleEdit = async () => {
    try {
      if (!entryId || !user) {
        console.error('Edit ID or user is undefined');
        return;
      }

      if (!validateEntry()) {
        return;
      }

      setEditingEntry(true);
      const res = await fetch(
        `/api/entries?entryId=${entryId}&userSub=${user.sub}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ id: entryId, ...updatedEntry }),
        },
      );
      if (res.status === 200) {
        onEdit(updatedEntry);
        setEditingEntry(false);
        onSuccess('Entry edited successfully!');
      } else {
        console.error('Failed to update entry');
      }
    } catch (error: any) {
      console.error('Error updating entry:', error);
      setEditingEntry(false);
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
  const tagsArray = updatedEntry.tags || [];

  return (
    <div>
      <div className="p-4 bg-milk rounded-md mt-4 relative font-body">
        <h2 className="text-2xl font-bold mb-4 font-heading">
          Edit Journal Entry
        </h2>
        {editError && (
          <p className="text-reds font-bold pb-2 text-lg">{editError}</p>
        )}
        <input
          type="text"
          name="title"
          value={updatedEntry.title}
          onChange={handleInputChange}
          placeholder="Title"
          className="w-full border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        <input
          type="text"
          name="description"
          value={updatedEntry.description}
          onChange={handleInputChange}
          placeholder="Description"
          className="w-full border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        {typeof window !== 'undefined' && (
          <ReactQuill
            value={updatedEntry.content}
            onChange={handleContentChange}
            placeholder="Content"
            className="bg-white rounded-md mb-4 focus:outline-none focus:border-blue-500 p-2"
            modules={modules}
          />
        )}
        <input
          type="date"
          name="date"
          value={updatedEntry.date}
          onChange={handleInputChange}
          placeholder="Date"
          className="border rounded-md p-2 mb-4 focus:outline-none focus:border-blue-500"
        />
        <div className="my-tags-container">
          <ReactTags
            tags={tagsArray.map((text, id) => ({
              id: id.toString(),
              text,
              className: 'my-tag-class', // Ensure className is included
            }))}
            handleDelete={(index) => {
              const tagsCopy = [...tagsArray];
              tagsCopy.splice(index, 1);
              setUpdatedEntry((prevEntry) => ({
                ...prevEntry,
                tags: tagsCopy,
              }));
            }}
            handleAddition={(tag) => {
              setUpdatedEntry((prevEntry) => ({
                ...prevEntry,
                tags: [...tagsArray, tag.text],
              }));
            }}
            handleDrag={(tag, currPos, newPos) => {
              const updatedTags = [...tagsArray];
              const [removed] = updatedTags.splice(currPos, 1);
              updatedTags.splice(newPos, 0, removed);
              setUpdatedEntry((prevEntry) => ({
                ...prevEntry,
                tags: updatedTags,
              }));
            }}
            placeholder="Press enter to add a tag"
            classNames={{
              tags: 'my-tags',
              tagInput: 'my-tag-input', // Add required properties
              tagInputField: 'my-tag-input-field', // Add required properties
              selected: 'my-selected-tag', // Add required properties
              tag: 'my-tag',
              remove: 'my-tag-remove',
              suggestions: 'my-tag-suggestions',
              activeSuggestion: 'my-active-suggestion', // Add required properties
              editTagInput: 'my-edit-tag-input', // Add required properties
              editTagInputField: 'my-edit-tag-input-field', // Add required properties
              clearAll: 'my-clear-all-tags', // Add required properties
            }}
          />
        </div>

        <div className="font-[500]">
          <button
            onClick={handleEdit}
            disabled={editingEntry}
            className="bg-blue-700 text-white rounded-md px-4 py-2 mt-4 hover:bg-blue-800 font-sans"
          >
            {editingEntry ? 'Saving Changes...' : 'Save Changes'}
          </button>
          {/* {successMessage && (
              <div className="flex items-center absolute top-0 right-0 mr-4 mt-[-95px] bg-green-500 text-white p-1 rounded
              shadow-md animate-slide-in-right font-semibold">
              {successMessage}<FaCheckCircle className='ml-1' /></div>
              )} */}
          <button
            onClick={onCancel}
            className="bg-red-600 text-white rounded-md px-4 py-2 ml-3 mt-2 hover:bg-red-700 font-sans"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
