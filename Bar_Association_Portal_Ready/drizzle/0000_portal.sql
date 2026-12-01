CREATE TABLE users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, phone TEXT NOT NULL DEFAULT '',
  password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'advocate' CHECK (role IN ('advocate','staff','secretary','president','superadmin')),
  otp TEXT, last_otp INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  email_verified INTEGER NOT NULL DEFAULT 0, phone_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE role_permissions (role TEXT NOT NULL, permission TEXT NOT NULL, PRIMARY KEY (role,permission));
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_by_user ON sessions(user_id);
--> statement-breakpoint
CREATE TABLE challenges (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, expires_at TEXT NOT NULL, UNIQUE(user_id,kind));
--> statement-breakpoint
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, attempts INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE advocates (
  user_id TEXT PRIMARY KEY REFERENCES users(id), enrollment TEXT COLLATE NOCASE UNIQUE, state_bar TEXT, court TEXT,
  category TEXT NOT NULL DEFAULT 'General', is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0,1)), updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE memberships (
  user_id TEXT PRIMARY KEY REFERENCES advocates(user_id), number TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN('active','inactive','suspended')),
  expiry TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE applications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), reference TEXT NOT NULL UNIQUE COLLATE NOCASE, kind TEXT NOT NULL,
  status TEXT NOT NULL, data TEXT NOT NULL, assignee TEXT REFERENCES users(id), verification TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX application_user ON applications(user_id,updated_at);
--> statement-breakpoint
CREATE INDEX application_status ON applications(status,kind,updated_at);
--> statement-breakpoint
CREATE TABLE application_updates (
  id TEXT PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id), actor_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX application_update_history ON application_updates(application_id,created_at);
--> statement-breakpoint
CREATE TABLE grievances (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), reference TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL, assignee TEXT REFERENCES users(id),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX grievance_owner ON grievances(user_id,updated_at);
--> statement-breakpoint
CREATE TABLE grievance_updates (
  id TEXT PRIMARY KEY, grievance_id TEXT NOT NULL REFERENCES grievances(id), actor_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL, message TEXT NOT NULL, internal INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX grievance_update_history ON grievance_updates(grievance_id,created_at);
--> statement-breakpoint
CREATE TABLE appointments (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), reference TEXT NOT NULL UNIQUE, purpose TEXT NOT NULL,
  requested_date TEXT NOT NULL, status TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX appointment_owner ON appointments(user_id,updated_at);
--> statement-breakpoint
CREATE TABLE enquiries (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE files (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), parent_type TEXT NOT NULL, parent_id TEXT NOT NULL,
  name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX files_by_record ON files(parent_type,parent_id);
--> statement-breakpoint
CREATE TABLE content (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL, category TEXT, subtitle TEXT, body TEXT, event_date TEXT,
  published_at TEXT, status TEXT NOT NULL, url TEXT, file_id TEXT REFERENCES files(id), attendance TEXT,
  version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX content_by_type ON content(type,status,published_at);
--> statement-breakpoint
CREATE TABLE content_history (
  content_id TEXT NOT NULL REFERENCES content(id), version INTEGER NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL,
  snapshot TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(content_id,version)
);
--> statement-breakpoint
CREATE TABLE documents (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), source_id TEXT, number TEXT NOT NULL UNIQUE COLLATE NOCASE,
  token TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN('valid','revoked')), note TEXT NOT NULL,
  holder TEXT NOT NULL, issuer TEXT NOT NULL, signatory TEXT, footer TEXT, revoked_reason TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX documents_owner ON documents(user_id,created_at);
--> statement-breakpoint
CREATE TABLE payments (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), reference TEXT NOT NULL UNIQUE, kind TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount > 0), status TEXT NOT NULL, gateway_link TEXT UNIQUE, gateway_payment TEXT UNIQUE,
  receipt_id TEXT REFERENCES documents(id), checkout_url TEXT, refund_id TEXT UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX payments_owner ON payments(user_id,created_at);
--> statement-breakpoint
CREATE UNIQUE INDEX one_open_fee ON payments(user_id,kind) WHERE status IN ('creating','pending');
--> statement-breakpoint
CREATE TABLE payment_events (event_key TEXT PRIMARY KEY, payment_id TEXT REFERENCES payments(id), event_type TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, body TEXT NOT NULL,
  created_at TEXT NOT NULL, read_at TEXT
);
--> statement-breakpoint
CREATE INDEX notification_inbox ON notifications(user_id,created_at);
--> statement-breakpoint
CREATE TABLE audit (
  id TEXT PRIMARY KEY, actor_id TEXT REFERENCES users(id), action TEXT NOT NULL, target TEXT, created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX audit_time ON audit(created_at);
