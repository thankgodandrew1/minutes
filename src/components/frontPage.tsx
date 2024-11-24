import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { FaUser, FaBuilding, FaUsers } from 'react-icons/fa';
import axios from 'axios';

const FrontPage: React.FC = () => {
  const [accountStatus, setAccountStatus] = useState({
    individual: false,
    organization: false,
    family: false,
  });

  useEffect(() => {
    const fetchAccountStatus = async () => {
      try {
        const response = await axios.get('/api/account-status');
        setAccountStatus(response.data);
      } catch (error) {
        console.error('Error fetching account status:', error);
      }
    };

    fetchAccountStatus();
  }, []);

  const cards = [
    {
      title: 'Individual',
      description: accountStatus.individual
        ? 'Manage your individual account and share your personal moments.'
        : 'Create an account as an individual to capture and share your personal moments.',
      link: accountStatus.individual ? '/individual' : '/individual-account',
      color: 'bg-black',
      icon: <FaUser size={50} />,
    },
    {
      title: 'Organization',
      description: accountStatus.organization
        ? 'Manage your organization account and share moments that matter.'
        : 'Create an account for your organization to manage and share moments that matter.',
      link: accountStatus.organization
        ? '/organization'
        : '/organization-account',
      color: 'bg-blue-500',
      icon: <FaBuilding size={50} />,
    },
    {
      title: 'Family',
      description: accountStatus.family
        ? 'Manage your family account and cherish moments with your loved ones.'
        : 'Create a family account to capture and cherish moments with your loved ones.',
      link: accountStatus.family ? '/family' : '/family-account',
      color: 'bg-yellow-500',
      icon: <FaUsers size={50} />,
    },
  ];

  return (
    <div className="flex flex-col items-center justify-center min-h-screen py-2 bg-gray-100 font-body">
      <h1 className="text-4xl font-bold mb-8 font-heading">Capture Moments</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-4xl">
        {cards.map((card, index) => (
          <Link
            key={index}
            href={card.link}
            className={`flex flex-col items-center justify-center p-6 rounded-lg shadow-lg ${card.color} text-white hover:opacity-90 transition-opacity duration-200`}
          >
            {card.icon}
            <h2 className="text-2xl font-bold mt-4 font-heading">
              {card.title}
            </h2>
            <p className="text-center mt-2">{card.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
};

export default FrontPage;
