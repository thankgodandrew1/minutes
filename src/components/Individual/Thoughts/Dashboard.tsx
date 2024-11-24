import React from 'react';
import Link from 'next/link';
import { useUser } from '@auth0/nextjs-auth0/client';

const Dashboard = () => {
  const { user, error, isLoading } = useUser();

  return (
    <div className="container mx-auto py-12">
      {/* Greeting message */}
      {isLoading && <p>Loading...</p>}
      {error && <p>{error.message}</p>}
      {user && (
        <h1 className="text-3xl font-bold mb-6 font-heading">
          Welcome, {user.name}!
        </h1>
      )}

      {/* Dashboard options */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 font-body">
        {/* Create Quote Page */}
        <Link href="/create-quote" legacyBehavior>
          <a>
            <div className="bg-gradient-to-br from-blue-400 to-blue-600 text-white p-4 rounded-lg shadow-md hover:shadow-lg transition duration-300">
              <h2 className="text-xl font-semibold mb-2 font-heading">
                Create Quote
              </h2>
              <p className="text-sm">Create a new quote</p>
            </div>
          </a>
        </Link>

        {/* My Quotes Page */}
        <Link href="/my-quotes" legacyBehavior>
          <a>
            <div className="bg-gradient-to-br from-green-400 to-green-600 text-white p-4 rounded-lg shadow-md hover:shadow-lg transition duration-300">
              <h2 className="text-xl font-semibold mb-2 font-heading">
                My Quotes
              </h2>
              <p className="text-sm">View and manage your quotes</p>
            </div>
          </a>
        </Link>

        {/* Explore Quotes Page */}
        <Link href="/explore-quotes" legacyBehavior>
          <a>
            <div className="bg-gradient-to-br from-yellow-400 to-yellow-600 text-white p-4 rounded-lg shadow-md hover:shadow-lg transition duration-300">
              <h2 className="text-xl font-semibold font-heading mb-2">
                Explore Quotes
              </h2>
              <p className="text-sm">Discover quotes shared by others</p>
            </div>
          </a>
        </Link>

        {/* Favorite Quote Page */}
        <Link href="/favorite-quotes" legacyBehavior>
          <a>
            <div className="bg-gradient-to-br from-purple-400 to-purple-600 text-white p-4 rounded-lg shadow-md hover:shadow-lg transition duration-300">
              <h2 className="font-heading text-xl font-semibold mb-2">
                Favourite Quotes
              </h2>
              <p className="text-sm">View details of your favourite quotes</p>
            </div>
          </a>
        </Link>
      </div>

      {/* Recent activity or notifications */}
      <div className="mt-8 font-body">
        <h2 className="text-xl font-heading font-semibold mb-4">
          Recent Activity
        </h2>
        {/* Placeholder for recent activity or notifications */}
        <div className="bg-gray-100 p-4 rounded-lg shadow">
          <p className="text-sm text-gray-600">No recent activity</p>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
