import React, { useState, useEffect } from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { useRouter } from 'next/router';
import { createIndividualAccount } from '@/utils/individualApi';
import ReCAPTCHA from 'react-google-recaptcha';

interface IndividualAccountFormData {
  fullName: string;
  email: string;
  confirmEmail: string;
  phoneNumber: string;
  dateOfBirth: string;
  homeAddress: string;
  captcha: string;
}

export default function IndividualAccountForm() {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
    setError,
    trigger,
    setValue,
  } = useForm<IndividualAccountFormData>();
  const router = useRouter();
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [captchaValue, setCaptchaValue] = useState<string | null>(null);

  const onSubmit: SubmitHandler<IndividualAccountFormData> = async (data) => {
    // Custom date validation for date of birth
    const birthDate = new Date(data.dateOfBirth);
    const today = new Date();
    const minDate = new Date(
      today.getFullYear() - 13,
      today.getMonth(),
      today.getDate()
    );
    if (birthDate > minDate) {
      setError('dateOfBirth', {
        type: 'manual',
        message: 'You must be at least 13 years old.',
      });
      return;
    }

    if (data.email !== data.confirmEmail) {
      setError('confirmEmail', {
        type: 'manual',
        message: 'Email addresses do not match.',
      });
      return;
    }

    if (!data.captcha) {
      setError('captcha', {
        type: 'manual',
        message: 'Please complete the captcha.',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      await createIndividualAccount(data);
      setTimeout(() => {
        router.push('/individual');
      }, 1000);
    } catch (error) {
      console.error('Error creating individual account:', error);
      setErrorMessage(
        'There was an error creating your account. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInput = () => {
    trigger(); // Trigger validation on input change
    const totalFields = 7;
    let filledFields = 0;
    const formData = new FormData(document.querySelector('form')!);
    formData.forEach((value) => {
      if (value) filledFields++;
    });
    setProgress((filledFields / totalFields) * 100);
  };

  const handleCaptchaChange = (value: string | null) => {
    setValue('captcha', value || '');
    setCaptchaValue(value || '');
    trigger('captcha');
  };

  const emailValue = watch('email');
  const confirmEmailValue = watch('confirmEmail');

  // Real-time matching email validation
  useEffect(() => {
    if (emailValue !== confirmEmailValue) {
      setError('confirmEmail', {
        type: 'manual',
        message: 'Email addresses do not match.',
      });
    } else {
      trigger('confirmEmail');
    }
  }, [emailValue, confirmEmailValue, setError, trigger]);

  const today = new Date();
  const minDate = new Date(
    today.getFullYear() - 13,
    today.getMonth(),
    today.getDate()
  )
    .toISOString()
    .split('T')[0];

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
        {isSubmitting && (
          <div className="text-center mb-4 text-yellow-500">
            Submitting your details, please wait...
          </div>
        )}
        <div className="animate__animated animate__fadeInLeft">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="fullName"
          >
            Full Name
          </label>
          <input
            {...register('fullName', {
              required: 'This field is required',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            aria-required="true"
            aria-invalid={errors.fullName ? 'true' : 'false'}
          />
          {errors.fullName && (
            <span className="text-red-500 text-sm">
              {errors.fullName.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInRight">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="email"
          >
            Email
          </label>
          <input
            {...register('email', {
              required: 'This field is required',
              pattern: {
                value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
                message: 'Invalid email address',
              },
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            aria-required="true"
            aria-invalid={errors.email ? 'true' : 'false'}
          />
          {errors.email && (
            <span className="text-red-500 text-sm">{errors.email.message}</span>
          )}
        </div>
        <div className="animate__animated animate__fadeInRight">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="confirmEmail"
          >
            Confirm Email
          </label>
          <input
            {...register('confirmEmail', {
              required: 'This field is required',
              validate: (value) =>
                value === watch('email') || 'Email addresses do not match',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            aria-required="true"
            aria-invalid={errors.confirmEmail ? 'true' : 'false'}
          />
          {errors.confirmEmail && (
            <span className="text-red-500 text-sm">
              {errors.confirmEmail.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInLeft">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="phoneNumber"
          >
            Phone Number
          </label>
          <input
            {...register('phoneNumber', {
              required: 'This field is required',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            aria-required="true"
            aria-invalid={errors.phoneNumber ? 'true' : 'false'}
          />
          {errors.phoneNumber && (
            <span className="text-red-500 text-sm">
              {errors.phoneNumber.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInRight">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="dateOfBirth"
          >
            Date of Birth (ages 13+)
          </label>
          <input
            type="date"
            {...register('dateOfBirth', {
              required: 'This field is required',
            })}
            max={minDate}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            aria-required="true"
            aria-invalid={errors.dateOfBirth ? 'true' : 'false'}
          />
          {errors.dateOfBirth && (
            <span className="text-red-500 text-sm">
              {errors.dateOfBirth.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInLeft">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="homeAddress"
          >
            Home Address
          </label>
          <input
            {...register('homeAddress', {
              required: 'This field is required',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            aria-required="true"
            aria-invalid={errors.homeAddress ? 'true' : 'false'}
          />
          {errors.homeAddress && (
            <span className="text-red-500 text-sm">
              {errors.homeAddress.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInRight">
          <ReCAPTCHA
            sitekey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || ''}
            onChange={handleCaptchaChange}
          />
          {errors.captcha && (
            <span className="text-red-500 text-sm">
              {errors.captcha.message}
            </span>
          )}
        </div>
        <div className="text-center mt-6">
          <button
            type="submit"
            className="w-full p-3 text-lg font-semibold text-white bg-green-500 rounded-lg focus:outline-none hover:bg-green-600"
            disabled={!captchaValue || isSubmitting}
          >
            {isSubmitting ? 'Submitting...' : 'Create Account'}
          </button>
        </div>
      </form>
    </div>
  );
}
