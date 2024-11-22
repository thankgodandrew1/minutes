// pages/index.tsx

import React from 'react';
import Link from 'next/link';
import { FaUser, FaBuilding, FaUsers } from 'react-icons/fa';

const FrontPage: React.FC = () => {
  const cards = [
    {
      title: 'Individual',
      description: 'Create an account as an individual to capture and share your personal moments.',
      color: 'bg-black',
      icon: <FaUser size={50} />
    },
    {
      title: 'Organization',
      description: 'Create an account for your organization to manage and share moments that matter.',
      color: 'bg-blue-500',
      icon: <FaBuilding size={50} />
    },
    {
      title: 'Family',
      description: 'Create a family account to capture and cherish moments with your loved ones.',
      color: 'bg-yellow-500',
      icon: <FaUsers size={50} />
    }
  ];

  return (
    <div className="flex flex-col items-center justify-center min-h-screen py-2 bg-gray-100 font-body">
      <h1 className="text-4xl font-bold mb-8 font-heading">Capture Moments</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-4xl">
        {cards.map((card, index) => (
          <Link key={index} href={`/${card.title.toLowerCase()}`} className={`flex flex-col items-center justify-center p-6 rounded-lg shadow-lg ${card.color} text-white hover:opacity-90 transition-opacity duration-200`}>
            {card.icon}
            <h2 className="text-2xl font-bold mt-4 font-heading">{card.title}</h2>
            <p className="text-center mt-2">{card.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
};

export default FrontPage;
