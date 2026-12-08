-- 0078_backfill_embodied_category.sql
-- High-precision backfill for embodied (具身智能) category and revert false positives.

BEGIN;

-- 1. Revert articles that do not meet strict physical robotics/embodied criteria
UPDATE publications
SET category = CASE 
  WHEN tags[1] = 'AI趣闻' THEN 'ai-fun'
  WHEN tags[1] = '产品更新' THEN 'ai-products'
  WHEN tags[1] = '大佬观点' THEN 'opinion'
  WHEN tags[1] IN ('安全/对齐', '政策/监管', '行业动态') THEN 'industry'
  WHEN tags[1] IN ('模型发布', '评测/基准') THEN 'ai-models'
  WHEN tags[1] IN ('开源/仓库', '非AI/通用工具') THEN 'ai-products'
  WHEN tags[1] = '教程/实践' THEN 'tip'
  WHEN tags[1] = '论文/研究' THEN 'paper'
  WHEN tags[1] = '现象/趋势' THEN 'opinion'
  ELSE 'ai-products'
END
WHERE category = 'embodied'
  AND NOT (
    source_id IN (
      'web-unitree-robotics', 
      'web-agibot-products', 
      'web-robbyant-limx', 
      'reddit-humanoids', 
      'reddit-robotics', 
      'reddit-ros', 
      'yt-ilialarchenko', 
      'yt-hiwonder'
    )
    OR title ~* '人形机器人|双足机器人|四足机器人|轮足机器人|机械臂|灵巧手|具身智能|具身大模型|空间智能|Sim-to-Real|仿生机器人|软体机器人|微型机器人|手术机器人|外骨骼|波士顿动力|Boston Dynamics|Figure AI|Figure 01|Figure 02|宇树|Unitree|智元|AgiBot|逐际动力|LimX|Optimus|1X Tech'
    OR (title ~* '机器人' AND title !~* '聊天机器人|客服机器人|写作机器人|翻译机器人|对话机器人|电销机器人|虚拟机器人|宇宙机器人|游戏|Astro Bot')
  );

-- 2. Ensure genuine physical robotics/embodied articles are categorized as embodied
UPDATE publications
SET 
  category = 'embodied',
  tags = CASE 
    WHEN '具身智能' = ANY(tags) THEN tags 
    ELSE array_append(tags, '具身智能') 
  END
WHERE 
  (category IS NULL OR category != 'embodied')
  AND (
    source_id IN (
      'web-unitree-robotics', 
      'web-agibot-products', 
      'web-robbyant-limx', 
      'reddit-humanoids', 
      'reddit-robotics', 
      'reddit-ros', 
      'yt-ilialarchenko', 
      'yt-hiwonder'
    )
    OR title ~* '人形机器人|双足机器人|四足机器人|轮足机器人|机械臂|灵巧手|具身智能|具身大模型|空间智能|Sim-to-Real|仿生机器人|软体机器人|微型机器人|手术机器人|外骨骼|波士顿动力|Boston Dynamics|Figure AI|Figure 01|Figure 02|宇树|Unitree|智元|AgiBot|逐际动力|LimX|Optimus|1X Tech'
    OR (title ~* '机器人' AND title !~* '聊天机器人|客服机器人|写作机器人|翻译机器人|对话机器人|电销机器人|虚拟机器人|宇宙机器人|游戏|Astro Bot')
  );

-- 3. Synchronize analyses table category with publications
UPDATE analyses
SET category = p.category
FROM publications p
WHERE analyses.article_id = p.article_id
  AND (analyses.category IS DISTINCT FROM p.category);

COMMIT;
