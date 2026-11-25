// import { getSession } from '@/lib/auth/server';

// export default async function ProfileServer() {
//   const { user } = await getSession();

//   return (
//       user && (
//           <div>
//             <img src={user.picture} alt={user.name} />
//             <h2>{user.name}</h2>
//             <p>{user.email}</p>
//           </div>
//       )
//   );
// }

import Entry from '@/models/Entry';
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

    if (!userSub) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    if (req.method === 'GET') {
      const { entryId } = req.query;
      // console.log('Received ID :', entryId)

      if (entryId) {
        try {
          const entry = await Entry.findOne({
            _id: entryId,
            userId: userSub,
          });
          // console.log('Queried entry:', entry)
          if (!entry) {
            return res.status(404).json({ error: 'Entry not found' });
          }
          return res.status(200).json({ entry });
        } catch (error) {
          return res.status(500).json({ error: 'Internal server error' });
        }
      } else {
        const entries = await Entry.find({ userId: userSub });
        return res.status(200).json({ entries });
      }
    } else if (req.method === 'POST') {
      try {
        const { title, description, content, date, tags } = req.body;

        // Check if any required field is missing
        if (
          !title ||
          !description ||
          !content ||
          !date ||
          !tags ||
          tags.length === 0
        ) {
          return res.status(400).json({ error: 'Please fill in all fields' });
        }

        const newEntry = new Entry({
          userId: userSub,
          title,
          description,
          content,
          date,
          tags,
          createdAt: Date.now(),
        });
        const savedEntry = await newEntry.save();
        res.status(201).json({ success: true, entry: savedEntry });
      } catch (error) {
        console.error('Error saving journal entry to the database:', error);
        res.status(500).json({ error: 'Error saving journal entry' });
      }
    } else if (req.method === 'PUT') {
      const { id, title, description, content, date, tags } = req.body;

      // Check if any required field is missing
      if (
        !title ||
        !description ||
        !content ||
        !date ||
        !tags ||
        tags.length === 0
      ) {
        return res.status(400).json({ error: 'Please fill in all fields' });
      }

      const updatedEntryData = {
        title,
        description,
        content,
        date,
        tags,
      };
      const updatedEntry = await Entry.findOneAndUpdate(
        { _id: id, userId: userSub },
        { $set: updatedEntryData, updatedAt: Date.now },
        { new: true }
      );

      if (!updatedEntry) {
        return res
          .status(404)
          .json({ error: 'Journal ENtry not found or unauthorized' });
      }

      res.status(200).json({ success: true, entry: updatedEntry });
    } else if (req.method === 'DELETE') {
      const { id } = req.query;
      // console.log('Received ID for deletion:', id)

      const deletedEntry = await Entry.findOneAndDelete({
        _id: id,
        userId: userSub,
      });

      if (!deletedEntry) {
        return res
          .status(404)
          .json({ error: 'Journal Entry not found or unauthorized' });
      }

      res.status(200).json({ success: true, deletedEntry });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
