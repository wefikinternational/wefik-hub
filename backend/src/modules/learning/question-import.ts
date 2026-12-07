import * as XLSX from 'xlsx';

/**
 * Reads question-bank questions from a CSV or Excel sheet (first sheet, first row = headers).
 *
 * Columns (header names are case-insensitive; spaces, "_" and "-" are ignored):
 *   type         single | multi | true/false | short  (also MCQ_SINGLE, MCQ_MULTI, TRUE_FALSE, SHORT; blank = guessed)
 *   question     the question text (required)
 *   option a … option f   answer choices for single/multi
 *   correct      single/multi: option letters, e.g. "B" or "A;C"; true/false: true or false;
 *                short: accepted answers separated by "|" (matching ignores case)
 *   points       whole number 0–100 (default 1)
 *   explanation  optional, shown after the quiz when answers are revealed
 * Rows that are completely empty are skipped. Only the shape is checked here; the service's question
 * validator gives the final word, with the same row numbers.
 */
export type ImportedQuestion = {
  row: number;
  type: 'MCQ_SINGLE' | 'MCQ_MULTI' | 'TRUE_FALSE' | 'SHORT';
  text: string;
  options: { id: string; text: string }[];
  correct: string[];
  points: number;
  explanation?: string;
};

export const IMPORT_MAX_ROWS = 500;
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f'];
const key = (h: unknown) => String(h ?? '').toLowerCase().replace(/[\s_\-.]/g, '');

const TYPE_ALIASES: Record<string, ImportedQuestion['type']> = {
  mcqsingle: 'MCQ_SINGLE', single: 'MCQ_SINGLE', singlechoice: 'MCQ_SINGLE', mcq: 'MCQ_SINGLE', one: 'MCQ_SINGLE',
  mcqmulti: 'MCQ_MULTI', multi: 'MCQ_MULTI', multiple: 'MCQ_MULTI', multiplechoice: 'MCQ_MULTI', multichoice: 'MCQ_MULTI',
  truefalse: 'TRUE_FALSE', tf: 'TRUE_FALSE', trueorfalse: 'TRUE_FALSE', 'true/false': 'TRUE_FALSE',
  short: 'SHORT', shortanswer: 'SHORT', text: 'SHORT',
};
const TRUE_WORDS = new Set(['true', 't', 'yes', 'y']);
const FALSE_WORDS = new Set(['false', 'f', 'no', 'n']);

export function parseQuestionSheet(buffer: Buffer): { questions: ImportedQuestion[]; errors: string[] } {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'buffer', raw: false, cellDates: false, dense: true });
  } catch {
    return { questions: [], errors: ['Could not read the file. Upload a .csv or .xlsx file.'] };
  }
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return { questions: [], errors: ['The file has no sheet.'] };
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '', blankrows: true });
  return parseQuestionRows(grid.map((r) => (r as unknown[]).map((c) => String(c ?? ''))));
}

export function parseQuestionRows(grid: string[][]): { questions: ImportedQuestion[]; errors: string[] } {
  const errors: string[] = [];
  const questions: ImportedQuestion[] = [];
  const header = (grid[0] ?? []).map(key);
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const cType = col('type', 'questiontype');
  const cText = col('question', 'questiontext', 'text');
  const cCorrect = col('correct', 'answer', 'answers', 'correctanswer', 'correctanswers');
  const cPoints = col('points', 'marks', 'score');
  const cExpl = col('explanation', 'reason', 'why');
  const cOpts = LETTERS.map((l) => col(`option${l}`, l, `choice${l}`));
  if (cText < 0 || cCorrect < 0) {
    return { questions, errors: ['The first row must be the headers, with at least "question" and "correct" columns. Download the template to see the layout.'] };
  }

  for (let i = 1; i < grid.length; i++) {
    const cells = grid[i] ?? [];
    const row = i + 1; // spreadsheet row number (header is row 1)
    if (cells.every((c) => !String(c).trim())) continue;
    const at = (c: number) => (c >= 0 ? String(cells[c] ?? '').trim() : '');
    const fail = (m: string) => errors.push(`Row ${row}: ${m}`);

    const text = at(cText);
    if (!text) { fail('the question is empty'); continue; }
    const options = cOpts
      .map((c, k) => ({ id: LETTERS[k], text: at(c) }))
      .filter((o) => o.text);
    const correctRaw = at(cCorrect);

    let type: ImportedQuestion['type'] | undefined;
    const rawType = at(cType);
    if (rawType) {
      type = TYPE_ALIASES[key(rawType)] ?? TYPE_ALIASES[rawType.toLowerCase().replace(/\s/g, '')];
      if (!type) { fail(`unknown type "${rawType}" (use single, multi, true/false or short)`); continue; }
    } else if (options.length) {
      type = correctRaw.split(/[;,|]/).filter((s) => s.trim()).length > 1 ? 'MCQ_MULTI' : 'MCQ_SINGLE';
    } else {
      // only the words true/false make a guess of true/false (yes/no may be short answers)
      type = ['true', 'false'].includes(correctRaw.toLowerCase()) ? 'TRUE_FALSE' : 'SHORT';
    }

    let correct: string[] = [];
    if (type === 'MCQ_SINGLE' || type === 'MCQ_MULTI') {
      const parts = correctRaw.split(/[;,|\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
      const ids = parts.map((p) => (/^[1-6]$/.test(p) ? LETTERS[Number(p) - 1] : p));
      const bad = ids.filter((p) => !options.some((o) => o.id === p));
      if (!parts.length) { fail('"correct" is empty (give the option letter, e.g. B)'); continue; }
      if (bad.length) { fail(`"correct" must be letters of filled-in options (got ${bad.map((b) => b.toUpperCase()).join(', ')})`); continue; }
      correct = [...new Set(ids)];
    } else if (type === 'TRUE_FALSE') {
      const v = correctRaw.toLowerCase();
      if (TRUE_WORDS.has(v)) correct = ['true'];
      else if (FALSE_WORDS.has(v)) correct = ['false'];
      else { fail('"correct" must be true or false'); continue; }
    } else {
      correct = correctRaw.split('|').map((s) => s.trim()).filter(Boolean);
      if (!correct.length) { fail('"correct" is empty (give the accepted answer; separate several with |)'); continue; }
    }

    let points = 1;
    const p = at(cPoints);
    if (p) {
      points = Number(p);
      if (!Number.isInteger(points) || points < 0 || points > 100) { fail('"points" must be a whole number from 0 to 100'); continue; }
    }
    if (text.length > 5000) { fail('the question is longer than 5000 characters'); continue; }
    const explanation = at(cExpl) || undefined;
    questions.push({
      row, type, text,
      options: type === 'MCQ_SINGLE' || type === 'MCQ_MULTI' ? options : [],
      correct, points, explanation: explanation?.slice(0, 5000),
    });
  }
  if (!questions.length && !errors.length) errors.push('No questions found below the header row.');
  if (questions.length > IMPORT_MAX_ROWS) errors.push(`A file can hold at most ${IMPORT_MAX_ROWS} questions.`);
  return { questions, errors };
}
