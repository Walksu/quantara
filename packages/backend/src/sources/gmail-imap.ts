// Direct IMAP reader for Gmail newsletters with SOCKS5 tunnel support.
// Strictly read-only: uses EXAMINE INBOX and BODY.PEEK so messages are never modified or marked read.
import net from "node:net";
import tls from "node:tls";
import { config } from "../config.ts";

export interface EmailMessage {
  seq: number;
  messageId: string;
  from: string;
  subject: string;
  date: string;
  bodySnippet: string;
  bodyText: string;
  links: string[];
}

export interface GmailImapOptions {
  user?: string;
  password?: string;
  proxyHost?: string;
  proxyPort?: number;
  hours?: number;
  limit?: number;
}

/**
 * Decodes RFC 2047 MIME encoded words like =?UTF-8?B?...?= or =?UTF-8?Q?...?=
 */
export function decodeMimeHeader(raw: string): string {
  if (!raw) return "";
  const decoded = raw.replace(/=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi, (_, charset, encoding, text) => {
    const enc = encoding.toUpperCase();
    if (enc === "B") {
      try {
        return Buffer.from(text, "base64").toString("utf-8");
      } catch {
        return text;
      }
    } else if (enc === "Q") {
      try {
        const bytes: number[] = [];
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          if (ch === "_") {
            bytes.push(0x20); // space
          } else if (ch === "=" && i + 2 < text.length) {
            const hex = text.slice(i + 1, i + 3);
            bytes.push(parseInt(hex, 16));
            i += 2;
          } else {
            bytes.push(ch.charCodeAt(0));
          }
        }
        return Buffer.from(bytes).toString("utf-8");
      } catch {
        return text;
      }
    }
    return text;
  });
  return decoded.replace(/\r?\n\s+/g, " ").trim();
}

/**
 * Strips HTML tags, CSS blocks, script blocks, and extracts links
 */
export function cleanHtmlBody(htmlOrText: string): { text: string; links: string[] } {
  const links: string[] = [];
  const hrefRegex = /href=["'](https?:\/\/[^"'>\s]+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(htmlOrText)) !== null) {
    const url = match[1];
    // Exclude common tracking / unsubscribe domains from links
    if (!url.includes("unsubscribe") && !url.includes("track.") && !url.includes("click.") && !url.includes("mail.") && !links.includes(url)) {
      links.push(url);
    }
  }

  // Strip script, style, head
  let text = htmlOrText
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  // Decode common HTML entities
  text = text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  // Collapse excessive whitespace
  text = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");

  return { text, links: links.slice(0, 10) };
}

/**
 * Establishes SOCKS5 proxy tunnel
 */
function connectSocks5(proxyHost: string, proxyPort: number, targetHost: string, targetPort: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const rawSocket = net.connect(proxyPort, proxyHost, () => {
      // 1. SOCKS5 greeting
      rawSocket.write(Buffer.from([0x05, 0x01, 0x00]));
    });

    let state = "greeting";

    rawSocket.on("data", (chunk) => {
      if (state === "greeting") {
        if (chunk[0] === 0x05 && chunk[1] === 0x00) {
          state = "connecting";
          const hostBuf = Buffer.from(targetHost);
          const portBuf = Buffer.alloc(2);
          portBuf.writeUInt16BE(targetPort, 0);
          const req = Buffer.concat([
            Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]),
            hostBuf,
            portBuf,
          ]);
          rawSocket.write(req);
        } else {
          reject(new Error(`SOCKS5 greeting rejected: ${chunk.toString("hex")}`));
        }
      } else if (state === "connecting") {
        if (chunk[0] === 0x05 && chunk[1] === 0x00) {
          state = "connected";
          rawSocket.removeAllListeners("data");
          resolve(rawSocket);
        } else {
          reject(new Error(`SOCKS5 connect failed with code: ${chunk[1]}`));
        }
      }
    });

    rawSocket.on("error", reject);
    rawSocket.setTimeout(12000, () => {
      rawSocket.destroy();
      reject(new Error("SOCKS5 connection timed out"));
    });
  });
}

/**
 * Fetches recent unread or latest emails from Gmail INBOX via IMAP
 */
export async function fetchRecentGmailEmails(opts: GmailImapOptions = {}): Promise<EmailMessage[]> {
  const user = opts.user || process.env.GMAIL_USER;
  const pass = (opts.password || process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");

  if (!user || !pass) {
    throw new Error("Missing GMAIL_USER or GMAIL_APP_PASSWORD in environment");
  }

  // Parse proxy settings
  let proxyHost = opts.proxyHost;
  let proxyPort = opts.proxyPort;

  if (!proxyHost) {
    const proxyUrl = process.env.GMAIL_IMAP_PROXY_URL || process.env.EGRESS_PROXY_URL || "";
    if (proxyUrl) {
      try {
        const u = new URL(proxyUrl);
        proxyHost = u.hostname;
        proxyPort = Number(u.port) || 7890;
      } catch {
        // fallback
      }
    }
  }

  // In production container environment, default proxy is proxy:7890
  if (!proxyHost && process.env.NODE_ENV === "production") {
    proxyHost = "proxy";
    proxyPort = 7890;
  }

  const imapHost = "imap.gmail.com";
  const imapPort = 993;
  const limit = Math.min(opts.limit || 10, 20);

  // 1. Establish raw socket (direct or through SOCKS5)
  let rawSocket: net.Socket;
  if (proxyHost && proxyPort) {
    rawSocket = await connectSocks5(proxyHost, proxyPort, imapHost, imapPort);
  } else {
    rawSocket = net.connect(imapPort, imapHost);
  }

  // 2. Upgrade to TLS
  const tlsSocket = await new Promise<tls.TLSSocket>((resolve, reject) => {
    const s = tls.connect(
      {
        socket: rawSocket,
        servername: imapHost,
        timeout: 15000,
      },
      () => resolve(s)
    );
    s.on("error", reject);
    s.setTimeout(15000, () => {
      s.destroy();
      reject(new Error("IMAP TLS connection timed out"));
    });
  });

  // 3. Communicate with IMAP
  return new Promise<EmailMessage[]>((resolve, reject) => {
    let buffer = "";
    let tagCounter = 1;
    let step = "banner";
    let totalMessages = 0;
    const results: EmailMessage[] = [];

    const send = (cmd: string) => {
      const tag = `a${String(tagCounter++).padStart(3, "0")}`;
      tlsSocket.write(`${tag} ${cmd}\r\n`);
      return tag;
    };

    let currentTag = "";

    const cleanup = () => {
      try {
        tlsSocket.write("a999 LOGOUT\r\n");
        setTimeout(() => tlsSocket.destroy(), 500);
      } catch {
        // ignore
      }
    };

    tlsSocket.on("data", (chunk) => {
      const text = chunk.toString();
      buffer += text;

      if (step === "banner" && buffer.includes("* OK")) {
        step = "login";
        buffer = "";
        currentTag = send(`LOGIN ${user} ${pass}`);
      } else if (step === "login" && buffer.includes(`${currentTag} OK`)) {
        step = "examine";
        buffer = "";
        currentTag = send("EXAMINE INBOX");
      } else if (step === "login" && (buffer.includes(`${currentTag} NO`) || buffer.includes(`${currentTag} BAD`))) {
        cleanup();
        reject(new Error(`Gmail IMAP authentication failed: ${buffer.trim()}`));
      } else if (step === "examine" && buffer.includes(`${currentTag} OK`)) {
        // Parse EXISTS count: * 2626 EXISTS
        const existsMatch = buffer.match(/\*\s+(\d+)\s+EXISTS/i);
        totalMessages = existsMatch ? Number(existsMatch[1]) : 0;

        if (totalMessages === 0) {
          cleanup();
          resolve([]);
          return;
        }

        const startSeq = Math.max(1, totalMessages - limit + 1);
        step = "fetch";
        buffer = "";
        currentTag = send(`FETCH ${startSeq}:${totalMessages} (BODY.PEEK[HEADER.FIELDS (SUBJECT FROM DATE MESSAGE-ID)] BODY.PEEK[TEXT]<0.4000>)`);
      } else if (step === "fetch" && buffer.includes(`${currentTag} OK`)) {
        // Parse each FETCH response
        const messageBlocks = buffer.split(/\*\s+\d+\s+FETCH\s+\(/g).slice(1);

        for (let i = 0; i < messageBlocks.length; i++) {
          const block = messageBlocks[i];
          const seq = totalMessages - messageBlocks.length + i + 1;

          const dateMatch = block.match(/Date:\s*([^\r\n]+)/i);
          const fromMatch = block.match(/From:\s*([^\r\n]+)/i);
          const subjectMatch = block.match(/Subject:\s*([^\r\n]+(?:\r?\n\s+[^\r\n]+)*)/i);
          const msgIdMatch = block.match(/Message-ID:\s*<([^>]+)>/i);

          const from = decodeMimeHeader(fromMatch ? fromMatch[1] : "");
          const subject = decodeMimeHeader(subjectMatch ? subjectMatch[1] : "");
          const date = dateMatch ? dateMatch[1].trim() : new Date().toISOString();
          const messageId = msgIdMatch ? msgIdMatch[1] : `gmail-${seq}-${Date.now()}`;

          // Find body text inside block
          const bodyIndex = block.indexOf("BODY[TEXT]");
          let rawBody = "";
          if (bodyIndex !== -1) {
            rawBody = block.slice(bodyIndex + 10);
            // strip ending fetch paren
            const lastParen = rawBody.lastIndexOf(")");
            if (lastParen !== -1) rawBody = rawBody.slice(0, lastParen);
          }

          const { text: cleanText, links } = cleanHtmlBody(rawBody);

          results.push({
            seq,
            messageId,
            from,
            subject,
            date,
            bodySnippet: cleanText.slice(0, 300),
            bodyText: cleanText.slice(0, 2500),
            links,
          });
        }

        cleanup();
        resolve(results.reverse()); // Latest first
      }
    });

    tlsSocket.on("error", (err) => {
      cleanup();
      reject(err);
    });

    tlsSocket.setTimeout(30000, () => {
      cleanup();
      reject(new Error("IMAP response timed out"));
    });
  });
}
