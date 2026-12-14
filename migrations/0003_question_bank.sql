-- Question bank: every question uploaded from a TOP question sheet, tagged so tests can be built from it.
CREATE TABLE bank_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ext_id TEXT UNIQUE,                 -- "Q ID" from the sheet (TOP question bank id); NULL if not given
  exam TEXT NOT NULL,                 -- JEE_MAIN | JEE_ADV | NEET | CBSE | ISC | ICSE
  class TEXT NOT NULL,                -- 9 | 10 | 11 | 12 | Repeater
  subject TEXT NOT NULL,
  chapter TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  difficulty INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
  type TEXT NOT NULL CHECK (type IN ('single','multi','numerical')),
  body TEXT NOT NULL,
  body_key TEXT NOT NULL,             -- exam + normalised text, to spot the same question uploaded twice without a Q ID
  options TEXT,                       -- JSON ["..",".."]
  answer TEXT NOT NULL,               -- JSON [index...] or {"value":x,"tol":y}
  marks_correct REAL NOT NULL,
  marks_wrong REAL NOT NULL,
  partial TEXT,
  solution TEXT NOT NULL DEFAULT '',
  image TEXT,                         -- file name; stored in R2 at bank/<id>/<image>
  source TEXT NOT NULL DEFAULT '',    -- staff only
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX bank_filter ON bank_questions(exam, class, subject, chapter, difficulty);
CREATE INDEX bank_body ON bank_questions(body_key);

-- Questions in a test remember where they came from, so reports can use chapter and difficulty.
ALTER TABLE questions ADD COLUMN bank_id INTEGER;
ALTER TABLE questions ADD COLUMN chapter TEXT NOT NULL DEFAULT '';
ALTER TABLE questions ADD COLUMN difficulty INTEGER;
ALTER TABLE questions ADD COLUMN class TEXT;
CREATE INDEX questions_bank ON questions(bank_id);
