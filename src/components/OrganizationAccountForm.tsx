import React, { useState, useEffect } from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { useRouter } from 'next/router';
import { createOrganizationAccount } from '@/utils/organizationApi';
import ReCAPTCHA from 'react-google-recaptcha';

interface OrganizationAccountFormData {
  organizationName: string;
  email: string;
  phoneNumber: string;
  address: string;
  industryType: string;
  websiteURL: string;
  contactPersonName: string;
  contactPersonEmail: string;
  contactPersonPhoneNumber: string;
  captcha: string;
}

export default function OrganizationAccountForm() {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
    setError,
    trigger,
    setValue,
  } = useForm<OrganizationAccountFormData>();
  const router = useRouter();
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [captchaValue, setCaptchaValue] = useState<string | null>(null);

  const onSubmit: SubmitHandler<OrganizationAccountFormData> = async (data) => {
    if (!data.captcha) {
      setError('captcha', {
        type: 'manual',
        message: 'Please complete the captcha.',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      await createOrganizationAccount(data);
      setTimeout(() => {
        router.push('/organization');
      }, 1000);
    } catch (error) {
      console.error('Error creating organization account:', error);
      setErrorMessage(
        'There was an error creating your account. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInput = () => {
    trigger();
    const totalFields = 9;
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

  return (
    <div className="relative max-w-md mx-auto p-8 border border-gray-800 rounded-lg shadow-lg bg-gray-900 text-white">
      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full h-1 bg-gray-600 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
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
            htmlFor="organizationName"
          >
            Organization Name
          </label>
          <input
            {...register('organizationName', {
              required: 'This field is required',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-required="true"
            aria-invalid={errors.organizationName ? 'true' : 'false'}
          />
          {errors.organizationName && (
            <span className="text-red-500 text-sm">
              {errors.organizationName.message}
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
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-required="true"
            aria-invalid={errors.email ? 'true' : 'false'}
          />
          {errors.email && (
            <span className="text-red-500 text-sm">{errors.email.message}</span>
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
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
            htmlFor="address"
          >
            Address
          </label>
          <input
            {...register('address', {
              required: 'This field is required',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-required="true"
            aria-invalid={errors.address ? 'true' : 'false'}
          />
          {errors.address && (
            <span className="text-red-500 text-sm">
              {errors.address.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInLeft">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="industryType"
          >
            Industry Type
          </label>
          <input
            {...register('industryType', {
              required: 'This field is required',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-required="true"
            aria-invalid={errors.industryType ? 'true' : 'false'}
          />
          {errors.industryType && (
            <span className="text-red-500 text-sm">
              {errors.industryType.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInRight">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="websiteURL"
          >
            Website URL
          </label>
          <input
            {...register('websiteURL', {
              // required: 'This field is required',
              pattern: {
                value:
                  /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w.-]*)*\/?$/,
                message: 'Invalid URL',
              },
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-required="true"
            aria-invalid={errors.websiteURL ? 'true' : 'false'}
          />
          {errors.websiteURL && (
            <span className="text-red-500 text-sm">
              {errors.websiteURL.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInLeft">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="contactPersonName"
          >
            Contact Person's Name
          </label>
          <input
            {...register('contactPersonName', {
              required: 'This field is required',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-required="true"
            aria-invalid={errors.contactPersonName ? 'true' : 'false'}
          />
          {errors.contactPersonName && (
            <span className="text-red-500 text-sm">
              {errors.contactPersonName.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInRight">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="contactPersonEmail"
          >
            Contact Person's Email
          </label>
          <input
            {...register('contactPersonEmail', {
              required: 'This field is required',
              pattern: {
                value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
                message: 'Invalid email address',
              },
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-required="true"
            aria-invalid={errors.contactPersonEmail ? 'true' : 'false'}
          />
          {errors.contactPersonEmail && (
            <span className="text-red-500 text-sm">
              {errors.contactPersonEmail.message}
            </span>
          )}
        </div>
        <div className="animate__animated animate__fadeInLeft">
          <label
            className="block text-white font-semibold mb-2"
            htmlFor="contactPersonPhoneNumber"
          >
            Contact Person's Phone Number
          </label>
          <input
            {...register('contactPersonPhoneNumber', {
              required: 'This field is required',
            })}
            className="w-full p-3 border border-gray-700 rounded-lg bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-required="true"
            aria-invalid={errors.contactPersonPhoneNumber ? 'true' : 'false'}
          />
          {errors.contactPersonPhoneNumber && (
            <span className="text-red-500 text-sm">
              {errors.contactPersonPhoneNumber.message}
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
            className="w-full p-3 text-lg font-semibold text-white bg-blue-500 rounded-lg focus:outline-none hover:bg-blue-600"
            disabled={!captchaValue || isSubmitting}
          >
            {isSubmitting ? 'Submitting...' : 'Create Account'}
          </button>
        </div>
      </form>
    </div>
  );
}
