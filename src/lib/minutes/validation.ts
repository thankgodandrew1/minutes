import type { RecordContent } from './types';

export class InputError extends Error {}
export function stringField(
  value: unknown,
  name: string,
  max = 12000,
  required = false
): string {
  if (
    typeof value !== 'string' ||
    value.length > max ||
    (required && !value.trim())
  )
    throw new InputError(`Please provide a valid ${name}.`);
  return value.trim();
}
export function parseContent(input: Record<string, unknown>): RecordContent {
  const date = stringField(input.date, 'meeting date', 10, true);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw new InputError('Please provide a valid date.');
  if (!['meeting', 'event'].includes(String(input.type)))
    throw new InputError('Invalid record type.');
  if (!Array.isArray(input.actions) || input.actions.length > 100)
    throw new InputError('Invalid action items.');
  if (
    input.actions.some((a) => !a || typeof a !== 'object' || Array.isArray(a))
  )
    throw new InputError('Invalid action items.');
  const actions = input.actions.map(
    (a: Record<string, unknown>, index: number) => ({
      id: typeof a.id === 'string' && /^[a-zA-Z0-9-]{1,100}$/.test(a.id) ? a.id : String(index),
      title: stringField(a.title, 'action item', 500, true),
      assignee: stringField(a.assignee, 'assignee', 200),
      assigneeIds: Array.isArray(a.assigneeIds) && a.assigneeIds.length <= 50 && a.assigneeIds.every((id) => typeof id === 'string' && id.length <= 100)
        ? Array.from(new Set(a.assigneeIds as string[])) : [],
      dueDate: stringField(a.dueDate, 'due date', 10),
      done: a.done === true,
    })
  );
  if (new Set(actions.map((action) => action.id)).size !== actions.length)
    throw new InputError('Action item IDs must be unique.');
  return {
    title: stringField(input.title, 'title', 200, true),
    type: input.type as 'meeting' | 'event',
    date,
    venue: stringField(input.venue, 'venue', 300),
    chairperson: stringField(input.chairperson, 'chairperson', 200),
    secretary: stringField(input.secretary, 'secretary', 200),
    attendees: stringField(input.attendees, 'attendees', 4000),
    agenda: stringField(input.agenda, 'agenda'),
    discussion: stringField(input.discussion, 'discussion', 50000),
    decisions: stringField(input.decisions, 'decisions'),
    actions,
    nextMeeting: stringField(input.nextMeeting, 'next meeting', 10),
  };
}
