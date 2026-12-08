-- Daily report mail for active PRO members who turn it on themselves.
-- Opening a membership does not create a row. Library, interviews and reports are not mailed.

CREATE TABLE daily_mail_subscriptions (
  member_id        text PRIMARY KEY REFERENCES members (id) ON DELETE CASCADE,
  email            text NOT NULL,
  status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed')),
  token            text NOT NULL UNIQUE,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  unsubscribed_at  timestamptz
);

CREATE TABLE daily_mail_deliveries (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id    text NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  report_key   text NOT NULL,
  email        text NOT NULL,
  status       text NOT NULL CHECK (status IN ('sent', 'failed')),
  detail       text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (member_id, report_key)
);
