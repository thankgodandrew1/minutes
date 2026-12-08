import type { MinutesRecord } from './types';

/** Searching records across every workspace a person belongs to. The caller passes only records they can read. */
export const SEARCH_LIMIT = 30;
export const SEARCH_MAX_LENGTH = 80;

export type SearchField = 'title' | 'decisions' | 'discussion' | 'agenda' | 'attendees' | 'actions' | 'venue';
const FIELDS: { field: SearchField; weight: number }[] = [
  { field: 'title', weight: 8 },
  { field: 'decisions', weight: 4 },
  { field: 'actions', weight: 3 },
  { field: 'agenda', weight: 2 },
  { field: 'discussion', weight: 1 },
  { field: 'attendees', weight: 1 },
  { field: 'venue', weight: 1 },
];
export const SEARCH_FIELD_LABELS: Record<SearchField, string> = {
  title: 'Title', decisions: 'Decisions', discussion: 'Discussion', agenda: 'Agenda', attendees: 'Attendees', actions: 'Action items', venue: 'Venue',
};

export interface SearchHit {
  workspaceId: string;
  recordId: string;
  title: string;
  date: string;
  type: MinutesRecord['type'];
  approval: MinutesRecord['approval'];
  publication: MinutesRecord['publication'];
  branchId: string | null;
  subspaceId: string | null;
  field: SearchField;
  snippet: string;
  score: number;
}

/** Lower-case words of two or more letters or digits, without accents, so "Ọ̀yọ́" finds "oyo". */
// Built with RegExp() because the project compiles to ES5, where the u flag cannot be written literally.
const MARKS = new RegExp('\\p{M}+', 'gu');
const WORDS = new RegExp('[\\p{L}\\p{N}]{2,}', 'gu');
const WORD_CHAR = new RegExp('^[\\p{L}\\p{N}]$', 'u');
export const fold = (value: string) => value.normalize('NFD').replace(MARKS, '').toLocaleLowerCase();
export function searchTerms(query: string) {
  return Array.from(new Set(fold(query.slice(0, SEARCH_MAX_LENGTH)).match(WORDS) || [])).slice(0, 8);
}
/** Accented forms each plain letter also matches, covering French, Yoruba, Igbo and Hausa spelling. */
const ACCENTS: Record<string, string> = {
  a: 'aàáâãäåāăą', e: 'eèéêëēĕėęěẹ', i: 'iìíîïĩīįịı', o: 'oòóôõöøōŏőọơ', u: 'uùúûüũūŭůűųụư',
  n: 'nñńňǹṅ', s: 'sśšşṣ', c: 'cçćč', y: 'yýÿ', g: 'gğ', b: 'bɓ', d: 'dɗ', k: 'kƙ',
};
/**
 * A pattern for MongoDB that finds a folded term in stored text, accented or not:
 * each letter matches its accented forms (either case), optionally followed by combining marks.
 * Terms hold only letters and digits (see searchTerms), so nothing needs escaping.
 */
export function termPattern(term: string) {
  return Array.from(term)
    .map((letter) => {
      const forms = ACCENTS[letter];
      const plain = WORD_CHAR.test(letter) ? letter : '';
      return `${forms ? `[${forms}${forms.toLocaleUpperCase()}]` : plain}[̀-ͯ]*`;
    })
    .join('');
}

function textOf(record: MinutesRecord, field: SearchField) {
  if (field === 'actions') return (record.actions || []).map((action) => `${action.title} ${action.assignee || ''}`).join(' · ');
  return String(record[field] || '');
}
function snippetAround(text: string, term: string) {
  const plain = text.replace(/\s+/g, ' ').trim();
  const at = fold(plain).indexOf(term);
  if (at < 0) return plain.slice(0, 140);
  const start = Math.max(0, at - 50);
  const end = Math.min(plain.length, at + term.length + 90);
  return `${start ? '…' : ''}${plain.slice(start, end)}${end < plain.length ? '…' : ''}`;
}

/** Every term must appear somewhere in the record; title and decisions count most, newer records break ties. */
export function searchRecords(records: MinutesRecord[], query: string, limit = SEARCH_LIMIT): SearchHit[] {
  const terms = searchTerms(query);
  if (!terms.length) return [];
  const hits: SearchHit[] = [];
  for (const record of records) {
    const texts = FIELDS.map(({ field, weight }) => ({ field, weight, text: textOf(record, field), folded: fold(textOf(record, field)) }));
    if (!terms.every((term) => texts.some((entry) => entry.folded.includes(term)))) continue;
    let score = 0;
    let best = texts[0];
    let bestScore = -1;
    for (const entry of texts) {
      const found = terms.filter((term) => entry.folded.includes(term)).length;
      score += found * entry.weight;
      if (found && found * entry.weight > bestScore) {
        best = entry;
        bestScore = found * entry.weight;
      }
    }
    const term = terms.find((item) => best.folded.includes(item)) || terms[0];
    hits.push({
      workspaceId: record.workspaceId,
      recordId: record.id,
      title: record.title || 'Untitled',
      date: record.date,
      type: record.type,
      approval: record.approval,
      publication: record.publication,
      branchId: record.branchId ?? null,
      subspaceId: record.subspaceId ?? null,
      field: best.field,
      snippet: best.field === 'title' ? snippetAround(texts.find((entry) => entry.field === 'decisions')?.text || record.title, term) : snippetAround(best.text, term),
      score,
    });
  }
  return hits.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date)).slice(0, limit);
}
