interface QuoteDisplayProps {
  quote: string;
  author: string;
  backgroundColor: string; // Add backgroundColor prop
  loading: boolean;
  onNewQuote: () => void;
  children: React.ReactNode;
}

export default function ExploreDisplay({
  quote,
  author,
  backgroundColor, // Destructure backgroundColor prop
  loading,
  onNewQuote,
  children,
}: QuoteDisplayProps) {
  return (
    <div
      className={`lg:w-[650px] sm:w-[90%] p-[40px] rounded-[20px] min-h-[50vh] relative ${backgroundColor} `}
      style={{ backgroundColor }} // Apply the backgroundColor
    >
      {/* Title */}
      <h1 className="text-4xl font-semibold font-heading text-center mb-4 pt-5">
        Quote of the Moment
      </h1>

      {/* Quote Content */}
      <div className="text-center font-body">
        <div className="flex justify-center">
          <p className="text-2xl text-center break-words">
            &quot;{quote}&quot;
          </p>
        </div>
        <div className="mt-5 flex text-lg italic justify-end">
          <span className="mt-[-7px] mr-[5px]">__</span>
          <span className="name">{author}</span>
        </div>
      </div>

      {/* Children (Share buttons) */}
      <div className="buttons flex justify-between mt-4 border-t-2 border-solid border-t-[#ccc]">
        {children}
        <button
          onClick={onNewQuote}
          className="px-[22px] py-[1px] text-[16px] bg-white border-none text-black font-heading rounded-[30px] 
          m-[11px] mt-[23px] font-bold hover:bg-blue-400 focus:outline-none"
        >
          New Quote
        </button>
      </div>
    </div>
  );
}
