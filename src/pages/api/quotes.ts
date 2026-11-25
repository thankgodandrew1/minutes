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
    const page = parseInt(req.query.page as string) || 1;
    const limit = 100;
    const skip = (page - 1) * limit;

    if (req.method === 'GET') {
      const { quoteId, random, tags, tag } = req.query;

      if (tags) {
        const tags = await Quote.distinct('tags');
        return res.status(200).json({ tags });
      }

      if (random) {
        let query = {};

        if (tag) {
          query = { tags: tag }; // Filter by selected tag
        }

        const totalQuotes = await Quote.countDocuments(query);
        const randomSkip = Math.floor(Math.random() * totalQuotes);
        const quotes = await Quote.find(query).skip(randomSkip).limit(limit);
        return res.status(200).json({ quotes });
      }

      if (quoteId) {
        const quote = await Quote.findOne({
          _id: quoteId,
          userId: userSub,
        });
        if (!quote) {
          return res.status(404).json({ error: 'Quote not found' });
        }
        return res.status(200).json({ quote });
      } else {
        const quotes = await Quote.find({ userId: userSub })
          .skip(skip)
          .limit(limit);
        return res.status(200).json({ quotes });
      }
    } else if (req.method === 'POST') {
      try {
        const { quoteText, authorName, tags, backgroundColor } = req.body;
        if (!quoteText || !authorName || !tags) {
          return res.status(400).json({ error: 'Please fill in all fields' });
        }

        // Capitalize each tag
        const normalizedTags = tags.map(
          (tag: string) =>
            tag.charAt(0).toUpperCase() + tag.slice(1).toLowerCase()
        );

        const newQuote = new Quote({
          userId: userSub,
          quoteText,
          authorName,
          tags: normalizedTags,
          backgroundColor,
          createdAt: Date.now(),
        });

        const savedQuote = await newQuote.save();
        res.status(201).json({ success: true, quote: savedQuote });
      } catch (error) {
        console.error('Error saving quote to the database:', error);
        res.status(500).json({ error: 'Error saving quote' });
      }
    } else if (req.method === 'PUT') {
      const { quoteId } = req.query;
      const { quoteText, authorName, tags, backgroundColor } = req.body;

      if (!quoteText || !authorName || !tags) {
        return res.status(400).json({ error: 'Please fill in all fields' });
      }

      // Capitalize each tag
      const normalizedTags = tags.map(
        (tag: string) =>
          tag.charAt(0).toUpperCase() + tag.slice(1).toLowerCase()
      );

      const updatedQuoteData = {
        quoteText,
        authorName,
        tags: normalizedTags,
        backgroundColor,
      };

      const updatedQuote = await Quote.findOneAndUpdate(
        { _id: quoteId, userId: userSub },
        { $set: updatedQuoteData, updatedAt: Date.now() },
        { new: true }
      );

      if (!updatedQuote) {
        return res
          .status(404)
          .json({ error: 'Quote not found or unauthorized' });
      }

      res.status(200).json({ success: true, quote: updatedQuote });
    } else if (req.method === 'DELETE') {
      const { id } = req.query;

      const deletedQuote = await Quote.findOneAndDelete({
        _id: id,
        userId: userSub,
      });

      if (!deletedQuote) {
        return res
          .status(404)
          .json({ error: 'Quote not found or unauthorized' });
      }

      res.status(200).json({ success: true, deletedQuote });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
