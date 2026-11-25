import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import GoalModel from '@/models/MinutesGoal';
import { connectToDatabase } from '@/utils/db';
interface PublicGoal { title: string; description: string; targetDate: string; status: string; milestones: { title: string; done: boolean }[]; }
export default function GoalPage({ goal }: { goal: PublicGoal }) {
  return <div className="mn-app mn-public-page"><Head><title>{goal.title} · Minutes</title><meta name="robots" content="noindex" /></Head>
    <header><Link href="/" className="mn-brand">minutes.</Link><span>Public goal</span></header>
    <article className="mn-public-document"><span className="mn-eyebrow">PUBLIC GOAL</span><h1>{goal.title}</h1>
      <p>{goal.description}</p><p>Status: {goal.status}{goal.targetDate ? ` · Target ${goal.targetDate}` : ''}</p>
      {!!goal.milestones.length && <section><h2>Milestones</h2><ul>{goal.milestones.map((item, index) => <li key={index}>{item.done ? '✓' : '○'} {item.title}</li>)}</ul></section>}
    </article>
  </div>;
}
export const getServerSideProps: GetServerSideProps = async ({ params, res }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!process.env.MONGODB_URI || typeof params?.id !== 'string' || params.id.length > 100) return { notFound: true };
  await connectToDatabase();
  const goal = await GoalModel.findOne({ id: params.id, visibility: 'public', subspaceId: { $in: [null, ''] } }).select('title description targetDate status milestones.title milestones.done -_id').lean() as any;
  if (!goal) return { notFound: true };
  return { props: { goal: JSON.parse(JSON.stringify(goal)) } };
};
