import React, { useState } from 'react';

interface NavigationProps {
  goToComponent: (componentName: string) => void;
}

const Navigation: React.FC<NavigationProps> = ({ goToComponent }) => {
  const [showNav, setShowNav] = useState(false);

  const toggleNav = () => {
    setShowNav(!showNav);
  };

  return (
    <nav className="py-4 font-heading">
      <button
        onClick={toggleNav}
        className="block sm:hidden bg-transparent text-black focus:outline-none ml-[8px]"
      >
        ☰
      </button>
      <ul
        className={`sm:flex ${showNav ? 'block' : 'hidden'} text-left ml-[8px] md:flex md:justify-left md:text-center md:items-center space-y-2 md:ml-[10px] md:space-y-0 md:space-x-2p-2`}
      >
        <li
          onClick={() => goToComponent('EntryCreation')}
          className="text-white cursor-pointer hover:text-white hover:font-extrabold bg-gradient-to-b from-blue-800 to-blue-400 p-3 m-1 rounded-[8px]"
          title="Create a New Journal Entry"
        >
          Create Entry
        </li>
        <li
          onClick={() => goToComponent('EntryList')}
          className="text-white cursor-pointer hover:text-white hover:font-extrabold bg-gradient-to-t from-blue-800 to-blue-400 p-3 m-1 rounded-[8px]"
          title="Find your Entries!"
        >
          My Entries
        </li>
        <li
          onClick={() => goToComponent('SetGoals')}
          className="text-white cursor-pointer hover:text-white hover:font-extrabold bg-gradient-to-b from-blue-800 to-blue-400 p-3 m-1 rounded-[8px]"
          title="Set Goals!"
        >
          Set Goals
        </li>
        <li
          onClick={() => goToComponent('GoalsList')}
          className="text-white cursor-pointer hover:text-white hover:font-extrabold bg-gradient-to-t from-blue-800 to-blue-400 p-3 m-1 rounded-[8px]"
          title="Your Dream List"
        >
          My Goals
        </li>
        <li
          onClick={() => goToComponent('GoalProgressTracker')}
          className="text-white cursor-pointer hover:text-white hover:font-extrabold bg-gradient-to-b from-blue-800 to-blue-400 p-3 m-1 rounded-[8px]"
          title="Your Goal Progress Tracker"
        >
          Goal Progress Tracker
        </li>
      </ul>
    </nav>
  );
};

export default Navigation;
