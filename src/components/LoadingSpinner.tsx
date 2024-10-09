import Image from 'next/image';

interface LoadingProps {
  isLoading: boolean;
}

const LoadingSpinner: React.FC<LoadingProps> = ({ isLoading }) => {
  if (!isLoading) return null;

  return (
    <div
      className="
    flex items-center justify-center h-screen"
    >
      <div
        className="
      rounded-full border-4 border-gray-300 p-1"
      >
        <Image
          src="/images/favicon.ico"
          alt="Logo"
          width={40}
          height={40}
          className="rounded-full animate-spin"
        />
      </div>
    </div>
  );
};

export default LoadingSpinner;
