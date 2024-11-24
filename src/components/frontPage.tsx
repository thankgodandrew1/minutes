import React, { useEffect } from 'react';
import Link from 'next/link';
import { FaUser, FaBuilding, FaUsers } from 'react-icons/fa';
import { useAccountStatus } from '@/context/AccountStatusContext';

const FrontPage: React.FC = () => {
  const {
    hasIndividualAccount,
    hasOrganizationAccount,
    hasFamilyAccount,
    refreshAccountStatus,
  } = useAccountStatus();

  useEffect(() => {
    // Ensure the account status is up-to-date when the component loads
    refreshAccountStatus();
  }, []);

  const cards = [
    {
      title: 'Individual',
      description: hasIndividualAccount
        ? 'Manage your individual account and share your personal moments.'
        : 'Create an account as an individual to capture and share your personal moments.',
      link: hasIndividualAccount ? '/individual' : '/individual-account',
      color: 'bg-black',
      icon: <FaUser size={50} />,
    },
    {
      title: 'Organization',
      description: hasOrganizationAccount
        ? 'Manage your organization account and share moments that matter.'
        : 'Create an account for your organization to manage and share moments that matter.',
      link: hasOrganizationAccount ? '/organization' : '/organization-account',
      color: 'bg-blue-500',
      icon: <FaBuilding size={50} />,
    },
    {
      title: 'Family',
      description: hasFamilyAccount
        ? 'Manage your family account and cherish moments with your loved ones.'
        : 'Create a family account to capture and cherish moments with your loved ones.',
      link: hasFamilyAccount ? '/family' : '/family-account',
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
