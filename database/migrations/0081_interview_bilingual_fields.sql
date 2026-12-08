-- Migration 0081: Bilingual fields for interviews
-- Adds title_zh, interviewee_title_zh, topic_zh, topic_en, description_zh, description_en
-- Fixes HTML entity escaping in channel_name

ALTER TABLE interviews ADD COLUMN IF NOT EXISTS title_zh text;
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS interviewee_title_zh text;
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS topic_zh text;
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS topic_en text;
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS description_zh text;
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS description_en text;

-- Clean existing escaped HTML entities
UPDATE sources SET name = 'Lenny''s Podcast' WHERE name = 'Lenny&#39;s Podcast';
UPDATE interviews SET channel_name = 'Lenny''s Podcast' WHERE channel_name = 'Lenny&#39;s Podcast';
