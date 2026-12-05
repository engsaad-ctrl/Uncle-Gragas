CREATE TABLE IF NOT EXISTS games (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id INTEGER NOT NULL UNIQUE,
  body TEXT NOT NULL
);

-- Error reports (owner 2026-12-05): what the apps with sharing on send from their error log. No address is kept; kept 30 days.
-- id: the report's own id (a resent report is kept once); install: a random id made once per install, to count machines.
CREATE TABLE IF NOT EXISTS reports (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  at TEXT NOT NULL,
  install TEXT NOT NULL,
  body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_at ON reports (at);
CREATE INDEX IF NOT EXISTS reports_install_at ON reports (install, at);
