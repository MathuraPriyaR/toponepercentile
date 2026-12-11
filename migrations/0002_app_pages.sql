-- Student app pages: one-time welcome, chapter-wise tests (off until used), time spent per question.
ALTER TABLE users ADD COLUMN welcomed_at INTEGER;
ALTER TABLE tests ADD COLUMN kind TEXT NOT NULL DEFAULT 'full';  -- 'full' | 'chapter'
ALTER TABLE attempts ADD COLUMN times TEXT NOT NULL DEFAULT '{}'; -- JSON {questionId: seconds spent}
