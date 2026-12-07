CREATE TABLE IF NOT EXISTS muse_consultations (
  id            TEXT PRIMARY KEY,
  task_id       TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  question      TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'answered')),
  answer        TEXT,
  actions_taken TEXT,
  created_time  TEXT NOT NULL,
  answered_time TEXT
);

CREATE INDEX IF NOT EXISTS idx_muse_consultations_status ON muse_consultations (status, created_time);
CREATE INDEX IF NOT EXISTS idx_muse_consultations_task ON muse_consultations (task_id, created_time);
