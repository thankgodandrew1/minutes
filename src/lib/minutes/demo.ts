import { emptyContent, contentOf } from './types';
import type {
  ActionItem,
  Approval,
  Member,
  MinutesRecord,
  Publication,
  RecordContent,
  RecordVersion,
  ReviewBy,
  Visibility,
  Workspace,
} from './types';
import type { MinutesGoal } from './goals';
import type { FavoriteEntry } from './favorites';
import { eligibleVoters, type Ballot, type MinutesResolution } from './resolutions';

/** Demo data lives only in this browser. Bump the key when the sample changes shape. */
export const DEMO_STORAGE_KEY = 'minutes-demo-v2';
export const DEMO_USER = {
  id: 'demo-owner',
  name: 'Alex Morgan',
  email: 'alex@example.com',
};

export interface DemoAttachment {
  id: string;
  workspaceId: string;
  recordId: string;
  filename: string;
  mime: string;
  size: number;
  createdAt: string;
  shareInMemories: boolean;
  caption?: string;
  /** Static sample file, or absent when the bytes live in this browser's IndexedDB. */
  src?: string;
}
export interface DemoQuote {
  id: string;
  workspaceId: string;
  text: string;
  attribution: string;
  startAt: string;
  endAt: string;
  status: 'scheduled' | 'cancelled';
}
export interface DemoTaskProgress {
  recordId: string;
  actionId: string;
  userId: string;
  done: boolean;
}
export interface DemoState {
  workspaces: Workspace[];
  records: MinutesRecord[];
  goals: MinutesGoal[];
  quotes: DemoQuote[];
  attachments: DemoAttachment[];
  taskProgress: DemoTaskProgress[];
  favorites: FavoriteEntry[];
  resolutions: MinutesResolution[];
}

/** Dates are relative to today so the sample never looks stale. */
function dayOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
}
function instant(days: number, hour = 10) {
  return new Date(
    `${dayOffset(days)}T${String(hour).padStart(2, '0')}:00:00+01:00`
  ).toISOString();
}

const person = (
  userId: string,
  name: string,
  role: Member['role'],
  branchIds: string[] = [],
  extra: Partial<Member> = {}
): Member => ({
  userId,
  name,
  email: `${name.split(' ')[0].toLowerCase()}@example.com`,
  role,
  branchIds,
  ...extra,
});
const owner = person(DEMO_USER.id, DEMO_USER.name, 'owner');

export function demoWorkspaces(): Workspace[] {
  return [
    {
      id: 'demo-org',
      name: 'Meridian Collective',
      description: 'A volunteer network across four cities. Branches run their own meetings; headquarters keeps the shared record.',
      printColor: 'purple',
      aiDrafting: true,
      kind: 'organization',
      createdAt: instant(-60),
      branchRevision: 4,
      branches: [
        {
          id: 'lagos',
          name: 'Lagos',
          location: 'Victoria Island, Lagos',
          parentId: null,
        },
        {
          id: 'ikeja',
          name: 'Ikeja',
          location: 'Ikeja, Lagos',
          parentId: 'lagos',
        },
        {
          id: 'abuja',
          name: 'Abuja',
          location: 'Wuse II, Abuja',
          parentId: null,
        },
        { id: 'uyo', name: 'Uyo', location: 'Uyo, Akwa Ibom', parentId: null },
      ],
      members: [
        owner,
        person('p-ada', 'Ada Okafor', 'head_admin'),
        person('p-tunde', 'Tunde Bakare', 'branch_admin', ['lagos']),
        person('p-ifeoma', 'Ifeoma Nwosu', 'branch_admin', ['abuja']),
        person('p-chiamaka', 'Chiamaka Eze', 'secretary', ['abuja']),
        person('p-sarah', 'Sarah Johnson', 'secretary', ['uyo']),
        person('p-emeka', 'Emeka Obi', 'member', ['lagos']),
        person('p-bisi', 'Bisi Adeyemi', 'member', ['ikeja'], {
          branchGrants: [{ branchId: 'ikeja', access: 'editor' }],
        }),
      ],
    },
    {
      id: 'demo-group',
      name: 'The Morgan Family',
      description: 'Family meetings, the savings circle and the reunion, so the next generation knows what we decided and why.',
      printColor: 'green',
      kind: 'group',
      createdAt: instant(-45),
      branches: [],
      subspaceRevision: 3,
      subspaces: [
        { id: 'reunion', name: 'Family reunion 2027', createdAt: instant(-40) },
        { id: 'savings', name: 'Savings circle', createdAt: instant(-38) },
        { id: 'grandma', name: 'Grandma’s 80th', createdAt: instant(-20) },
      ],
      members: [
        owner,
        person('p-grace', 'Grace Morgan', 'head_admin'),
        person('p-daniel', 'Daniel Morgan', 'member', [], {
          subspaceGrants: [
            { subspaceId: 'reunion', access: 'admin' },
            { subspaceId: 'savings', access: 'editor' },
          ],
        }),
        person('p-ruth', 'Ruth Morgan', 'member', [], {
          subspaceGrants: [{ subspaceId: 'reunion', access: 'viewer' }],
        }),
        person('p-kemi', 'Kemi Morgan', 'member', [], {
          subspaceGrants: [{ subspaceId: 'grandma', access: 'editor' }],
        }),
      ],
    },
    {
      id: 'demo-personal',
      name: 'Personal space',
      description: 'My reflections, reading notes and plans.',
      kind: 'personal',
      createdAt: instant(-30),
      branches: [],
      members: [owner],
    },
  ];
}

interface Sample {
  id: string;
  workspaceId: string;
  branchId?: string;
  subspaceId?: string;
  authorId: string;
  authorName: string;
  reviewer?: string;
  day: number;
  approval: Approval;
  publication: Publication;
  visibility: Visibility;
  reviewNote?: string;
  reviewBy?: ReviewBy;
  content: Partial<RecordContent> & { title: string };
}
const action = (
  id: string,
  title: string,
  assignee: string,
  due: number,
  assigneeIds: string[] = [],
  done = false
): ActionItem => ({
  id,
  title,
  assignee,
  assigneeIds,
  dueDate: dayOffset(due),
  done,
});

const samples: Sample[] = [
  {
    id: 'demo-record-0',
    workspaceId: 'demo-org',
    authorId: 'p-ada',
    authorName: 'Ada Okafor',
    reviewer: 'Alex Morgan',
    day: -4,
    approval: 'approved',
    publication: 'published',
    visibility: 'workspace',
    content: {
      title: 'Quarterly strategy & planning',
      venue: 'Headquarters · Main boardroom',
      chairperson: 'Alex Morgan',
      secretary: 'Ada Okafor',
      attendees:
        'Alex Morgan, Ada Okafor, Tunde Bakare (Lagos), Ifeoma Nwosu (Abuja), Sarah Johnson (Uyo)',
      agenda:
        '1. Adoption of previous minutes\n2. Branch performance for the quarter\n3. Budget for the first quarter\n4. Digital records rollout',
      discussion:
        'Branch leads presented quarterly results. Lagos exceeded its membership target by 12%, while Abuja reported slower growth after two volunteer coordinators relocated.\n\nThe meeting agreed that every branch should keep its minutes in Minutes from January, so that headquarters can review decisions in one place instead of collecting paper copies.',
      decisions:
        'The minutes of the previous meeting were adopted without amendment.\nThe first-quarter budget of ₦18.5 million was approved.\nAll branches will move to digital minutes from 1 January.',
      actions: [
        action(
          'a1',
          'Circulate the approved budget to branch leads',
          'Ada Okafor',
          2,
          ['p-ada'],
          true
        ),
        action(
          'a2',
          'Train branch secretaries on digital minutes',
          'Tunde Bakare, Ifeoma Nwosu',
          9,
          ['p-tunde', 'p-ifeoma']
        ),
        action(
          'a3',
          'Confirm venue for the next quarterly review',
          'Ada Okafor',
          14,
          ['p-ada']
        ),
      ],
      nextMeeting: dayOffset(24),
    },
  },
  {
    id: 'demo-record-1',
    workspaceId: 'demo-org',
    branchId: 'lagos',
    authorId: 'p-tunde',
    authorName: 'Tunde Bakare',
    reviewer: 'Ada Okafor',
    day: -9,
    approval: 'approved',
    reviewBy: 'headquarters',
    publication: 'published',
    visibility: 'branch',
    content: {
      title: 'Lagos branch monthly meeting',
      venue: 'Lagos office · Conference room',
      chairperson: 'Tunde Bakare',
      secretary: 'Emeka Obi',
      attendees: 'Tunde Bakare, Emeka Obi, Bisi Adeyemi, 14 branch members',
      agenda:
        '1. Welcome and apologies\n2. Membership drive update\n3. Ikeja youth forum proposal\n4. Any other business',
      discussion:
        'The membership drive brought in 38 new members, mostly through referrals from existing members. Bisi Adeyemi presented a proposal for a monthly youth forum in Ikeja, supported by two local schools.',
      decisions:
        'The Ikeja youth forum will run as a three-month pilot.\nA referral thank-you event will be held next month.',
      actions: [
        action('b1', 'Draft the youth forum calendar', 'Bisi Adeyemi', 5, [
          'p-bisi',
        ]),
        action(
          'b2',
          'Book the venue for the referral event',
          'Emeka Obi',
          11,
          ['p-emeka'],
          true
        ),
      ],
      nextMeeting: dayOffset(21),
    },
  },
  {
    id: 'demo-record-2',
    workspaceId: 'demo-org',
    branchId: 'abuja',
    authorId: 'p-chiamaka',
    authorName: 'Chiamaka Eze',
    day: -5,
    approval: 'pending',
    reviewBy: 'headquarters',
    publication: 'draft',
    visibility: 'branch',
    content: {
      title: 'Abuja branch operations review',
      venue: 'Abuja office · Training room',
      chairperson: 'Ifeoma Nwosu',
      secretary: 'Chiamaka Eze',
      attendees: 'Ifeoma Nwosu, Chiamaka Eze, 9 volunteers',
      agenda:
        '1. Volunteer coordination after recent departures\n2. Office lease renewal\n3. Partnership with Garki Community Centre',
      discussion:
        'Two coordinator roles remain open. The team proposed splitting responsibilities between three senior volunteers until new coordinators are recruited. The office lease renewal offer includes a 7% increase.',
      decisions:
        'Seek headquarters approval for interim coordinators.\nNegotiate the lease renewal before accepting.',
      actions: [
        action('c1', 'Send the lease counter-offer', 'Ifeoma Nwosu', 6, [
          'p-ifeoma',
        ]),
      ],
      nextMeeting: dayOffset(16),
    },
  },
  {
    id: 'demo-record-3',
    workspaceId: 'demo-org',
    branchId: 'uyo',
    authorId: 'p-sarah',
    authorName: 'Sarah Johnson',
    reviewer: 'Alex Morgan',
    day: -6,
    approval: 'approved',
    reviewBy: 'space',
    publication: 'published',
    visibility: 'public',
    content: {
      title: 'Community outreach programme',
      type: 'event',
      venue: 'Ibom Plaza, Uyo',
      chairperson: 'Sarah Johnson',
      secretary: 'Sarah Johnson',
      attendees: 'Uyo branch volunteers, local health workers, 220 families',
      agenda:
        '1. Free health screening\n2. School supplies distribution\n3. Feedback from families',
      discussion:
        'Volunteers screened 180 adults for blood pressure and diabetes, and distributed school supplies to 220 children. Families asked for a follow-up session focused on nutrition.',
      decisions:
        'Hold a nutrition follow-up within three months.\nPublish this summary on the public page for partners.',
      actions: [
        action(
          'd1',
          'Share screening results with the health partner',
          'Sarah Johnson',
          4,
          ['p-sarah'],
          true
        ),
      ],
      nextMeeting: '',
    },
  },
  {
    id: 'demo-record-4',
    workspaceId: 'demo-org',
    authorId: DEMO_USER.id,
    authorName: 'Alex Morgan',
    day: -1,
    approval: 'draft',
    publication: 'draft',
    visibility: 'private',
    content: {
      title: 'Leadership team check-in',
      venue: 'Video call',
      chairperson: 'Alex Morgan',
      secretary: 'Alex Morgan',
      attendees: 'Alex Morgan, Ada Okafor',
      agenda: '1. Succession planning\n2. Board nominations',
      discussion:
        'Early thoughts on board nominations for next year. This draft stays private until the nominees have been approached.',
      decisions: '',
      actions: [],
      nextMeeting: '',
    },
  },
  {
    id: 'demo-record-5',
    workspaceId: 'demo-org',
    authorId: 'p-ada',
    authorName: 'Ada Okafor',
    reviewer: 'Alex Morgan',
    day: -12,
    approval: 'approved',
    publication: 'published',
    visibility: 'workspace',
    content: {
      title: 'Annual general meeting',
      type: 'event',
      venue: 'Eko Hotel · Main hall',
      chairperson: 'Alex Morgan',
      secretary: 'Ada Okafor',
      attendees: '146 members from all branches; quorum confirmed',
      agenda:
        '1. President’s address\n2. Financial statements\n3. Election of officers\n4. Resolutions',
      discussion:
        'The president reviewed the year’s growth across all four branches. The treasurer presented audited accounts showing a 9% surplus. Members debated a proposal to open a branch in Port Harcourt.',
      decisions:
        'The audited financial statements were adopted.\nOfficers for the coming year were elected unopposed.\nA feasibility study for a Port Harcourt branch was approved.',
      actions: [
        action(
          'e1',
          'Commission the Port Harcourt feasibility study',
          'Ada Okafor',
          30,
          ['p-ada']
        ),
      ],
      nextMeeting: '',
    },
  },
  {
    id: 'demo-record-6',
    workspaceId: 'demo-org',
    branchId: 'abuja',
    authorId: 'p-chiamaka',
    authorName: 'Chiamaka Eze',
    reviewer: 'Ifeoma Nwosu',
    day: -14,
    approval: 'changes_requested',
    reviewBy: 'space',
    publication: 'draft',
    visibility: 'branch',
    reviewNote:
      'Please list the new members by name and note who led the orientation.',
    content: {
      title: 'New member welcome session',
      venue: 'Abuja office',
      chairperson: 'Ifeoma Nwosu',
      secretary: 'Chiamaka Eze',
      attendees: 'Branch leads and 11 new members',
      agenda: '1. Introductions\n2. How the branch works\n3. Volunteer sign-up',
      discussion:
        'New members were introduced to the branch’s programmes and signed up for volunteer teams.',
      decisions: 'Pair each new member with a mentor for their first month.',
      actions: [],
      nextMeeting: '',
    },
  },
  {
    id: 'demo-record-7',
    workspaceId: 'demo-org',
    branchId: 'ikeja',
    authorId: 'p-bisi',
    authorName: 'Bisi Adeyemi',
    day: -2,
    approval: 'draft',
    reviewBy: 'space',
    publication: 'draft',
    visibility: 'branch',
    content: {
      title: 'Ikeja youth forum — first session',
      type: 'event',
      venue: 'Ikeja Grammar School hall',
      chairperson: 'Bisi Adeyemi',
      secretary: 'Bisi Adeyemi',
      attendees: '42 students, 3 teachers, 4 volunteers',
      agenda: '1. Career talk\n2. Small-group mentoring\n3. Next topics',
      discussion:
        'Students asked for sessions on technology careers and on starting small businesses.',
      decisions: 'Next session will focus on technology careers.',
      actions: [
        action(
          'f1',
          'Invite two speakers from local tech companies',
          'Bisi Adeyemi',
          10,
          ['p-bisi']
        ),
      ],
      nextMeeting: dayOffset(12),
    },
  },
  {
    id: 'demo-record-8',
    workspaceId: 'demo-group',
    subspaceId: 'reunion',
    authorId: 'p-daniel',
    authorName: 'Daniel Morgan',
    reviewer: 'Grace Morgan',
    day: -3,
    approval: 'approved',
    reviewBy: 'space',
    publication: 'published',
    visibility: 'subspace',
    content: {
      title: 'Family reunion planning call',
      venue: 'Family video call',
      chairperson: 'Daniel Morgan',
      secretary: 'Daniel Morgan',
      attendees: 'Daniel, Ruth, Grace and eight cousins',
      agenda:
        '1. Dates and venue\n2. Travel for relatives abroad\n3. Programme for the weekend',
      discussion:
        'Most relatives prefer the Easter weekend. Two venues were shortlisted: the garden at Aunt Bola’s house in Ibadan, and a lodge in Obudu.',
      decisions:
        'The reunion will hold over the Easter weekend.\nThe garden venue in Ibadan was chosen to keep costs low.',
      actions: [
        action(
          'g1',
          'Collect travel dates from relatives abroad',
          'Ruth Morgan',
          8,
          ['p-ruth']
        ),
        action('g2', 'Draft the weekend programme', 'Daniel Morgan', 12, [
          'p-daniel',
        ]),
      ],
      nextMeeting: dayOffset(18),
    },
  },
  {
    id: 'demo-record-9',
    workspaceId: 'demo-group',
    subspaceId: 'savings',
    authorId: 'p-daniel',
    authorName: 'Daniel Morgan',
    reviewer: 'Alex Morgan',
    day: -7,
    approval: 'approved',
    reviewBy: 'space',
    publication: 'published',
    visibility: 'subspace',
    content: {
      title: 'Savings circle — monthly contributions',
      venue: 'Grace’s house',
      chairperson: 'Grace Morgan',
      secretary: 'Daniel Morgan',
      attendees: 'Seven contributing members',
      agenda:
        '1. Contributions received\n2. This month’s payout\n3. Reunion fund',
      discussion:
        'All seven members contributed ₦50,000. This month’s payout goes to Ruth. Members agreed to set aside part of each contribution for the reunion.',
      decisions:
        '₦10,000 from each contribution will go to the reunion fund from next month.',
      actions: [
        action(
          'h1',
          'Open a separate account for the reunion fund',
          'Grace Morgan',
          7,
          ['p-grace']
        ),
      ],
      nextMeeting: dayOffset(23),
    },
  },
  {
    id: 'demo-record-10',
    workspaceId: 'demo-group',
    subspaceId: 'grandma',
    authorId: 'p-kemi',
    authorName: 'Kemi Morgan',
    day: -2,
    approval: 'draft',
    reviewBy: 'space',
    publication: 'draft',
    visibility: 'subspace',
    content: {
      title: 'Grandma’s 80th — first planning meeting',
      venue: 'Kemi’s flat',
      chairperson: 'Kemi Morgan',
      secretary: 'Kemi Morgan',
      attendees: 'Kemi, Grace and Alex',
      agenda: '1. Surprise or announced?\n2. Guest list\n3. Memory book',
      discussion:
        'We agreed it should be a surprise lunch. Everyone will send a favourite photo and a short message for a memory book.',
      decisions: 'Surprise lunch on her birthday weekend.',
      actions: [
        action('i1', 'Collect photos for the memory book', 'Kemi Morgan', 15, [
          'p-kemi',
        ]),
      ],
      nextMeeting: dayOffset(9),
    },
  },
  {
    id: 'demo-record-11',
    workspaceId: 'demo-group',
    authorId: 'p-grace',
    authorName: 'Grace Morgan',
    reviewer: 'Alex Morgan',
    day: -10,
    approval: 'approved',
    publication: 'published',
    visibility: 'workspace',
    content: {
      title: 'Christmas at home — family gathering',
      type: 'event',
      venue: 'Family house, Ibadan',
      chairperson: 'Grace Morgan',
      secretary: 'Grace Morgan',
      attendees: 'The whole family',
      agenda:
        '1. Who is hosting what\n2. Gifts for the children\n3. Church service',
      discussion:
        'Everyone agreed to bring one dish. The children’s gifts will be pooled so each child gets one meaningful present.',
      decisions: 'Lunch will be at 2 pm after the morning service.',
      actions: [
        action('j1', 'Collect gift contributions', 'Grace Morgan', 20, [
          'p-grace',
        ]),
      ],
      nextMeeting: '',
    },
  },
  {
    id: 'demo-record-12',
    workspaceId: 'demo-personal',
    authorId: DEMO_USER.id,
    authorName: 'Alex Morgan',
    reviewer: 'Alex Morgan',
    day: -3,
    approval: 'approved',
    publication: 'published',
    visibility: 'private',
    content: {
      title: 'Monthly reflection',
      venue: 'Home',
      chairperson: 'Alex Morgan',
      secretary: 'Alex Morgan',
      attendees: 'Just me',
      agenda: '1. What went well\n2. What to change\n3. Focus for next month',
      discussion:
        'The new morning routine is working. Too many evening meetings; protect two evenings a week.',
      decisions: 'No meetings on Tuesday and Thursday evenings.',
      actions: [
        action(
          'k1',
          'Block Tuesday and Thursday evenings',
          'Alex Morgan',
          1,
          [DEMO_USER.id],
          true
        ),
      ],
      nextMeeting: dayOffset(27),
    },
  },
  {
    id: 'demo-record-13',
    workspaceId: 'demo-personal',
    authorId: DEMO_USER.id,
    authorName: 'Alex Morgan',
    day: -6,
    approval: 'draft',
    publication: 'draft',
    visibility: 'private',
    content: {
      title: 'Book club notes — “Things Fall Apart”',
      venue: 'Book club',
      chairperson: '',
      secretary: 'Alex Morgan',
      attendees: 'Six members of the book club',
      agenda: '1. Okonkwo’s choices\n2. Change and tradition',
      discussion:
        'A lively discussion about how the novel portrays change from inside the community.',
      decisions: 'Next book: “Half of a Yellow Sun”.',
      actions: [],
      nextMeeting: dayOffset(25),
    },
  },
  // A year ago today, so Memories can show "On this day".
  {
    id: 'demo-record-14',
    workspaceId: 'demo-org',
    authorId: 'p-ada',
    authorName: 'Ada Okafor',
    reviewer: 'Alex Morgan',
    day: -365,
    approval: 'approved',
    publication: 'published',
    visibility: 'workspace',
    content: {
      title: 'Founders’ day thanksgiving',
      type: 'event',
      venue: 'Headquarters hall, Victoria Island',
      chairperson: 'Alex Morgan',
      secretary: 'Ada Okafor',
      attendees: 'Members from every branch, founding members and their families',
      agenda: '1. Thanksgiving service\n2. The story of the first ten years\n3. Recognition of founding members',
      discussion:
        'Members gathered to give thanks for ten years of the collective. Three founding members told how the first branch began in a single rented room in Lagos.',
      decisions: 'Founders’ day becomes an annual gathering.\nEvery branch sends one story of the year to headquarters.',
      actions: [],
      nextMeeting: '',
    },
  },
];

function history(sample: Sample, content: RecordContent): RecordVersion[] {
  const author = { by: sample.authorName, actorId: sample.authorId };
  const snapshot = (approval: Approval, publication: Publication) => ({
    approval,
    publication,
    visibility: sample.visibility,
  });
  const events: RecordVersion[] = [
    {
      at: instant(sample.day, 9),
      ...author,
      action: 'Created draft',
      content,
      state: snapshot('draft', 'draft'),
    },
  ];
  if (sample.approval === 'draft') return events;
  events.push({
    at: instant(sample.day, 15),
    ...author,
    action: 'submit',
    content,
    state: snapshot('pending', 'draft'),
  });
  if (sample.approval === 'changes_requested') {
    events.push({
      at: instant(sample.day + 1, 11),
      by: 'Ada Okafor',
      actorId: 'p-ada',
      action: 'request_changes',
      content,
      state: snapshot('changes_requested', 'draft'),
      note: sample.reviewNote,
    });
    return events;
  }
  if (sample.approval === 'pending') return events;
  const reviewer = {
    by: sample.reviewer || 'Alex Morgan',
    actorId: sample.reviewer === 'Ada Okafor' ? 'p-ada' : sample.reviewer === 'Ifeoma Nwosu' ? 'p-ifeoma' : DEMO_USER.id,
  };
  events.push({
    at: instant(sample.day + 1, 10),
    ...reviewer,
    action: 'approve',
    content,
    state: snapshot('approved', 'draft'),
  });
  if (sample.publication !== 'draft')
    events.push({
      at: instant(sample.day + 1, 12),
      ...reviewer,
      action: 'publish',
      content,
      state: snapshot('approved', 'published'),
    });
  return events;
}
export function demoRecords(): MinutesRecord[] {
  return samples.map((sample) => {
    const content = contentOf({
      ...emptyContent(),
      date: dayOffset(sample.day),
      ...sample.content,
    });
    const events = history(sample, content);
    return {
      ...content,
      id: sample.id,
      workspaceId: sample.workspaceId,
      branchId: sample.branchId || null,
      subspaceId: sample.subspaceId || null,
      authorId: sample.authorId,
      authorName: sample.authorName,
      approval: sample.approval,
      publication: sample.publication,
      visibility: sample.visibility,
      reviewNote: sample.reviewNote || '',
      ...(sample.reviewBy ? { reviewBy: sample.reviewBy } : {}),
      createdAt: events[0].at,
      updatedAt: events[events.length - 1].at,
      revision: events.length,
      history: events,
    };
  });
}

export function demoGoals(): MinutesGoal[] {
  const goal = (
    g: Omit<MinutesGoal, 'revision' | 'createdAt' | 'updatedAt' | 'status'> & {
      status?: MinutesGoal['status'];
    }
  ): MinutesGoal => ({
    status: 'active',
    revision: 1,
    createdAt: instant(-20),
    updatedAt: instant(-2),
    ...g,
  });
  return [
    goal({
      id: 'demo-goal-org',
      workspaceId: 'demo-org',
      branchId: null,
      subspaceId: null,
      creatorId: DEMO_USER.id,
      title: 'Bring every branch decision into one history',
      description:
        'All four branches keep their minutes in Minutes, reviewed by headquarters.',
      targetDate: dayOffset(36),
      visibility: 'workspace',
      milestones: [
        {
          id: 'm1',
          title: 'Lagos and Ikeja using digital minutes',
          assigneeIds: ['p-tunde'],
          done: true,
        },
        {
          id: 'm2',
          title: 'Abuja using digital minutes',
          assigneeIds: ['p-ifeoma'],
          done: false,
        },
        {
          id: 'm3',
          title: 'Uyo using digital minutes',
          assigneeIds: ['p-sarah'],
          done: true,
        },
        {
          id: 'm4',
          title: 'Headquarters reviews within five days',
          assigneeIds: ['p-ada'],
          done: false,
        },
      ],
    }),
    goal({
      id: 'demo-goal-uyo',
      workspaceId: 'demo-org',
      branchId: 'uyo',
      subspaceId: null,
      creatorId: 'p-sarah',
      title: 'Reach 500 families through outreach',
      description: 'Health screenings and school supplies across Akwa Ibom.',
      targetDate: dayOffset(80),
      visibility: 'branch',
      milestones: [
        {
          id: 'm1',
          title: 'First outreach (220 families)',
          assigneeIds: ['p-sarah'],
          done: true,
        },
        {
          id: 'm2',
          title: 'Nutrition follow-up',
          assigneeIds: ['p-sarah'],
          done: false,
        },
        { id: 'm3', title: 'Second outreach', assigneeIds: [], done: false },
      ],
    }),
    goal({
      id: 'demo-goal-agm',
      workspaceId: 'demo-org',
      branchId: null,
      subspaceId: null,
      creatorId: 'p-ada',
      title: 'Prepare the Port Harcourt feasibility study',
      description: 'Approved at the annual general meeting.',
      targetDate: dayOffset(60),
      visibility: 'workspace',
      status: 'paused',
      milestones: [
        {
          id: 'm1',
          title: 'Appoint the study lead',
          assigneeIds: ['p-ada'],
          done: false,
        },
      ],
    }),
    goal({
      id: 'demo-goal-fund',
      workspaceId: 'demo-group',
      branchId: null,
      subspaceId: 'savings',
      creatorId: 'p-daniel',
      title: 'Raise ₦2,000,000 for the reunion',
      description: 'Set aside from the monthly savings circle.',
      targetDate: dayOffset(120),
      visibility: 'subspace',
      milestones: [
        {
          id: 'm1',
          title: 'Open the reunion account',
          assigneeIds: ['p-grace'],
          done: true,
        },
        {
          id: 'm2',
          title: 'Reach ₦1,000,000',
          assigneeIds: ['p-daniel'],
          done: false,
        },
        {
          id: 'm3',
          title: 'Reach ₦2,000,000',
          assigneeIds: ['p-daniel'],
          done: false,
        },
      ],
    }),
    goal({
      id: 'demo-goal-family',
      workspaceId: 'demo-group',
      branchId: null,
      subspaceId: null,
      creatorId: DEMO_USER.id,
      title: 'Capture a story from every generation',
      description:
        'Record grandparents, parents and children telling one family story each.',
      targetDate: dayOffset(90),
      visibility: 'workspace',
      milestones: [
        {
          id: 'm1',
          title: 'Grandma’s story',
          assigneeIds: ['p-kemi'],
          done: true,
        },
        {
          id: 'm2',
          title: 'Parents’ story',
          assigneeIds: [DEMO_USER.id],
          done: false,
        },
        {
          id: 'm3',
          title: 'Children’s story',
          assigneeIds: ['p-ruth'],
          done: false,
        },
      ],
    }),
    goal({
      id: 'demo-goal-books',
      workspaceId: 'demo-personal',
      branchId: null,
      subspaceId: null,
      creatorId: DEMO_USER.id,
      title: 'Read twelve books this year',
      description: 'One book a month, with notes in this space.',
      targetDate: dayOffset(200),
      visibility: 'private',
      status: 'active',
      milestones: [
        {
          id: 'm1',
          title: 'Books 1–4',
          assigneeIds: [DEMO_USER.id],
          done: true,
        },
        {
          id: 'm2',
          title: 'Books 5–8',
          assigneeIds: [DEMO_USER.id],
          done: true,
        },
        {
          id: 'm3',
          title: 'Books 9–12',
          assigneeIds: [DEMO_USER.id],
          done: false,
        },
      ],
    }),
  ];
}

export function demoQuotes(): DemoQuote[] {
  return [
    {
      id: 'demo-quote-1',
      workspaceId: 'demo-org',
      text: 'Alone we can do so little; together we can do so much.',
      attribution: 'Helen Keller',
      startAt: instant(-3, 8),
      endAt: instant(4, 20),
      status: 'scheduled',
    },
    {
      id: 'demo-quote-2',
      workspaceId: 'demo-org',
      text: 'If you want to go fast, go alone. If you want to go far, go together.',
      attribution: 'African proverb',
      startAt: instant(5, 8),
      endAt: instant(12, 20),
      status: 'scheduled',
    },
    {
      id: 'demo-quote-3',
      workspaceId: 'demo-group',
      text: 'A family is a garden; every generation adds a new flower.',
      attribution: 'Grandma Morgan',
      startAt: instant(-1, 8),
      endAt: instant(6, 20),
      status: 'scheduled',
    },
  ];
}

export function demoAttachments(): DemoAttachment[] {
  const file = (
    id: string,
    recordId: string,
    workspaceId: string,
    filename: string,
    mime: string,
    size: number,
    src: string,
    day: number,
    shareInMemories: boolean,
    caption?: string
  ): DemoAttachment => ({
    id,
    recordId,
    workspaceId,
    filename,
    mime,
    size,
    src,
    // Same-day files keep their listed order (seconds follow the file number).
    createdAt: new Date(new Date(instant(day, 16)).getTime() + Number(id.replace(/\D/g, '') || 0) * 1000).toISOString(),
    shareInMemories,
    caption,
  });
  return [
    file(
      'demo-file-1',
      'demo-record-5',
      'demo-org',
      'AGM main hall.svg',
      'image/svg+xml',
      4200,
      '/demo/memories/agm-hall.svg',
      -12,
      true,
      'Members gathering for the annual general meeting'
    ),
    file(
      'demo-file-2',
      'demo-record-3',
      'demo-org',
      'Outreach day in Uyo.svg',
      'image/svg+xml',
      4600,
      '/demo/memories/outreach.svg',
      -6,
      true,
      'Volunteers and families at Ibom Plaza'
    ),
    file(
      'demo-file-3',
      'demo-record-1',
      'demo-org',
      'Lagos office at dusk.svg',
      'image/svg+xml',
      3900,
      '/demo/memories/lagos.svg',
      -9,
      true,
      'After the Lagos monthly meeting'
    ),
    file(
      'demo-file-4',
      'demo-record-3',
      'demo-org',
      'Outreach highlights.webm',
      'video/webm',
      404176,
      '/demo/memories/highlights.webm',
      -6,
      true,
      'A short highlight reel from the outreach day'
    ),
    file(
      'demo-file-5',
      'demo-record-5',
      'demo-org',
      'AGM attendance summary.txt',
      'text/plain',
      640,
      '/demo/files/agm-attendance.txt',
      -12,
      false
    ),
    file(
      'demo-file-6',
      'demo-record-8',
      'demo-group',
      'Garden venue in Ibadan.svg',
      'image/svg+xml',
      4100,
      '/demo/memories/garden.svg',
      -3,
      true,
      'The garden chosen for the reunion'
    ),
    file(
      'demo-file-7',
      'demo-record-11',
      'demo-group',
      'Christmas lunch.svg',
      'image/svg+xml',
      4300,
      '/demo/memories/dinner.svg',
      -10,
      true,
      'Christmas lunch at the family house'
    ),
    // The outreach event's files form a full album: two photos, a video and its programme.
    file(
      'demo-file-8',
      'demo-record-3',
      'demo-org',
      'Health screening tent.svg',
      'image/svg+xml',
      3800,
      '/demo/memories/screening.svg',
      -6,
      true,
      'The free health screening tent'
    ),
    file(
      'demo-file-9',
      'demo-record-3',
      'demo-org',
      'Outreach programme and screening summary.txt',
      'text/plain',
      720,
      '/demo/files/outreach-programme.txt',
      -6,
      false
    ),
    file(
      'demo-file-10',
      'demo-record-14',
      'demo-org',
      'Founders day thanksgiving.svg',
      'image/svg+xml',
      4400,
      '/demo/memories/thanksgiving.svg',
      -365,
      true,
      'Founders and members at the thanksgiving service'
    ),
  ];
}
export function demoTaskProgress(): DemoTaskProgress[] {
  return [
    { recordId: 'demo-record-0', actionId: 'a1', userId: 'p-ada', done: true },
    {
      recordId: 'demo-record-0',
      actionId: 'a2',
      userId: 'p-tunde',
      done: true,
    },
    {
      recordId: 'demo-record-1',
      actionId: 'b2',
      userId: 'p-emeka',
      done: true,
    },
  ];
}
/** Sample likes, so Memories and Quotes show who else loved them. */
export function demoFavorites(): FavoriteEntry[] {
  const like = (kind: FavoriteEntry['kind'], itemId: string, workspaceId: string, userIds: string[]) =>
    userIds.map((userId) => ({ kind, itemId, workspaceId, userId }));
  return [
    ...like('memory', 'demo-file-1', 'demo-org', [DEMO_USER.id, 'p-ada', 'p-tunde', 'p-sarah']),
    ...like('memory', 'demo-file-2', 'demo-org', ['p-sarah', 'p-ifeoma', 'p-chiamaka']),
    ...like('memory', 'demo-file-4', 'demo-org', ['p-sarah', 'p-emeka']),
    ...like('memory', 'demo-file-6', 'demo-group', [DEMO_USER.id, 'p-daniel', 'p-ruth', 'p-grace']),
    ...like('memory', 'demo-file-7', 'demo-group', ['p-grace', 'p-kemi']),
    ...like('quote', 'demo-quote-1', 'demo-org', [DEMO_USER.id, 'p-ada', 'p-chiamaka']),
    ...like('quote', 'demo-quote-3', 'demo-group', ['p-grace', 'p-kemi', 'p-ruth']),
  ];
}
/** Sample votes: one waiting for the visitor, one only Lagos can vote on, one decided, one in the family. */
export function demoResolutions(): MinutesResolution[] {
  const spaces = demoWorkspaces();
  const vote = (
    sample: Pick<MinutesResolution, 'id' | 'workspaceId' | 'title' | 'motion' | 'majority' | 'quorum' | 'secret' | 'proposerId' | 'proposerName'> & {
      branchId?: string | null;
      subspaceId?: string | null;
      opened: number;
      closes: number;
      ballots: [string, Ballot['choice']][];
      outcome?: MinutesResolution['outcome'];
    }
  ): MinutesResolution => {
    const space = spaces.find((entry) => entry.id === sample.workspaceId)!;
    const branchId = sample.branchId || null;
    const subspaceId = sample.subspaceId || null;
    const closed = !!sample.outcome;
    return {
      id: sample.id,
      workspaceId: sample.workspaceId,
      branchId,
      subspaceId,
      proposerId: sample.proposerId,
      proposerName: sample.proposerName,
      title: sample.title,
      motion: sample.motion,
      majority: sample.majority,
      quorum: sample.quorum,
      secret: sample.secret,
      eligibleIds: eligibleVoters(space, branchId, subspaceId),
      ballots: sample.ballots.map(([userId, choice], index) => ({ userId, choice, at: instant(sample.opened, 11 + index) })),
      opensAt: instant(sample.opened, 9),
      closesAt: instant(sample.closes, 18),
      status: closed ? 'closed' : 'open',
      outcome: sample.outcome || null,
      closedAt: closed ? instant(sample.closes, 18) : null,
      closedEarlyBy: null,
      revision: sample.ballots.length + 1,
      createdAt: instant(sample.opened, 9),
      updatedAt: instant(sample.opened, 12),
    };
  };
  return [
    vote({
      id: 'demo-vote-1',
      workspaceId: 'demo-org',
      title: 'Adopt digital minutes in every branch',
      motion:
        'That every branch records its meetings in Minutes from 1 January, and that existing paper minutes are scanned and attached to the matching record.',
      majority: 'two_thirds',
      quorum: 50,
      secret: false,
      proposerId: 'p-ada',
      proposerName: 'Ada Okafor',
      opened: -2,
      closes: 3,
      ballots: [
        ['p-ada', 'for'],
        ['p-tunde', 'for'],
        ['p-sarah', 'for'],
        ['p-chiamaka', 'against'],
      ],
    }),
    vote({
      id: 'demo-vote-2',
      workspaceId: 'demo-org',
      branchId: 'lagos',
      title: 'Move the Lagos monthly meeting to Saturdays',
      motion: 'That the Lagos branch holds its monthly meeting on the first Saturday of each month at 10:00, starting in January.',
      majority: 'simple',
      quorum: 50,
      secret: true,
      proposerId: 'p-tunde',
      proposerName: 'Tunde Bakare',
      opened: -1,
      closes: 4,
      ballots: [['p-emeka', 'for']],
    }),
    vote({
      id: 'demo-vote-3',
      workspaceId: 'demo-org',
      title: 'Approve the 2027 outreach budget',
      motion: 'That ₦1,200,000 is approved for the 2027 community outreach programme, released in two equal tranches in January and July.',
      majority: 'simple',
      quorum: 50,
      secret: false,
      proposerId: DEMO_USER.id,
      proposerName: DEMO_USER.name,
      opened: -12,
      closes: -5,
      ballots: [
        [DEMO_USER.id, 'for'],
        ['p-ada', 'for'],
        ['p-tunde', 'for'],
        ['p-ifeoma', 'for'],
        ['p-sarah', 'for'],
        ['p-emeka', 'against'],
        ['p-chiamaka', 'abstain'],
      ],
      outcome: 'carried',
    }),
    vote({
      id: 'demo-vote-4',
      workspaceId: 'demo-group',
      title: 'Hold the reunion in Ibadan in August',
      motion: 'That the 2027 family reunion takes place in Ibadan over the second weekend of August, at the garden venue Daniel visited.',
      majority: 'simple',
      quorum: 50,
      secret: false,
      proposerId: 'p-grace',
      proposerName: 'Grace Morgan',
      opened: -1,
      closes: 5,
      ballots: [
        ['p-grace', 'for'],
        ['p-daniel', 'for'],
        ['p-ruth', 'against'],
      ],
    }),
  ];
}
export function demoState(): DemoState {
  return {
    workspaces: demoWorkspaces(),
    records: demoRecords(),
    goals: demoGoals(),
    quotes: demoQuotes(),
    attachments: demoAttachments(),
    taskProgress: demoTaskProgress(),
    favorites: demoFavorites(),
    resolutions: demoResolutions(),
  };
}
/** Pending invitations shown in the demo, so the invitation list is not empty. */
export function demoInvitationsFor(workspaceId: string) {
  if (workspaceId === 'demo-org')
    return [
      {
        email: 'kunle@example.com',
        role: 'secretary' as const,
        branchIds: ['lagos'],
        subspaceGrants: [],
        days: 6,
      },
    ];
  if (workspaceId === 'demo-group')
    return [
      {
        email: 'tobi@example.com',
        role: 'member' as const,
        branchIds: [],
        subspaceGrants: [{ subspaceId: 'reunion', access: 'viewer' as const }],
        days: 5,
      },
    ];
  return [];
}
