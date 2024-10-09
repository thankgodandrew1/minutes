import React from 'react';

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-gradient-to-r from-blue-800 to-blue-600 py-4 text-gray-100 text-[18px] font-bold font-heading">
      <div className="flex items-center justify-center px-4">
        <h1 className="text-center">
          &copy;{currentYear} | ThankGod Andrew | Senior Project | Updated:{' '}
          {new Date().toLocaleDateString()}
        </h1>
      </div>
    </footer>
  );
};

export default Footer;
