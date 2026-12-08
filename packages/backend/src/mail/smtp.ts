// Self-hosted SMTP for the daily report. Placeholder values stay disabled until replaced.

import nodemailer from "nodemailer";

export interface SmtpSettings {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
}

export interface OutboundMail {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
}

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

/** example.com and change-me are the checked-in placeholders, not a mail server. */
export function smtpSettings(env: NodeJS.ProcessEnv = process.env): SmtpSettings {
  const host = clean(env.SMTP_HOST);
  const user = clean(env.SMTP_USER);
  const password = clean(env.SMTP_PASSWORD);
  const from = clean(env.SMTP_FROM);
  const port = Number(env.SMTP_PORT || 587);
  const secure = env.SMTP_SECURE === "true" || port === 465;
  const placeholder = !host || !user || !password || !from
    || host === "smtp.example.com" || host.endsWith(".example.com")
    || user.endsWith("@example.com")
    || password === "change-me"
    || /example\.com/i.test(from)
    || !Number.isInteger(port) || port <= 0;
  return { enabled: !placeholder, host, port, secure, user, password, from };
}

export async function sendSmtp(message: OutboundMail, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const settings = smtpSettings(env);
  if (!settings.enabled) throw new Error("SMTP is not configured");
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    requireTLS: !settings.secure,
    auth: { user: settings.user, pass: settings.password },
  });
  try {
    await transport.sendMail({
      from: settings.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      headers: message.headers,
    });
  } finally {
    transport.close();
  }
}
