import React from 'react';

interface AuthCardProps {
  title: string;
  description: string;
  link: string;
  icon: React.ReactNode;
}

const AuthCard: React.FC<AuthCardProps> = ({
  title,
  description,
  link,
  icon,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-6 rounded-lg shadow-lg bg-white text-gray-700 hover:shadow-xl transition-shadow duration-300">
      <div className="flex items-center justify-center mb-4">{icon}</div>
      <h2 className="text-2xl font-bold mb-2">{title}</h2>
      <p className="text-center mb-4">{description}</p>
      <a
        href={link}
        className="text-white bg-blue-500 hover:bg-blue-700 py-2 px-4 rounded"
      >
        {title}
      </a>
    </div>
  );
};

export default AuthCard;
