import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import WitnessModel from '@/models/MinutesFutureWitness';
import ChorusModel from '@/models/MinutesChorus';
import RecordModel from '@/models/MinutesRecord';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
  scopedWorkspace,
} from '@/lib/minutes/server';
import { canRead } from '@/lib/minutes/permissions';
import {
  chorusRevealed,
  parseChorus,
  summarizeChorus,
  ChorusError,
  type ChorusEntry,
} from '@/lib/minutes/chorus';
import type { FutureWitness } from '@/lib/minutes/futureWitness';
import type { MinutesRecord } from '@/lib/minutes/types';

const validId = (value: unknown) =>
  typeof value === 'string' && /^[A-Za-z0-9-]{1,100}$/.test(value)
    ? value
    : null;
const safeMine = (entry: ChorusEntry | null) =>
  entry
    ? {
        probability: entry.probability,
        expectedGroupProbability: entry.expectedGroupProbability,
        signal: entry.signal,
        createdAt: entry.createdAt,
      }
    : null;
const todayInLagos = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST'].includes(req.method || ''))
      return methodNotAllowed(res, ['GET', 'POST']);
    const input = req.method === 'GET' ? req.query : req.body;
    const { workspace, member } = await scopedWorkspace(
      input.workspaceId,
      user.id
    );
    const witnessId = validId(input.witnessId);
    if (!witnessId) throw new HttpError(400, 'Choose a future test.');
    const witness = (await WitnessModel.findOne({
      workspaceId: workspace.id,
      id: witnessId,
    })
      .select('id workspaceId sourceRecordId reviewAt status outcome -_id')
      .lean()) as unknown as FutureWitness | null;
    if (!witness) throw new HttpError(404, 'Future test not found.');
    const source = (await RecordModel.findOne({
      workspaceId: workspace.id,
      id: witness.sourceRecordId,
    })
      .select(
        'id workspaceId branchId subspaceId authorId visibility approval publication -_id'
      )
      .lean()) as unknown as MinutesRecord | null;
    if (!source || !canRead(source, member))
      throw new HttpError(404, 'Future test not found.');
    const today = todayInLagos();
    const revealed = chorusRevealed(witness.reviewAt, witness.status, today);
    const canContribute =
      !revealed &&
      source.approval === 'approved' &&
      source.publication === 'published';
    const filter = { workspaceId: workspace.id, witnessId };

    if (req.method === 'GET') {
      if (revealed) {
        const entries = (await ChorusModel.find(filter)
          .select(
            'userId probability expectedGroupProbability signal createdAt -_id'
          )
          .lean()) as unknown as ChorusEntry[];
        return res.json({
          phase: 'revealed',
          count: entries.length,
          canContribute: false,
          mine: safeMine(
            entries.find((entry) => entry.userId === user.id) || null
          ),
          summary: summarizeChorus(entries, witness.outcome),
        });
      }
      const [mine, count] = await Promise.all([
        ChorusModel.findOne({ ...filter, userId: user.id })
          .select('probability expectedGroupProbability signal createdAt -_id')
          .lean() as unknown as Promise<ChorusEntry | null>,
        ChorusModel.countDocuments(filter),
      ]);
      return res.json({
        phase: 'collecting',
        count,
        canContribute,
        mine: safeMine(mine),
        summary: null,
      });
    }
    if (!canContribute) throw new HttpError(409, 'This chorus has closed.');
    const values = parseChorus(req.body);
    const createdAt = new Date().toISOString();
    const entry = {
      id: randomUUID(),
      workspaceId: workspace.id,
      witnessId,
      userId: user.id,
      ...values,
      createdAt,
    };
    const session = await WitnessModel.db.startSession();
    try {
      await session.withTransaction(async () => {
        const stillOpen = await WitnessModel.findOneAndUpdate(
          {
            workspaceId: workspace.id,
            id: witnessId,
            status: 'open',
            reviewAt: { $gt: today },
          },
          { $inc: { chorusCount: 1 } },
          { session, new: true }
        );
        if (!stillOpen) throw new HttpError(409, 'This chorus has closed.');
        await ChorusModel.create([entry], { session });
      });
    } finally {
      await session.endSession();
    }
    return res.status(201).json({ mine: safeMine(entry) });
  } catch (error) {
    if (error instanceof ChorusError)
      return res.status(error.statusCode).json({ error: error.message });
    if (
      typeof error === 'object' &&
      error &&
      'code' in error &&
      error.code === 11000
    )
      return res
        .status(409)
        .json({ error: 'You have already locked an estimate for this test.' });
    return apiError(res, error);
  }
}
