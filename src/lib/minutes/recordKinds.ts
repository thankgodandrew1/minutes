import type { RecordContent } from './types';

/**
 * Meeting minutes and event records share one stored shape, so review, history and audiences
 * work the same; each kind presents its own fields, words and order.
 */
export interface RecordKind {
  noun: string;
  newTitle: string;
  titlePlaceholder: string;
  venue: string;
  venuePlaceholder: string;
  chairperson: string;
  secretary: string;
  attendees: string;
  attendeesPlaceholder: string;
  agenda: string;
  agendaPlaceholder: string;
  discussion: string;
  discussionPlaceholder: string;
  decisions: string;
  decisionsPlaceholder: string;
  actions: string;
  /** Events have no "next meeting". */
  nextMeeting: string | null;
}
export const RECORD_KINDS: Record<RecordContent['type'], RecordKind> = {
  meeting: {
    noun: 'Meeting minutes',
    newTitle: 'New meeting minutes',
    titlePlaceholder: 'e.g. Monthly branch meeting',
    venue: 'Venue',
    venuePlaceholder: 'Location or meeting link',
    chairperson: 'Chairperson',
    secretary: 'Secretary',
    attendees: 'Attendees',
    attendeesPlaceholder: 'Separate names with commas',
    agenda: 'Agenda',
    agendaPlaceholder: 'What will be discussed?',
    discussion: 'Discussion & notes',
    discussionPlaceholder: 'Capture the details that matter…',
    decisions: 'Decisions',
    decisionsPlaceholder: 'What was agreed or resolved?',
    actions: 'Action items',
    nextMeeting: 'Next meeting',
  },
  event: {
    noun: 'Event record',
    newTitle: 'New event record',
    titlePlaceholder: 'e.g. Community outreach in Uyo',
    venue: 'Where',
    venuePlaceholder: 'Place, town or address',
    chairperson: 'Hosted by',
    secretary: 'Recorded by',
    attendees: 'Who was there',
    attendeesPlaceholder: 'e.g. 220 families, Uyo volunteers',
    agenda: 'Programme',
    agendaPlaceholder: 'The order of events, one per line',
    discussion: 'What happened',
    discussionPlaceholder: 'Tell the story: what took place, who took part, what it meant…',
    decisions: 'Highlights & outcomes',
    decisionsPlaceholder: 'Moments worth remembering and what came of the event, one per line',
    actions: 'Follow-ups',
    nextMeeting: null,
  },
};
export const kindOf = (type: RecordContent['type'] | undefined) => RECORD_KINDS[type === 'event' ? 'event' : 'meeting'];
