import { connectToDatabase } from '@/utils/db';
import Organization from '@/models/Organization';
import { NextApiRequest, NextApiResponse } from 'next';
import { getSession, withApiAuthRequired } from '@auth0/nextjs-auth0';
import fetch from 'node-fetch';

type ReCAPTCHAResponse = {
  success: boolean;
  'error-codes'?: string[];
};

export default withApiAuthRequired(async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    await connectToDatabase();

    const session = await getSession(req, res);
    if (!session) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = session.user.sub;

    if (req.method === 'GET') {
      // Fetch the user's organization account information
      const organization = await Organization.findOne({ userId });
      if (!organization) {
        return res
          .status(404)
          .json({ error: 'Organization account not found' });
      }
      res.status(200).json({ organization });
    } else if (req.method === 'POST') {
      const {
        organizationName,
        email,
        phoneNumber,
        address,
        industryType,
        websiteURL,
        contactPersonName,
        contactPersonEmail,
        contactPersonPhoneNumber,
        captcha,
      } = req.body;

      // Verify reCAPTCHA
      const reCAPTCHASecretKey = process.env.RECAPTCHA_SECRET_KEY;
      if (!reCAPTCHASecretKey) {
        return res
          .status(500)
          .json({ error: 'reCAPTCHA secret key not configured.' });
      }

      const reCAPTCHAResponse = await fetch(
        'https://www.google.com/recaptcha/api/siteverify',
        {
          method: 'POST',
          body: new URLSearchParams({
            secret: reCAPTCHASecretKey,
            response: captcha,
          }),
        }
      );

      // Cast the response to `ReCAPTCHAResponse` type using `as`
      const reCAPTCHAData =
        (await reCAPTCHAResponse.json()) as ReCAPTCHAResponse;

      if (!reCAPTCHAData.success) {
        return res
          .status(400)
          .json({ error: 'reCAPTCHA verification failed.' });
      }

      // Log incoming data
      console.log('Incoming data:', req.body);

      // Check if the user already has an organization account
      const existingAccount = await Organization.findOne({ userId });
      if (existingAccount) {
        return res.status(400).json({
          error: 'User already has an organization account',
        });
      }

      const newOrganization = new Organization({
        userId,
        organizationName,
        email,
        phoneNumber,
        address,
        industryType,
        websiteURL,
        contactPersonName,
        contactPersonEmail,
        contactPersonPhoneNumber,
      });

      const savedOrganization = await newOrganization.save();
      res.status(201).json({ success: true, organization: savedOrganization });
    } else if (req.method === 'PUT') {
      const {
        organizationName,
        email,
        phoneNumber,
        address,
        industryType,
        websiteURL,
        contactPersonName,
        contactPersonEmail,
        contactPersonPhoneNumber,
      } = req.body;

      // Update the user's organization account information
      const updatedOrganization = await Organization.findOneAndUpdate(
        { userId },
        {
          organizationName,
          email,
          phoneNumber,
          address,
          industryType,
          websiteURL,
          contactPersonName,
          contactPersonEmail,
          contactPersonPhoneNumber,
        },
        { new: true }
      );

      if (!updatedOrganization) {
        return res
          .status(404)
          .json({ error: 'Organization account not found' });
      }
      res
        .status(200)
        .json({ success: true, organization: updatedOrganization });
    } else if (req.method === 'DELETE') {
      // Delete the user's organization account
      const deletedOrganization = await Organization.findOneAndDelete({
        userId,
      });

      if (!deletedOrganization) {
        return res
          .status(404)
          .json({ error: 'Organization account not found' });
      }
      res
        .status(200)
        .json({ success: true, organization: deletedOrganization });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    console.error('Internal server error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
