import Image from 'next/image';

interface LoadingProps {
  isLoading: boolean;
}

const LoadingSpinner: React.FC<LoadingProps> = ({ isLoading }) => {
  if (!isLoading) return null;

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f6f6fb]"
      role="status"
      aria-live="polite"
    >
      <Image
        src="/favicon.svg"
        alt=""
        width={48}
        height={48}
        unoptimized
        className="rounded-xl shadow-sm"
      />
      <span className="text-sm font-medium text-[#6b6286]">
        Opening Minutes…
      </span>
    </div>
  );
};

export default LoadingSpinner;
