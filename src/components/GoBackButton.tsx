import { useRouter } from 'next/router';
import { FaArrowLeft } from 'react-icons/fa';

interface GoBackButtonProps {
  link: string;
}
const GoBackButton: React.FC<GoBackButtonProps> = ({ link }) => {
  const router = useRouter();

  const goBack = () => {
    router.push(link);
  };

  return (
    <div>
      <button
        title="Go Back"
        onClick={goBack}
        className="inline-block mt-4 px-4 py-2 bg-blue-800 text-white 
                rounded hover:bg-blue-900"
        style={{ outline: 'none' }}
      >
        <FaArrowLeft className="mr-2 transition-all duration-300 hover:-translate-x-1" />
      </button>
    </div>
  );
};

export default GoBackButton;
