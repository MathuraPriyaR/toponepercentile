-- Quality gates for online tests: release checklist, answer-key corrections with re-marking,
-- and students reporting a problem with a question.

-- Release checklist, filled on the Staff panel before a test can be made visible.
-- JSON {key, blind, novelty, dryrun, target, graded, by, at, byUser}
ALTER TABLE tests ADD COLUMN checklist TEXT NOT NULL DEFAULT '{}';
-- Goes up by one with every answer-key correction; an attempt scored against an older key is re-marked.
ALTER TABLE tests ADD COLUMN key_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE attempts ADD COLUMN key_version INTEGER NOT NULL DEFAULT 0;
-- 1 = question dropped: everyone gets full marks for it.
ALTER TABLE questions ADD COLUMN bonus INTEGER NOT NULL DEFAULT 0;

-- Every answer-key correction, shown to students on their result page.
CREATE TABLE key_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  before TEXT NOT NULL,               -- JSON {answer, marks_correct, marks_wrong, bonus}
  after TEXT NOT NULL,
  reason TEXT NOT NULL,
  bank_updated INTEGER NOT NULL DEFAULT 0,
  changed_by INTEGER,
  changed_at INTEGER NOT NULL
);
CREATE INDEX key_changes_test ON key_changes(test_id, changed_at);

-- "Report a problem" with a question, from the exam or the result page. One report per student per question.
CREATE TABLE question_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('key','question','options','image','other')),
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','fixed','no_change')),
  reply TEXT NOT NULL DEFAULT '',
  resolved_by INTEGER,
  resolved_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, question_id)
);
CREATE INDEX question_reports_status ON question_reports(status, created_at);
CREATE INDEX question_reports_test ON question_reports(test_id);
