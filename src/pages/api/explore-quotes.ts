import { connectToDatabase } from '@/utils/db';
import Quote from '@/models/Quote';
import { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await connectToDatabase();

    if (req.method === 'GET') {
      const quotes = await Quote.aggregate([{ $sample: { size: 20 } }]); 
      return res.status(200).json({ quotes });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
