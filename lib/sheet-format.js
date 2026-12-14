// The TOP question sheet: one definition of every column, used by the template generator
// (scripts/make-template.mjs), the checker (lib/bank-import.js) and the Staff panel preview.

export const EXAMS = { "JEE Main": "JEE_MAIN", "JEE Advanced": "JEE_ADV", NEET: "NEET", CBSE: "CBSE", ISC: "ISC", ICSE: "ICSE" };
export const EXAM_NAMES = Object.fromEntries(Object.entries(EXAMS).map(([k, v]) => [v, k]));
export const CLASSES = ["9", "10", "11", "12", "Repeater"];
export const SUBJECTS = ["Physics", "Chemistry", "Mathematics", "Biology", "Botany", "Zoology", "Computer Science"];
export const TYPES = { Single: "single", Multiple: "multi", Numerical: "numerical" };
export const DIFFICULTY = ["1", "2", "3", "4", "5"];
export const OPTION_LETTERS = ["A", "B", "C", "D", "E"];

// key: field name; head: column heading in the sheet; req: must be filled; list: dropdown values.
export const COLUMNS = [
  { key: "qid", head: "Q ID", width: 14, help: "Optional. The question's id in the TOP question bank (e.g. JM-PHY-0412). Re-uploading the same Q ID updates that question instead of adding a copy." },
  { key: "exam", head: "Exam", req: true, width: 13, list: Object.keys(EXAMS), help: "Which exam the question is written for." },
  { key: "class", head: "Class", req: true, width: 9, list: CLASSES, help: "The class whose syllabus the question belongs to. Repeater = full syllabus." },
  { key: "subject", head: "Subject", req: true, width: 13, list: SUBJECTS, help: "Subject. In a test, questions are grouped into sections by subject, in the order they first appear." },
  { key: "chapter", head: "Chapter", req: true, width: 22, help: "NCERT chapter name, e.g. Laws of Motion. Used for chapter tests and chapter-wise reports." },
  { key: "topic", head: "Topic", width: 22, help: "Optional, but recommended: the narrower topic, e.g. Friction. Used for 'Topics to work on'." },
  { key: "difficulty", head: "Difficulty", req: true, width: 10, list: DIFFICULTY, help: "1 (easiest) to 5 (toughest). 1 = one fact or formula, about a minute; 3 = a few steps or two linked ideas; 5 = multi-concept or long working. From a TOP paper's ratings: Easy = 1 (2 if lengthy), Moderate = 3 (4 if lengthy), Hard = 5." },
  { key: "type", head: "Type", req: true, width: 11, list: Object.keys(TYPES), help: "Single = one correct option. Multiple = one or more correct options. Numerical = the student types a number." },
  { key: "question", head: "Question", req: true, width: 60, help: "The question text. Write maths between $ signs, e.g. $v = u + at$ or $\\frac{1}{2}mv^2$; chemistry as $\\ce{H2SO4}$. Leave a blank line for a new paragraph." },
  { key: "A", head: "Option A", width: 22, help: "Options for Single and Multiple questions (at least A and B). Leave empty for Numerical." },
  { key: "B", head: "Option B", width: 22 },
  { key: "C", head: "Option C", width: 22 },
  { key: "D", head: "Option D", width: 22 },
  { key: "E", head: "Option E", width: 16, help: "Only if the question has a fifth option." },
  { key: "answer", head: "Answer", req: true, width: 10, help: "Single: one letter, e.g. C. Multiple: letters separated by commas, e.g. A,C. Numerical: the number, e.g. 2.5." },
  { key: "tolerance", head: "Tolerance", width: 10, help: "Numerical only, optional. An answer within ± this much is accepted, e.g. 0.01." },
  { key: "marks_plus", head: "Marks +", width: 9, help: "Optional. Marks for a correct answer. Empty = the exam's usual marking." },
  { key: "marks_minus", head: "Marks −", width: 9, help: "Optional. Marks taken off for a wrong answer, e.g. -1. Empty = the exam's usual marking." },
  { key: "solution", head: "Solution", width: 50, help: "Optional. Shown to the student after the test (when answers are released)." },
  { key: "image", head: "Image", width: 14, help: "Optional. The picture's file name, e.g. q14.png. Upload the pictures on the Staff panel after importing." },
  { key: "source", head: "Source", width: 20, help: "Optional, for staff only (never shown to students): PYQ 2025 Jan S1, TOP new, FIITJEE AITS 2023 FT-5 Q23, …" },
];

// The optional "Test" sheet: label in column A, value in column B.
export const TEST_FIELDS = [
  { key: "title", head: "Title", req: true, help: "Shown to students, e.g. JEE Main Mock 7." },
  { key: "kind", head: "Test type", list: ["Full length", "Chapter test"], help: "Full length (default) or Chapter test." },
  { key: "duration", head: "Duration (minutes)", req: true, help: "1 to 600." },
  { key: "opens", head: "Opens at", help: "Optional. Date and time students can start, e.g. 2027-01-10 09:00 (India time)." },
  { key: "closes", head: "Closes at", help: "Optional. Date and time the test closes." },
  { key: "instructions", head: "Instructions", help: "Optional. Shown before the test starts." },
];

// Headings are matched loosely: case, spaces and punctuation don't matter ("Option a", "OPTION-A", "Marks -").
export const norm = (s) => String(s ?? "").toLowerCase().replace(/[−–—]/g, "-").replace(/\+/g, "plus").replace(/-/g, "minus").replace(/[^a-z0-9]/g, "");
export const HEAD_KEYS = Object.fromEntries(COLUMNS.map((c) => [norm(c.head), c.key]));
Object.assign(HEAD_KEYS, { qno: null, id: "qid", questionid: "qid", level: "difficulty", answerkey: "answer", correctanswer: "answer", questiontext: "question" });
export const TEST_KEYS = Object.fromEntries(TEST_FIELDS.map((f) => [norm(f.head), f.key]));
Object.assign(TEST_KEYS, { duration: "duration", durationmin: "duration", type: "kind", testtitle: "title" });
