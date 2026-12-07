import { describe, it, expect } from '@jest/globals';
import * as XLSX from 'xlsx';
import { parseQuestionRows, parseQuestionSheet } from './question-import';

const H = ['Type', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct', 'Points', 'Explanation'];

describe('question import', () => {
  it('reads every type, guesses a blank type and maps letters to option ids', () => {
    const { questions, errors } = parseQuestionRows([
      H,
      ['single', 'Fire exit colour?', 'Red', 'Green', '', '', 'B', '2', 'Green means go'],
      ['MCQ_MULTI', 'Pick the extinguishers', 'Water', 'CO2', 'Foam', 'Sand', 'b; c', '', ''],
      ['true/false', 'Lifts are safe in a fire', '', '', '', '', 'False', '', ''],
      ['short', 'Emergency number?', '', '', '', '', '112 | 911', '', ''],
      ['', 'Guessed single', 'x', 'y', '', '', '1', '', ''],
      ['', 'Guessed true/false', '', '', '', '', 'TRUE', '', ''],
      ['', 'Yes is a short answer', '', '', '', '', 'yes', '', ''],
      ['', '', '', '', '', '', '', '', ''],
    ]);
    expect(errors).toEqual([]);
    expect(questions.map((q) => [q.row, q.type, q.correct])).toEqual([
      [2, 'MCQ_SINGLE', ['b']],
      [3, 'MCQ_MULTI', ['b', 'c']],
      [4, 'TRUE_FALSE', ['false']],
      [5, 'SHORT', ['112', '911']],
      [6, 'MCQ_SINGLE', ['a']],
      [7, 'TRUE_FALSE', ['true']],
      [8, 'SHORT', ['yes']],
    ]);
    expect(questions[0]).toMatchObject({ points: 2, explanation: 'Green means go', options: [{ id: 'a', text: 'Red' }, { id: 'b', text: 'Green' }] });
    expect(questions[3].options).toEqual([]);
  });

  it('reports bad rows by spreadsheet row number', () => {
    const { questions, errors } = parseQuestionRows([
      H,
      ['single', 'Answer not an option', 'a', 'b', '', '', 'D', '', ''],
      ['weird', 'Unknown type', '', '', '', '', 'x', '', ''],
      ['true/false', 'Bad tf', '', '', '', '', 'maybe', '', ''],
      ['single', '', 'a', 'b', '', '', 'A', '', ''],
      ['short', 'Bad points', '', '', '', '', 'ok', '1.5', ''],
    ]);
    expect(questions).toEqual([]);
    expect(errors).toEqual([
      expect.stringMatching(/^Row 2: .*got D/),
      expect.stringMatching(/^Row 3: unknown type "weird"/),
      expect.stringMatching(/^Row 4: .*true or false/),
      expect.stringMatching(/^Row 5: the question is empty/),
      expect.stringMatching(/^Row 6: "points"/),
    ]);
  });

  it('needs question and correct headers', () => {
    expect(parseQuestionRows([['foo', 'bar'], ['1', '2']]).errors[0]).toMatch(/headers/);
  });

  it('reads CSV with quoted commas and Excel files', () => {
    const csv = 'question,option a,option b,correct\n"Which, exactly?","Yes, this","No",A\n';
    const a = parseQuestionSheet(Buffer.from(csv));
    expect(a.errors).toEqual([]);
    expect(a.questions[0]).toMatchObject({ text: 'Which, exactly?', type: 'MCQ_SINGLE', options: [{ id: 'a', text: 'Yes, this' }, { id: 'b', text: 'No' }] });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Question', 'Correct'], ['Capital of India?', 'New Delhi']]), 'Q');
    const b = parseQuestionSheet(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
    expect(b.questions[0]).toMatchObject({ type: 'SHORT', correct: ['New Delhi'] });
  });
});
