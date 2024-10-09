import React from 'react';

interface SearchInputProps {
  searchTerm: string;
  setSearchTerm: React.Dispatch<React.SetStateAction<string>>;
  handleSearch: () => void;
  handleClearSearch: () => void;
  placeholder: string;
}

const SearchInput: React.FC<SearchInputProps> = ({
  searchTerm,
  setSearchTerm,
  handleSearch,
  handleClearSearch,
  placeholder,
}) => {
  return (
    <div className="sm:w-[94%] md:w-[85%] mt-4 p-3 bg-milk rounded-lg">
      <p className="text-base font-medium">What are you looking for today?</p>
      <input
        type="text"
        placeholder={placeholder}
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="border rounded-md p-2 w-full mb-2 focus:outline-none focus:border-blue-500"
      />
      <button
        onClick={handleSearch}
        className="bg-blue-600 text-white px-4 py-2 rounded-md w-fit focus:outline-none hover:bg-blue-700"
      >
        Search
      </button>
      {searchTerm && (
        <button
          onClick={handleClearSearch}
          className="ml-2 bg-red-600 text-white px-4 py-2 rounded-md w-fit focus:outline-none hover:bg-red-700"
        >
          Clear
        </button>
      )}
    </div>
  );
};

export default SearchInput;
