import type { RecordContent } from './types';

/** Starting points for common meetings and events. They fill empty fields only. */
export interface RecordTemplate {
  id: string;
  type: RecordContent['type'];
  label: string;
  fill: Partial<Pick<RecordContent, 'agenda' | 'attendees' | 'decisions'>>;
}
export const RECORD_TEMPLATES: RecordTemplate[] = [
  {
    id: 'board',
    type: 'meeting',
    label: 'Board or committee',
    fill: {
      agenda:
        'Opening and apologies\nConfirmation of the last minutes\nMatters arising\nReports\nDecisions needed\nAny other business\nDate of the next meeting',
    },
  },
  {
    id: 'agm',
    type: 'meeting',
    label: 'Annual general meeting',
    fill: {
      agenda:
        'Opening and confirmation of quorum\nMinutes of the last AGM\nAnnual report\nFinancial statements\nElection of officers\nResolutions\nAny other business',
    },
  },
  {
    id: 'family',
    type: 'meeting',
    label: 'Family meeting',
    fill: { agenda: 'Welcome and prayer\nNews from each household\nContributions and savings\nPlans and events\nDecisions\nClosing' },
  },
  {
    id: 'checkin',
    type: 'meeting',
    label: 'Project check-in',
    fill: { agenda: 'Done since last time\nWhat is blocked\nWhat comes next\nDecisions\nNext steps' },
  },
  {
    id: 'outreach',
    type: 'event',
    label: 'Community outreach',
    fill: { agenda: 'Arrival and welcome\nMain activity\nDistribution\nFeedback from the community\nClose' },
  },
  {
    id: 'celebration',
    type: 'event',
    label: 'Celebration',
    fill: { agenda: 'Arrival of guests\nOpening prayer\nSpeeches and tributes\nCutting of the cake\nMeal and music\nVote of thanks' },
  },
  {
    id: 'memorial',
    type: 'event',
    label: 'Memorial or funeral',
    fill: { agenda: 'Opening hymn or prayer\nReadings\nTributes\nEulogy\nClosing prayer\nRepast' },
  },
  {
    id: 'milestone',
    type: 'event',
    label: 'Milestone or anniversary',
    fill: { agenda: 'Welcome\nThe story so far\nRecognition of founders and members\nLooking ahead\nThanksgiving' },
  },
];
/** Fills only the fields that are still empty, so a template never overwrites someone's writing. */
export function applyTemplate(content: RecordContent, template: RecordTemplate): RecordContent {
  const next = { ...content };
  for (const [field, value] of Object.entries(template.fill) as [keyof RecordTemplate['fill'], string][])
    if (!next[field].trim()) next[field] = value;
  return next;
}
