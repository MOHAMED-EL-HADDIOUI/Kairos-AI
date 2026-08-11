-- Migration: Add profile columns to users table
-- Version: 002
-- Date: 2026-08-11
-- Description: Adds full_name and email columns to support editable user profiles

-- ═══════════════════════════════════════════════════════════════
-- ADD PROFILE COLUMNS
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE users ADD COLUMN full_name TEXT;
ALTER TABLE users ADD COLUMN email TEXT;

-- ═══════════════════════════════════════════════════════════════
-- UPDATE SCHEMA VERSION
-- ═══════════════════════════════════════════════════════════════

INSERT OR IGNORE INTO schema_version (version, description)
VALUES (4, 'Added full_name and email columns to users table for profile editing');
