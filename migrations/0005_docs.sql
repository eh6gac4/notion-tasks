-- ドキュメント本文は Markdown で保持する。
CREATE TABLE IF NOT EXISTS docs (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL DEFAULT '',
  body             TEXT NOT NULL DEFAULT '',
  parent_id        TEXT REFERENCES docs (id) ON DELETE SET NULL,
  archived         INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  created_time     TEXT NOT NULL,
  last_edited_time TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_docs_parent_id ON docs (parent_id);

CREATE TABLE IF NOT EXISTS doc_tags (
  doc_id TEXT NOT NULL REFERENCES docs (id) ON DELETE CASCADE,
  tag    TEXT NOT NULL,
  PRIMARY KEY (doc_id, tag)
);

CREATE INDEX IF NOT EXISTS idx_doc_tags_tag ON doc_tags (tag);

CREATE TABLE IF NOT EXISTS doc_tasks (
  doc_id  TEXT NOT NULL REFERENCES docs (id) ON DELETE CASCADE,
  task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  PRIMARY KEY (doc_id, task_id)
);

CREATE INDEX IF NOT EXISTS idx_doc_tasks_task_id ON doc_tasks (task_id);
