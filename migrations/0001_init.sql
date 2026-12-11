-- Students, sessions, test series, tests, questions, attempts.
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  class TEXT,
  phone TEXT,
  password_hash TEXT,                 -- "pbkdf2$<iterations>$<salt>$<hash>"; NULL for Google-only accounts
  google_sub TEXT UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','blocked')),
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','admin')),
  parent_email TEXT,
  parent_consent_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE email_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify','reset')),
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

CREATE TABLE series (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  exam TEXT NOT NULL CHECK (exam IN ('JEE_MAIN','JEE_ADV','NEET','BOARDS','OLYMPIAD','OTHER')),
  description TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  series_id INTEGER NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  duration_min INTEGER NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  sections TEXT NOT NULL,             -- JSON [{name, subject}]
  opens_at INTEGER,
  closes_at INTEGER,
  published INTEGER NOT NULL DEFAULT 0,
  answers_released INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  UNIQUE (series_id, slug)
);

CREATE TABLE questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  section INTEGER NOT NULL,
  number INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('single','multi','numerical')),
  body TEXT NOT NULL,
  options TEXT,                       -- JSON ["..",".."] for single/multi
  answer TEXT NOT NULL,               -- JSON: [index] / [indexes] / {"value":x,"tol":y}
  marks_correct REAL NOT NULL,
  marks_wrong REAL NOT NULL,
  partial TEXT,                       -- NULL or 'jee_adv'
  subject TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  solution TEXT NOT NULL DEFAULT '',
  image TEXT                          -- R2 key under tests/<test_id>/
);
CREATE INDEX questions_test ON questions(test_id, number);

CREATE TABLE grants (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_id INTEGER NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  granted_by INTEGER,
  granted_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, series_id)
);

CREATE TABLE attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  deadline INTEGER NOT NULL,
  submitted_at INTEGER,
  answers TEXT NOT NULL DEFAULT '{}', -- JSON {questionId: {"v": value, "r": markedForReview}}
  score REAL,
  max_score REAL,
  breakdown TEXT,                     -- JSON from lib/scoring.js
  UNIQUE (user_id, test_id)
);

-- Local development only: emails are written here instead of being sent.
CREATE TABLE dev_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
