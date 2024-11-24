import React from 'react';

interface SearchBarProps {
  searchQuery: string;
  handleSearchChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  searchBy: string;
  handleSearchByChange: (value: string) => void;
}

const SearchBar: React.FC<SearchBarProps> = ({
  searchQuery,
  handleSearchChange,
  searchBy,
  handleSearchByChange,
}) => (
  <div className="mb-4">
    <input
      type="text"
      className="w-full p-4 border border-gray-300 rounded-lg focus:outline-none"
      value={searchQuery}
      onChange={handleSearchChange}
      placeholder="Search quotes..."
    />
    <div className="flex flex-wrap gap-2 mt-2">
      <button
        className={`p-2 border rounded-lg ${searchBy === 'quoteText' ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-800'}`}
        onClick={() => handleSearchByChange('quoteText')}
      >
        Search by Quote Text
      </button>
      <button
        className={`p-2 border rounded-lg ${searchBy === 'authorName' ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-800'}`}
        onClick={() => handleSearchByChange('authorName')}
      >
        Search by Author Name
      </button>
      <button
        className={`p-2 border rounded-lg ${searchBy === 'tags' ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-800'}`}
        onClick={() => handleSearchByChange('tags')}
      >
        Search by Tags
      </button>
    </div>
  </div>
);

export default SearchBar;
