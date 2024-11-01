import React, { useState } from 'react';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
}) => {
  const maxButtonsToShow = 2;
  const [inputPage, setInputPage] = useState<number>(currentPage);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(event.target.value);
    setInputPage(value);
  };

  const handleGoToPage = () => {
    if (inputPage >= 1 && inputPage <= totalPages) {
      onPageChange(inputPage);
    } else {
      // Display error or handle invalid page number
      // console.error('Invalid page number');
    }
  };

  const buttons = [];

  let startButton = 1;
  if (currentPage > Math.floor(maxButtonsToShow / 2)) {
    startButton = Math.min(
      currentPage - Math.floor(maxButtonsToShow / 2),
      totalPages - maxButtonsToShow + 1,
    );
  }

  for (
    let i = startButton;
    i < startButton + maxButtonsToShow && i <= totalPages;
    i++
  ) {
    buttons.push(
      <button
        key={i}
        onClick={() => onPageChange(i)}
        className={`${currentPage === i ? 'bg-blue-500 text-white' : 'bg-gray-200'} px-3 py-1 rounded-md mr-2 outline-slate-400`}
      >
        {i}
      </button>,
    );
  }

  return totalPages <= 1 ? null : (
    <div className="flex justify-center items-center mt-4">
      {currentPage > 1 && (
        <button
          onClick={() => onPageChange(currentPage - 1)}
          className="mr-2 bg-gray-200 px-3 py-1 rounded-md outline-slate-400"
        >
          {'<'}
        </button>
      )}

      {buttons}

      {currentPage < totalPages && (
        <button
          onClick={() => onPageChange(currentPage + 1)}
          className="ml-2 bg-gray-200 px-3 py-1 rounded-md outline-slate-400"
        >
          {'>'}
        </button>
      )}

      <div className="ml-4">
        <input
          type="number"
          value={inputPage}
          onChange={handleInputChange}
          className="border border-gray-300 px-2 py-1 rounded-md outline-slate-400"
          style={{ width: '3rem', textAlign: 'center' }}
        />
        <button
          onClick={handleGoToPage}
          className="ml-2 bg-blue-500 text-white px-3 py-1 rounded-md outline-slate-400"
        >
          Go
        </button>
      </div>
    </div>
  );
};

export default Pagination;
