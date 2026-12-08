-- Migration 0049: Private Council & Executive Advisory Architecture

-- 1. 理事席位与高管档案表 (Council Members)
CREATE TABLE IF NOT EXISTS council_members (
  id                        text PRIMARY KEY,                   -- ccl_xxx
  member_id                 text UNIQUE REFERENCES members(id) ON DELETE CASCADE,
  seat_tier                 text NOT NULL DEFAULT 'fellow'      -- 'fellow' | 'corporate' | 'advisory_partner'
                            CHECK (seat_tier IN ('fellow', 'corporate', 'advisory_partner')),
  company_name              text NOT NULL,                      -- 所属企业/机构
  title                     text NOT NULL,                      -- 职务头衔 (如 CTO, 联合创始人, VP)
  industry_domain           text,                               -- 专注赛道 (如 大模型Infra, 具身智能)
  contact_wechat            text,                               -- 微信联系方式
  contact_phone             text,                               -- 直拨电话
  assistant_email           text,                               -- 助理/秘书邮箱 (会期对接)
  bio                       text,                               -- 个人简介 / 架构经历
  advisory_hours_total      integer NOT NULL DEFAULT 4,         -- 签约总咨询工时
  advisory_hours_remaining  integer NOT NULL DEFAULT 4,         -- 剩余可用咨询工时
  nda_signed                boolean NOT NULL DEFAULT false,     -- 是否签署查塔姆保密协议
  nda_signed_at             timestamptz,
  status                    text NOT NULL DEFAULT 'active'      -- 'active' | 'expired' | 'suspended'
                            CHECK (status IN ('active', 'expired', 'suspended')),
  valid_until               timestamptz NOT NULL,               -- 席位有效期至
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS council_members_status_idx ON council_members(status, valid_until);
CREATE INDEX IF NOT EXISTS council_members_seat_tier_idx ON council_members(seat_tier);

-- 2. 入会申请意向表 (Council Applications)
CREATE TABLE IF NOT EXISTS council_applications (
  id                        text PRIMARY KEY,                   -- capp_xxx
  applicant_name            text NOT NULL,                      -- 申请人姓名
  applicant_company         text NOT NULL,                      -- 所在企业
  applicant_title           text NOT NULL,                      -- 职位头衔
  seat_tier_interest        text NOT NULL DEFAULT 'fellow'      -- 意向席位
                            CHECK (seat_tier_interest IN ('fellow', 'corporate', 'advisory_partner')),
  phone                     text NOT NULL,                      -- 电话
  wechat                    text,                               -- 微信
  work_email                text NOT NULL,                      -- 企业邮箱
  referrer_name             text,                               -- 推荐人 (理事或主理人)
  core_challenges           text NOT NULL,                      -- 核心关切与技术痛点
  status                    text NOT NULL DEFAULT 'submitted'   -- 'submitted' | 'under_review' | 'interview_scheduled' | 'approved' | 'rejected'
                            CHECK (status IN ('submitted', 'under_review', 'interview_scheduled', 'approved', 'rejected')),
  reviewer_notes            text,                               -- 背调批注与沟通纪要
  member_id                 text REFERENCES members(id) ON DELETE SET NULL,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS council_applications_status_idx ON council_applications(status, created_at DESC);

-- 3. 闭门私享会期表 (Council Sessions)
CREATE TABLE IF NOT EXISTS council_sessions (
  id                        text PRIMARY KEY,                   -- cses_xxx
  session_no                integer NOT NULL UNIQUE,            -- 第几期闭门研讨 (如 1, 2, 3)
  title                     text NOT NULL,                      -- 会期主题
  topic                     text NOT NULL,                      -- 核心议题大纲
  format                    text NOT NULL DEFAULT 'offline_dinner' -- 'offline_dinner' | 'closed_door_webinar' | 'annual_summit'
                            CHECK (format IN ('offline_dinner', 'closed_door_webinar', 'annual_summit')),
  location                  text NOT NULL,                      -- 会议地点 (私密晚宴地址或加密会议室)
  max_seats                 integer NOT NULL DEFAULT 16,        -- 席位上限 (严格限额)
  confirmed_seats           integer NOT NULL DEFAULT 0,         -- 已确认席位
  agenda                    jsonb NOT NULL DEFAULT '[]'::jsonb, -- 日程时间表与研讨环节
  scheduled_at              timestamptz NOT NULL,               -- 召开时间
  status                    text NOT NULL DEFAULT 'upcoming'    -- 'upcoming' | 'in_progress' | 'completed' | 'cancelled'
                            CHECK (status IN ('upcoming', 'in_progress', 'completed', 'cancelled')),
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS council_sessions_scheduled_idx ON council_sessions(scheduled_at DESC);
CREATE INDEX IF NOT EXISTS council_sessions_status_idx ON council_sessions(status);

-- 4. 会期席位锁定表 (Council Session RSVPs)
CREATE TABLE IF NOT EXISTS council_session_rsvps (
  id                        text PRIMARY KEY,                   -- crsvp_xxx
  session_id                text NOT NULL REFERENCES council_sessions(id) ON DELETE CASCADE,
  council_member_id         text NOT NULL REFERENCES council_members(id) ON DELETE CASCADE,
  attendee_name             text NOT NULL,                      -- 出席高管姓名
  attendee_title            text NOT NULL,                      -- 出席职务
  status                    text NOT NULL DEFAULT 'confirmed'   -- 'confirmed' | 'attended' | 'cancelled'
                            CHECK (status IN ('confirmed', 'attended', 'cancelled')),
  dietary_preference        text,                               -- 饮食偏好/禁忌 (晚宴专用)
  special_topics            text,                               -- 希望在现场探讨的特定话题
  created_at                timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_session_council_member UNIQUE (session_id, council_member_id)
);

CREATE INDEX IF NOT EXISTS council_rsvps_session_idx ON council_session_rsvps(session_id);
CREATE INDEX IF NOT EXISTS council_rsvps_member_idx ON council_session_rsvps(council_member_id);

-- 5. 绝密战略纪要表 (Council Confidential Memos)
CREATE TABLE IF NOT EXISTS council_memos (
  id                        text PRIMARY KEY,                   -- cmemo_xxx
  slug                      text UNIQUE NOT NULL,               -- URL 标识
  session_id                text REFERENCES council_sessions(id) ON DELETE SET NULL,
  title                     text NOT NULL,                      -- 纪要标题
  summary                   text NOT NULL,                      -- 核心导读
  key_takeaways             jsonb NOT NULL DEFAULT '[]'::jsonb, -- 核心脱敏决策结论
  content_markdown          text NOT NULL,                      -- 绝密全文 Markdown
  file_url                  text,                               -- 加密 PDF 报告下载链接
  file_name                 text,
  reading_minutes           integer NOT NULL DEFAULT 25,
  view_count                integer NOT NULL DEFAULT 0,
  status                    text NOT NULL DEFAULT 'published'   -- 'draft' | 'published' | 'archived'
                            CHECK (status IN ('draft', 'published', 'archived')),
  published_at              timestamptz DEFAULT now(),
  created_at                timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS council_memos_slug_idx ON council_memos(slug);
CREATE INDEX IF NOT EXISTS council_memos_published_idx ON council_memos(published_at DESC);

-- 6. 主理人 1-on-1 咨询工时预约表 (Council Advisory Bookings)
CREATE TABLE IF NOT EXISTS council_advisory_bookings (
  id                        text PRIMARY KEY,                   -- cadvis_xxx
  council_member_id         text NOT NULL REFERENCES council_members(id) ON DELETE CASCADE,
  requested_topic           text NOT NULL,                      -- 咨询议题 (如: 自研 Agent 架构评审)
  preferred_dates           text NOT NULL,                      -- 期望时段
  meeting_format            text NOT NULL DEFAULT 'online'      -- 'online' | 'in_person'
                            CHECK (meeting_format IN ('online', 'in_person')),
  hours_deducted            integer NOT NULL DEFAULT 1,         -- 扣减工时 (小时)
  status                    text NOT NULL DEFAULT 'requested'   -- 'requested' | 'confirmed' | 'completed' | 'cancelled'
                            CHECK (status IN ('requested', 'confirmed', 'completed', 'cancelled')),
  meeting_link              text,                               -- 会议室链接 / 地点
  curator_summary           text,                               -- 咨询总结与建议要点
  scheduled_at              timestamptz,                        -- 最终确认时间
  created_at                timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS council_advisory_member_idx ON council_advisory_bookings(council_member_id);
CREATE INDEX IF NOT EXISTS council_advisory_status_idx ON council_advisory_bookings(status);
