import { connectToDatabase } from '@/utils/db';
import Quote from '@/models/Quote';
import { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    // console.log("Request received:", req.method, req.query, req.body);
    
    try {
      await connectToDatabase();
    //   console.log("Database connected");
  
      const userSub = req.body.userSub || req.query.userSub;
      const { quoteId } = req.query;
  
      if (!userSub || !quoteId) {
        console.log("Missing userSub or quoteId");
        return res.status(400).json({ error: 'Missing userSub or quoteId' });
      }
  
      const quote = await Quote.findById(quoteId);
      if (!quote) {
        console.log("Quote not found");
        return res.status(404).json({ error: 'Quote not found' });
      }
  
      if (req.method === 'GET') {
        const hasLiked = quote.likes.includes(userSub);
        return res.status(200).json({ hasLiked });
      }
  
      if (req.method === 'PUT') {
        let action = 'added';
        if (quote.likes.includes(userSub)) {
          quote.likes = quote.likes.filter((id: string) => id !== userSub);
          action = 'removed';
        } else {
          quote.likes.push(userSub);
        }
  
        await quote.save();
        return res.status(200).json({ success: true, action });
      }
  
      res.status(405).json({ error: 'Method not allowed' });
    } catch (error) {
      console.error("Error:", error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
  