import Favorite from '@/models/Favorite';
import Quote from '@/models/Quote';
import { legacyIdentity } from '@/lib/minutes/server';
import { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const identity = await legacyIdentity(req, res);
    if (!identity) return;
    const userSub = identity.id;
    const quoteId = req.query.quoteId as string;

    if (req.method === 'POST') {
      if (!userSub || !quoteId) {
        return res.status(400).json({ error: 'Missing userSub or quoteId' });
      }
      const existingFavorite = await Favorite.findOne({
        userSub,
        quoteId,
      });
      if (existingFavorite) {
        return res.status(400).json({ error: 'Already favorited' });
      }
      const newFavorite = new Favorite({ userSub, quoteId });
      await newFavorite.save();
      return res.status(201).json({ success: true });
    } else if (req.method === 'PUT') {
      // Toggle favorite status
      const existingFavorite = await Favorite.findOne({
        userSub,
        quoteId,
      });
      if (existingFavorite) {
        await Favorite.findOneAndDelete({ userSub, quoteId });
        return res.status(200).json({ success: true, action: 'removed' });
      } else {
        const newFavorite = new Favorite({ userSub, quoteId });
        await newFavorite.save();
        return res.status(201).json({ success: true, action: 'added' });
      }
    } else if (req.method === 'DELETE') {
      if (!userSub || !quoteId) {
        return res.status(400).json({ error: 'Missing userSub or quoteId' });
      }
      await Favorite.findOneAndDelete({ userSub, quoteId });
      return res.status(200).json({ success: true });
    } else if (req.method === 'GET') {
      if (quoteId) {
        const favorite = await Favorite.findOne({ userSub, quoteId });
        return res.status(200).json({ isFavorited: !!favorite });
      } else {
        // Fetch all favorite quotes for the user
        const favorites = await Favorite.find({ userSub });
        const quoteIds = favorites.map((fav) => fav.quoteId);
        const quotes = await Quote.find({ _id: { $in: quoteIds } });
        return res.status(200).json({ quotes });
      }
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
