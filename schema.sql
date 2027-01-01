CREATE TABLE IF NOT EXISTS progress (
  skill_id TEXT NOT NULL,
  date TEXT NOT NULL,
  value INTEGER NOT NULL,
  PRIMARY KEY (skill_id, date)
);
