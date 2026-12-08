-- 0070_bilingual_content_support.sql
-- Adds bilingual (English & Chinese) content fields across articles, analyses, publications, interviews, and digital_products.

-- 1. Raw Articles table
ALTER TABLE articles ADD COLUMN IF NOT EXISTS title_en text;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS summary_en text;

-- 2. Editorial Analyses table
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS title_en text;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS summary_en text;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS reason_en text;

-- 3. Public Publications table
ALTER TABLE publications ADD COLUMN IF NOT EXISTS title_en text;
ALTER TABLE publications ADD COLUMN IF NOT EXISTS summary_en text;
ALTER TABLE publications ADD COLUMN IF NOT EXISTS reason_en text;

-- 4. Interviews table
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS title_en text;
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS interviewee_title_en text;

-- 5. Digital Products (Reports / Deep-Dives) table
ALTER TABLE digital_products ADD COLUMN IF NOT EXISTS title_en text;
ALTER TABLE digital_products ADD COLUMN IF NOT EXISTS abstract_en text;
