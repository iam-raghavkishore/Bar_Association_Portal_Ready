ALTER TABLE users ADD COLUMN member_updated_at TEXT;
UPDATE users SET member_updated_at=MAX(created_at,COALESCE((
  SELECT MAX(created_at) FROM files WHERE parent_type='advocate_submission' AND parent_id=users.id
),created_at)) WHERE role='advocate';
CREATE INDEX member_account_activity ON users(member_updated_at DESC,id DESC)
  WHERE role='advocate' AND id NOT LIKE 'preview-%';
CREATE INDEX sessions_by_expiry ON sessions(expires_at);
CREATE TABLE member_threads (
  member_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_message_at TEXT NOT NULL
);
CREATE INDEX member_threads_activity ON member_threads(last_message_at DESC,member_id DESC);
CREATE TABLE member_messages (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL REFERENCES member_threads(member_id) ON DELETE CASCADE,
  from_admin INTEGER NOT NULL CHECK (from_admin IN (0,1)),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX member_messages_by_thread ON member_messages(member_id,sequence DESC);
