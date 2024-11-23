import { connectToDatabase } from '@/utils/db';
import Individual from '@/models/Individual';
import { NextApiRequest, NextApiResponse } from 'next';
import { getSession, withApiAuthRequired } from '@auth0/nextjs-auth0';

export default withApiAuthRequired(async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await connectToDatabase();

    const session = await getSession(req, res);
    if (!session) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = session.user.sub;

    if (req.method === 'GET') {
      // Fetch the user's individual account information
      const individual = await Individual.findOne({ userId });
      if (!individual) {
        return res.status(404).json({ error: 'Individual account not found' });
      }
      res.status(200).json({ individual });
    } else if (req.method === 'POST') {
      const { fullName, email, phoneNumber, dateOfBirth, homeAddress } = req.body;

      // Log incoming data
      console.log('Incoming data:', req.body);

      // Check if the user already has an individual account
      const existingAccount = await Individual.findOne({ userId });
      if (existingAccount) {
        return res.status(400).json({ error: 'User already has an individual account' });
      }

      const newIndividual = new Individual({
        userId,
        fullName,
        email,
        phoneNumber,
        dateOfBirth,
        homeAddress,
      });

      const savedIndividual = await newIndividual.save();
      res.status(201).json({ success: true, individual: savedIndividual });
    } else if (req.method === 'PUT') {
      const { fullName, email, phoneNumber, dateOfBirth, homeAddress } = req.body;

      // Update the user's individual account information
      const updatedIndividual = await Individual.findOneAndUpdate(
        { userId },
        { fullName, email, phoneNumber, dateOfBirth, homeAddress },
        { new: true }
      );

      if (!updatedIndividual) {
        return res.status(404).json({ error: 'Individual account not found' });
      }
      res.status(200).json({ success: true, individual: updatedIndividual });
    } else if (req.method === 'DELETE') {
      // Delete the user's individual account
      const deletedIndividual = await Individual.findOneAndDelete({ userId });

      if (!deletedIndividual) {
        return res.status(404).json({ error: 'Individual account not found' });
      }
      res.status(200).json({ success: true, individual: deletedIndividual });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    console.error('Internal server error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
