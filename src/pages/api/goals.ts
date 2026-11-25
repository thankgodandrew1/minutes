import Goal from '@/models/Goal';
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
      const { goalId } = req.query;

      if (goalId) {
        try {
          const goal = await Goal.findOne({
            _id: goalId,
            userId: userSub,
          });

          if (!goal) {
            return res.status(404).json({ error: 'Goal not found' });
          }
          return res.status(200).json({ goal });
        } catch (error) {
          return res.status(500).json({ error: 'Internal server error' });
        }
      } else {
        const goals = await Goal.find({ userId: userSub });
        return res.status(200).json({ goals });
      }
    } else if (req.method === 'POST') {
      try {
        const {
          title,
          description,
          deadline,
          status,
          tasks,
          priority,
          category,
        } = req.body;

        // Validation
        if (
          !title ||
          !description ||
          !deadline ||
          !status ||
          !tasks ||
          !priority ||
          !category
        ) {
          return res.status(400).json({ error: 'Please fill in all fields' });
        }

        const newGoal = new Goal({
          userId: userSub,
          title,
          description,
          deadline,
          status,
          tasks,
          priority,
          category,
          createdAt: Date.now(),
        });
        const savedGoal = await newGoal.save();
        res.status(201).json({ success: true, entry: savedGoal });
      } catch (error) {
        console.error('Error saving goal to the database:', error);
        res.status(500).json({ error: 'Error saving goal' });
      }
    } else if (req.method === 'PUT') {
      const {
        id,
        title,
        description,
        deadline,
        status,
        tasks,
        priority,
        category,
      } = req.body;

      // Validation
      if (
        !title ||
        !description ||
        !deadline ||
        !status ||
        !tasks ||
        !priority ||
        !category
      ) {
        return res.status(400).json({ error: 'Please fill in all fields' });
      }

      const updatedGoalData = {
        title,
        description,
        deadline,
        status,
        tasks,
        priority,
        category,
      };

      const updatedGoal = await Goal.findOneAndUpdate(
        { _id: id, userId: userSub },
        { $set: updatedGoalData, updatedAt: Date.now() },
        { new: true }
      );

      if (!updatedGoal) {
        return res
          .status(404)
          .json({ error: 'Goal not found or unauthorized' });
      }

      res.status(200).json({ success: true, goal: updatedGoal });
    } else if (req.method === 'DELETE') {
      const { id } = req.query;

      const deletedGoal = await Goal.findOneAndDelete({
        _id: id,
        userId: userSub,
      });

      if (!deletedGoal) {
        return res
          .status(404)
          .json({ error: 'Goal not found or unauthorized' });
      }

      res.status(200).json({ success: true, deletedGoal });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
