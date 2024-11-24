import React, { useState, useEffect } from 'react';

const Footer = () => {
  const [currentYear, setCurrentYear] = useState(0); // Set initial state as a number
  const [updatedDate, setUpdatedDate] = useState('');

  useEffect(() => {
    const date = new Date();
    setCurrentYear(date.getFullYear()); // No type mismatch now
    setUpdatedDate(date.toLocaleDateString('en-GB')); // Ensures consistent formatting
  }, []);

  return (
    <footer className="bg-gradient-to-r from-blue-800 to-blue-600 py-4 text-gray-100 text-[18px] font-bold font-heading">
      <div className="flex items-center justify-center px-4">
        <h1 className="text-center">
          &copy;{currentYear} | ThankGod Andrew | Senior Project | Updated:{' '}
          {updatedDate}
        </h1>
      </div>
    </footer>
  );
};

export default Footer;
