import { connectToDatabase } from '@/utils/db';
import Individual from '@/models/Individual';
import Organization from '@/models/Organization';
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

    const individualAccount = await Individual.findOne({ userId });
    const organizationAccount = await Organization.findOne({
      userId,
    });
    const familyAccount = await Family.findOne({ userId });

    res.status(200).json({
      individual: !!individualAccount,
      organization: !!organizationAccount,
      family: !!familyAccount,
    });
  } catch (error) {
    console.error('Internal server error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
