import React from 'react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  backgroundColor: string;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  backgroundColor,
  children,
}) => {
  if (!isOpen) return null;

  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-50"
      onClick={handleOverlayClick}
    >
      <div
        className={`rounded-lg shadow-lg p-6 max-w-sm lg:max-w-lg w-full relative ${backgroundColor}`}
      >
        <button
          className="absolute top-3 right-3 text-[24px] font-bold"
          onClick={onClose}
        >
          &times;
        </button>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
};

export default Modal;
