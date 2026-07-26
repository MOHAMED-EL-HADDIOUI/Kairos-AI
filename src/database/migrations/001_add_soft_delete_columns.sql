-- Migration: Add deleted_at columns for soft delete support
-- Version: 001
-- Date: 2026-07-26
-- Description: Adds deleted_at TIMESTAMP columns to all user-facing tables to support the soft delete pattern used by repositories

-- ═══════════════════════════════════════════════════════════════
-- ADD deleted_at COLUMNS
-- ═══════════════════════════════════════════════════════════════

-- Users & Authentication
ALTER TABLE users ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;
ALTER TABLE user_settings ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;

-- Job Applications & Career
ALTER TABLE job_applications ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;
ALTER TABLE career_contacts ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;
ALTER TABLE career_interviews ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;

-- Chat & Conversations
ALTER TABLE chat_conversations ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;
ALTER TABLE chat_messages ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;

-- Documents & Knowledge Base
ALTER TABLE documents ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;
ALTER TABLE knowledge_base ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;

-- Prompts & Agents
ALTER TABLE prompts ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;
ALTER TABLE agents ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;

-- Tasks & Projects
ALTER TABLE tasks ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;
ALTER TABLE projects ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;
ALTER TABLE notifications ADD COLUMN deleted_at TIMESTAMP DEFAULT NULL;

-- ═══════════════════════════════════════════════════════════════
-- CREATE INDEXES FOR PERFORMANCE
-- ═══════════════════════════════════════════════════════════════

-- Index on deleted_at for fast filtering in WHERE deleted_at IS NULL queries
CREATE INDEX IF NOT EXISTS idx_users_deleted ON users(deleted_at);
CREATE INDEX IF NOT EXISTS idx_job_applications_deleted ON job_applications(deleted_at);
CREATE INDEX IF NOT EXISTS idx_chat_conversations_deleted ON chat_conversations(deleted_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_deleted ON chat_messages(deleted_at);
CREATE INDEX IF NOT EXISTS idx_documents_deleted ON documents(deleted_at);
CREATE INDEX IF NOT EXISTS idx_knowledge_base_deleted ON knowledge_base(deleted_at);
CREATE INDEX IF NOT EXISTS idx_prompts_deleted ON prompts(deleted_at);
CREATE INDEX IF NOT EXISTS idx_agents_deleted ON agents(deleted_at);
CREATE INDEX IF NOT EXISTS idx_career_contacts_deleted ON career_contacts(deleted_at);
CREATE INDEX IF NOT EXISTS idx_career_interviews_deleted ON career_interviews(deleted_at);
CREATE INDEX IF NOT EXISTS idx_tasks_deleted ON tasks(deleted_at);
CREATE INDEX IF NOT EXISTS idx_projects_deleted ON projects(deleted_at);
CREATE INDEX IF NOT EXISTS idx_notifications_deleted ON notifications(deleted_at);

-- ═══════════════════════════════════════════════════════════════
-- UPDATE SCHEMA VERSION
-- ═══════════════════════════════════════════════════════════════

INSERT OR IGNORE INTO schema_version (version, description)
VALUES (3, 'Added deleted_at columns and indexes for soft delete pattern');

-- ═══════════════════════════════════════════════════════════════
-- NOTES
-- ═══════════════════════════════════════════════════════════════

-- Tables intentionally WITHOUT deleted_at (audit/log tables):
-- - api_usage (usage tracking - never delete)
-- - error_logs (error tracking - never delete)
-- - rate_limit_usage (rate limiting - auto-cleanup by timestamp)
-- - cost_tracking (cost tracking - never delete)
-- - crash_recovery (recovery data - auto-cleanup)
-- - schema_version (system table)
-- - budget_limits (settings table - update in place)
