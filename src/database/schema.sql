-- Kairos AI Database Schema v1.0
-- SQLite3 schema for production data persistence

-- ═══════════════════════════════════════════════════════════════
-- USERS & AUTHENTICATION
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT, -- Optional: display name for the profile
  email TEXT, -- Optional: contact email for the profile
  password_hash TEXT, -- Optional: bcrypt hash for local auth
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  last_login INTEGER,
  is_active INTEGER DEFAULT 1,
  deleted_at INTEGER DEFAULT NULL -- Soft delete support
);

-- Default user for migration
INSERT OR IGNORE INTO users (id, username) VALUES (1, 'default');

CREATE TABLE IF NOT EXISTS user_settings (
  user_id INTEGER PRIMARY KEY,
  api_key_encrypted TEXT,
  model TEXT DEFAULT 'meta/llama-3.1-70b-instruct',
  template TEXT DEFAULT 'moderncv-banking',
  language TEXT DEFAULT 'en',
  temperature REAL DEFAULT 0.3,
  theme TEXT DEFAULT 'kairos-dark',
  accent_color TEXT DEFAULT 'violet',
  auto_save INTEGER DEFAULT 1,
  ollama_host TEXT DEFAULT 'http://localhost:11434',
  animations_enabled INTEGER DEFAULT 1,
  notifications_enabled INTEGER DEFAULT 1,
  settings_json TEXT, -- Additional settings as JSON
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ═══════════════════════════════════════════════════════════════
-- JOB APPLICATIONS & CAREER TRACKING
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS job_applications (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  company TEXT NOT NULL,
  stage TEXT NOT NULL CHECK(stage IN ('wishlist', 'applied', 'interviewing', 'offer', 'rejected')),
  salary TEXT,
  location TEXT,
  job_title TEXT,
  job_description TEXT,
  match_score INTEGER CHECK(match_score BETWEEN 0 AND 100),
  tags TEXT, -- JSON array of strings
  interview_date TEXT,
  notes TEXT,
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  updated_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_job_user_stage ON job_applications(user_id, stage);
CREATE INDEX IF NOT EXISTS idx_job_created ON job_applications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_deleted ON job_applications(deleted_at);


-- ═══════════════════════════════════════════════════════════════
-- CHAT & CONVERSATIONS
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS chat_conversations (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  pinned INTEGER DEFAULT 0,
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  updated_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chat_user_updated ON chat_conversations(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_deleted ON chat_conversations(deleted_at);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  tokens INTEGER,
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_msg_conversation ON chat_messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_msg_deleted ON chat_messages(deleted_at);

-- ═══════════════════════════════════════════════════════════════
-- DOCUMENTS & KNOWLEDGE BASE
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  file_path TEXT,
  content TEXT,
  tags TEXT, -- JSON array
  size INTEGER,
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  updated_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_doc_user_type ON documents(user_id, type);
CREATE INDEX IF NOT EXISTS idx_doc_deleted ON documents(deleted_at);

CREATE TABLE IF NOT EXISTS knowledge_base (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  document_id TEXT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  chunks TEXT, -- JSON array of chunk objects
  indexed_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_knowledge_deleted ON knowledge_base(deleted_at);
CREATE INDEX IF NOT EXISTS idx_knowledge_user_doc ON knowledge_base(user_id, document_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_indexed ON knowledge_base(indexed_at DESC);


-- ═══════════════════════════════════════════════════════════════
-- PROMPTS & AGENTS
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  template TEXT NOT NULL,
  description TEXT,
  tags TEXT, -- JSON array
  uses INTEGER DEFAULT 0,
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_prompts_deleted ON prompts(deleted_at);
CREATE INDEX IF NOT EXISTS idx_prompts_user_category ON prompts(user_id, category);
CREATE INDEX IF NOT EXISTS idx_prompts_uses ON prompts(uses DESC);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  avatar TEXT,
  description TEXT,
  system_prompt TEXT,
  pinned INTEGER DEFAULT 0,
  uses INTEGER DEFAULT 0,
  history TEXT, -- JSON array of messages
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_agents_deleted ON agents(deleted_at);
CREATE INDEX IF NOT EXISTS idx_agents_user_category ON agents(user_id, category);
CREATE INDEX IF NOT EXISTS idx_agents_pinned ON agents(user_id, pinned DESC, uses DESC);

-- ═══════════════════════════════════════════════════════════════
-- CAREER HUB DATA
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS career_contacts (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  title TEXT,
  company TEXT,
  email TEXT,
  phone TEXT,
  linkedin TEXT,
  notes TEXT,
  tags TEXT, -- JSON array
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_contacts_deleted ON career_contacts(deleted_at);
CREATE INDEX IF NOT EXISTS idx_contacts_user_company ON career_contacts(user_id, company);
CREATE INDEX IF NOT EXISTS idx_contacts_name ON career_contacts(user_id, name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS career_interviews (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  job_application_id TEXT,
  type TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT,
  interviewer TEXT,
  notes TEXT,
  status TEXT DEFAULT 'Upcoming',
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (job_application_id) REFERENCES job_applications(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_interviews_deleted ON career_interviews(deleted_at);
CREATE INDEX IF NOT EXISTS idx_interviews_user_date ON career_interviews(user_id, date, time);
CREATE INDEX IF NOT EXISTS idx_interviews_job ON career_interviews(job_application_id);
CREATE INDEX IF NOT EXISTS idx_interviews_status ON career_interviews(user_id, status);


-- ═══════════════════════════════════════════════════════════════
-- USAGE TRACKING & ANALYTICS
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS api_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  provider TEXT NOT NULL, -- 'nvidia', 'ollama', etc.
  model TEXT NOT NULL,
  operation TEXT NOT NULL, -- 'generate', 'chat', etc.
  tokens_input INTEGER,
  tokens_output INTEGER,
  tokens_total INTEGER,
  cost REAL,
  timestamp INTEGER DEFAULT (strftime('%s', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_usage_user_date ON api_usage(user_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT DEFAULT 'Medium',
  due_date TEXT,
  done INTEGER DEFAULT 0,
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tasks_deleted ON tasks(deleted_at);
CREATE INDEX IF NOT EXISTS idx_tasks_user_done ON tasks(user_id, done);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(user_id, priority, due_date);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  message TEXT,
  type TEXT DEFAULT 'info',
  unread INTEGER DEFAULT 1,
  timestamp INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notifications_deleted ON notifications(deleted_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, unread, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(user_id, type, timestamp DESC);

-- ═══════════════════════════════════════════════════════════════
-- PROJECTS & FILES
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'Active',
  tags TEXT, -- JSON array
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  updated_at INTEGER DEFAULT (strftime('%s', 'now')),
  deleted_at INTEGER DEFAULT NULL, -- Soft delete support
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_projects_deleted ON projects(deleted_at);
CREATE INDEX IF NOT EXISTS idx_projects_user_status ON projects(user_id, status);
CREATE INDEX IF NOT EXISTS idx_projects_updated ON projects(user_id, updated_at DESC);

-- ═══════════════════════════════════════════════════════════════
-- SCHEMA VERSIONING
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER PRIMARY KEY,
  applied_at INTEGER DEFAULT (strftime('%s', 'now')),
  description TEXT
);

INSERT OR IGNORE INTO schema_version (version, description) 
VALUES (1, 'Initial schema with users, jobs, chat, documents, prompts, agents');

-- ═══════════════════════════════════════════════════════════════
-- ERROR HANDLING & CRASH RECOVERY
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS crash_recovery (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  recovery_data TEXT NOT NULL,  -- JSON serialized application state
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  recovered INTEGER DEFAULT 0,
  recovered_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_recovery_user_created ON crash_recovery(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS error_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  error_type TEXT NOT NULL,          -- 'uncaughtException', 'unhandledRejection', etc.
  error_category TEXT NOT NULL,      -- 'database', 'network', 'file_system', etc.
  error_message TEXT NOT NULL,
  error_stack TEXT,
  error_code TEXT,
  context TEXT,                      -- JSON: url, operation, user actions, etc.
  process_type TEXT NOT NULL,        -- 'main' or 'renderer'
  app_version TEXT,
  platform TEXT,
  node_version TEXT,
  timestamp INTEGER DEFAULT (strftime('%s', 'now')),
  user_id INTEGER,
  resolved INTEGER DEFAULT 0,
  resolved_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_error_timestamp ON error_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_error_resolved ON error_logs(resolved, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_error_category ON error_logs(error_category, timestamp DESC);

-- Update schema version
INSERT OR IGNORE INTO schema_version (version, description) 
VALUES (2, 'Added crash recovery and error logging tables');

-- ═══════════════════════════════════════════════════════════════
-- RATE LIMITING & COST CONTROL
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS rate_limit_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  operation TEXT NOT NULL,          -- 'chat', 'cvGeneration', 'coverLetter', etc.
  timestamp INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_user_time ON rate_limit_usage(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limit_operation ON rate_limit_usage(operation, timestamp DESC);

CREATE TABLE IF NOT EXISTS cost_tracking (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  operation TEXT NOT NULL,
  estimated_cost REAL,               -- Cost estimate before call
  actual_cost REAL,                  -- Actual cost after call
  input_tokens INTEGER,
  output_tokens INTEGER,
  total_tokens INTEGER,
  provider TEXT DEFAULT 'nvidia-nim', -- 'nvidia-nim', 'ollama', etc.
  model TEXT,
  timestamp INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cost_tracking_user_time ON cost_tracking(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_cost_tracking_operation ON cost_tracking(operation);

CREATE TABLE IF NOT EXISTS budget_limits (
  user_id INTEGER PRIMARY KEY,
  daily_limit REAL NOT NULL DEFAULT 5.0,
  monthly_limit REAL NOT NULL DEFAULT 100.0,
  alert_threshold REAL NOT NULL DEFAULT 0.8,
  confirmation_threshold REAL NOT NULL DEFAULT 0.10,
  enabled INTEGER DEFAULT 1,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Default budget limits for default user
INSERT OR IGNORE INTO budget_limits (user_id, updated_at) 
VALUES (1, strftime('%s', 'now'));

CREATE TABLE IF NOT EXISTS budget_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  alert_type TEXT NOT NULL,          -- '50_percent', '80_percent', '100_percent', 'daily_exceeded', 'monthly_exceeded'
  period TEXT NOT NULL,              -- 'daily', 'monthly'
  current_spending REAL NOT NULL,
  limit_value REAL NOT NULL,
  timestamp INTEGER NOT NULL,
  acknowledged INTEGER DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_budget_alerts_user_time ON budget_alerts(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_budget_alerts_unack ON budget_alerts(user_id, acknowledged);

-- Update schema version
INSERT OR IGNORE INTO schema_version (version, description) 
VALUES (3, 'Added rate limiting and cost control tables');
