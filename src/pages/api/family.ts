import { connectToDatabase } from '@/utils/db';
import Family from '@/models/Family';
import { NextApiRequest, NextApiResponse } from 'next';
import { getSession, withApiAuthRequired } from '@auth0/nextjs-auth0';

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
      // Fetch the user's family account information
      const family = await Family.findOne({ userId });
      if (!family) {
        return res.status(404).json({ error: 'Family account not found' });
      }
      res.status(200).json({ family });
    } else if (req.method === 'POST') {
      const {
        familyName,
        primaryContactName,
        primaryContactEmail,
        primaryContactPhoneNumber,
        homeAddress,
        numberOfFamilyMembers,
        familyMembers,
      } = req.body;

      // Log incoming data
      console.log('Incoming data:', req.body);

      // Check if the user already has a family account
      const existingAccount = await Family.findOne({ userId });
      if (existingAccount) {
        return res
          .status(400)
          .json({ error: 'User already has a family account' });
      }

      const newFamily = new Family({
        userId,
        familyName,
        primaryContactName,
        primaryContactEmail,
        primaryContactPhoneNumber,
        homeAddress,
        numberOfFamilyMembers,
        familyMembers,
      });

      const savedFamily = await newFamily.save();
      res.status(201).json({ success: true, family: savedFamily });
    } else if (req.method === 'PUT') {
      const {
        familyName,
        primaryContactName,
        primaryContactEmail,
        primaryContactPhoneNumber,
        homeAddress,
        numberOfFamilyMembers,
        familyMembers,
      } = req.body;

      // Update the user's family account information
      const updatedFamily = await Family.findOneAndUpdate(
        { userId },
        {
          familyName,
          primaryContactName,
          primaryContactEmail,
          primaryContactPhoneNumber,
          homeAddress,
          numberOfFamilyMembers,
          familyMembers,
        },
        { new: true }
      );

      if (!updatedFamily) {
        return res.status(404).json({ error: 'Family account not found' });
      }
      res.status(200).json({ success: true, family: updatedFamily });
    } else if (req.method === 'DELETE') {
      // Delete the user's family account
      const deletedFamily = await Family.findOneAndDelete({ userId });

      if (!deletedFamily) {
        return res.status(404).json({ error: 'Family account not found' });
      }
      res.status(200).json({ success: true, family: deletedFamily });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    console.error('Internal server error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
