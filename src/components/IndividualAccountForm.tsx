// src/components/IndividualAccountForm.tsx
import React, { useState } from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { useRouter } from 'next/router';
import { createIndividualAccount } from '@/utils/individualApi';

interface IndividualAccountFormData {
  fullName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: string;
  homeAddress: string;
}

export default function IndividualAccountForm() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<IndividualAccountFormData>();
  const router = useRouter();
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const onSubmit: SubmitHandler<IndividualAccountFormData> = async (data) => {
    try {
      await createIndividualAccount(data);
      router.push('/individual');
    } catch (error) {
      console.error('Error creating individual account:', error);
      setErrorMessage(
        'There was an error creating your account. Please try again.'
      );
    }
  };

  const handleInput = (event: React.ChangeEvent<HTMLFormElement>) => {
    const totalFields = 5;
    let filledFields = 0;
    const formData = new FormData(event.currentTarget);
    formData.forEach((value) => {
      if (value) filledFields++;
    });
    setProgress((filledFields / totalFields) * 100);
  };

  return (
    <div className="relative max-w-md mx-auto p-8 border border-gray-800 rounded-lg shadow-lg bg-gray-900 text-white">
      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full h-1 bg-gray-600 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
        </div>
      </div>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-6"
        onInput={handleInput}
      >
        {errorMessage && (
          <div className="text-red-500 text-center mb-4">{errorMessage}</div>
        )}
        <div className="animate__animated animate__fadeInLeft">
          <label className="block text-white font-semibold mb-2">
            Full Name
          </label>
          <input
            {...register('fullName', { required: true })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          {errors.fullName && (
            <span className="text-red-500 text-sm">This field is required</span>
          )}
        </div>
        <div className="animate__animated animate__fadeInRight">
          <label className="block text-white font-semibold mb-2">Email</label>
          <input
            {...register('email', { required: true })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          {errors.email && (
            <span className="text-red-500 text-sm">This field is required</span>
          )}
        </div>
        <div className="animate__animated animate__fadeInLeft">
          <label className="block text-white font-semibold mb-2">
            Phone Number
          </label>
          <input
            {...register('phoneNumber', { required: true })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          {errors.phoneNumber && (
            <span className="text-red-500 text-sm">This field is required</span>
          )}
        </div>
        <div className="animate__animated animate__fadeInRight">
          <label className="block text-white font-semibold mb-2">
            Date of Birth
          </label>
          <input
            type="date"
            {...register('dateOfBirth', { required: true })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          {errors.dateOfBirth && (
            <span className="text-red-500 text-sm">This field is required</span>
          )}
        </div>
        <div className="animate__animated animate__fadeInLeft">
          <label className="block text-white font-semibold mb-2">
            Home Address
          </label>
          <input
            {...register('homeAddress', { required: true })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          {errors.homeAddress && (
            <span className="text-red-500 text-sm">This field is required</span>
          )}
        </div>
        <button
          type="submit"
          className="w-full bg-gradient-to-r from-green-900 to-green-800 text-white p-3 rounded-lg font-bold"
        >
          Submit
        </button>
      </form>
    </div>
  );
}
