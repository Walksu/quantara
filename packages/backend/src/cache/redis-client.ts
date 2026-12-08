// packages/backend/src/cache/redis-client.ts
// Ultra-lightweight, zero-dependency RESP (Redis Serialization Protocol) client for Node.js 24.
// Handles connection pooling, command queuing, automatic reconnects, and graceful degradation.

import net from "node:net";
import tls from "node:tls";

export interface RedisOptions {
  host: string;
  port: number;
  password?: string;
  username?: string;
  db?: number;
  tls?: boolean;
  connectTimeoutMs?: number;
  commandTimeoutMs?: number;
}

export function parseRedisUrl(urlString: string): RedisOptions {
  try {
    const parsed = new URL(urlString);
    const isTls = parsed.protocol === "rediss:";
    const host = parsed.hostname || "127.0.0.1";
    const port = parsed.port ? Number.parseInt(parsed.port, 10) : 6379;
    const password = parsed.password ? decodeURIComponent(parsed.password) : undefined;
    const username = parsed.username && parsed.username !== "default" ? decodeURIComponent(parsed.username) : undefined;
    const db = parsed.pathname && parsed.pathname.length > 1 ? Number.parseInt(parsed.pathname.slice(1), 10) : 0;

    return {
      host,
      port,
      password,
      username,
      db: Number.isNaN(db) ? 0 : db,
      tls: isTls,
    };
  } catch (err: any) {
    throw new Error(`Invalid Redis URL format: ${err.message}`);
  }
}

interface PendingCommand {
  resolve: (value: any) => void;
  reject: (err: any) => void;
  cmd: string;
  timer: NodeJS.Timeout;
}

export class SimpleRedisClient {
  private socket: net.Socket | null = null;
  private options: RedisOptions;
  private queue: PendingCommand[] = [];
  private buffer = Buffer.alloc(0);
  private connected = false;
  private connecting = false;
  private destroyed = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;

  constructor(optionsOrUrl: string | RedisOptions) {
    this.options = typeof optionsOrUrl === "string" ? parseRedisUrl(optionsOrUrl) : optionsOrUrl;
    this.options.connectTimeoutMs = this.options.connectTimeoutMs || 5000;
    this.options.commandTimeoutMs = this.options.commandTimeoutMs || 3000;
  }

  get isConnected(): boolean {
    return this.connected;
  }

  async connect(): Promise<void> {
    if (this.connected) return;
    if (this.connecting) {
      return new Promise((resolve, reject) => {
        const check = setInterval(() => {
          if (this.connected) {
            clearInterval(check);
            resolve();
          } else if (!this.connecting) {
            clearInterval(check);
            reject(new Error("Redis connection failed"));
          }
        }, 50);
      });
    }

    this.connecting = true;
    return new Promise((resolve, reject) => {
      const onConnectSuccess = async () => {
        this.connected = true;
        this.connecting = false;
        this.reconnectAttempts = 0;

        try {
          // 1. Authenticate if password provided
          if (this.options.password) {
            if (this.options.username) {
              await this.sendCommand("AUTH", [this.options.username, this.options.password]);
            } else {
              await this.sendCommand("AUTH", [this.options.password]);
            }
          }
          // 2. Select database if non-zero
          if (this.options.db && this.options.db > 0) {
            await this.sendCommand("SELECT", [String(this.options.db)]);
          }
          resolve();
        } catch (authErr) {
          this.disconnect();
          reject(authErr);
        }
      };

      const socketOptions: net.NetConnectOpts = {
        host: this.options.host,
        port: this.options.port,
      };

      const connectCb = () => {
        onConnectSuccess();
      };

      if (this.options.tls) {
        this.socket = tls.connect(socketOptions, connectCb);
      } else {
        this.socket = net.createConnection(socketOptions, connectCb);
      }

      this.socket.setTimeout(this.options.connectTimeoutMs || 5000);

      this.socket.on("data", (chunk) => this.handleData(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));

      this.socket.on("error", (err) => {
        if (!this.connected) {
          this.connecting = false;
          reject(err);
        }
        this.handleDisconnect(err);
      });

      this.socket.on("close", () => {
        this.handleDisconnect(new Error("Redis connection closed"));
      });

      this.socket.on("timeout", () => {
        if (!this.connected) {
          this.socket?.destroy();
          this.connecting = false;
          reject(new Error("Redis connection timeout"));
        }
      });
    });
  }

  private handleDisconnect(err?: Error) {
    this.connected = false;
    this.connecting = false;

    // Fail all pending commands currently in queue
    while (this.queue.length > 0) {
      const item = this.queue.shift();
      if (item) {
        clearTimeout(item.timer);
        item.reject(err || new Error("Redis connection lost"));
      }
    }

    if (!this.destroyed && !this.reconnectTimer) {
      const backoff = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), 10_000);
      this.reconnectAttempts++;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.connect().catch(() => {});
      }, backoff);
      if (this.reconnectTimer.unref) this.reconnectTimer.unref();
    }
  }

  private formatCommand(command: string, args: (string | number)[]): Buffer {
    let out = `*${args.length + 1}\r\n$${command.length}\r\n${command}\r\n`;
    for (const arg of args) {
      const str = String(arg);
      out += `$${Buffer.byteLength(str)}\r\n${str}\r\n`;
    }
    return Buffer.from(out);
  }

  async sendCommand(command: string, args: (string | number)[] = []): Promise<any> {
    if (!this.connected) {
      await this.connect();
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.queue.findIndex((p) => p.timer === timer);
        if (idx !== -1) {
          this.queue.splice(idx, 1);
        }
        reject(new Error(`Redis command ${command} timed out`));
      }, this.options.commandTimeoutMs);

      this.queue.push({ resolve, reject, cmd: command, timer });

      try {
        const payload = this.formatCommand(command, args);
        this.socket!.write(payload);
      } catch (writeErr) {
        clearTimeout(timer);
        this.queue.pop();
        reject(writeErr);
      }
    });
  }

  private handleData(chunk: Buffer) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length > 0 && this.queue.length > 0) {
      const parsed = this.parseResp(this.buffer);
      if (!parsed) break; // Incomplete response in buffer, wait for more chunks

      this.buffer = this.buffer.subarray(parsed.bytesConsumed);
      const item = this.queue.shift();
      if (item) {
        clearTimeout(item.timer);
        if (parsed.isError) {
          item.reject(new Error(parsed.value));
        } else {
          item.resolve(parsed.value);
        }
      }
    }
  }

  private parseResp(buf: Buffer): { value: any; isError: boolean; bytesConsumed: number } | null {
    if (buf.length < 3) return null;
    const type = String.fromCharCode(buf[0]);
    const crlf = buf.indexOf("\r\n");
    if (crlf === -1) return null;

    switch (type) {
      case "+": { // Simple string, e.g. +OK\r\n
        const val = buf.subarray(1, crlf).toString("utf-8");
        return { value: val, isError: false, bytesConsumed: crlf + 2 };
      }
      case "-": { // Error string, e.g. -ERR unknown command\r\n
        const err = buf.subarray(1, crlf).toString("utf-8");
        return { value: err, isError: true, bytesConsumed: crlf + 2 };
      }
      case ":": { // Integer, e.g. :1\r\n
        const num = Number.parseInt(buf.subarray(1, crlf).toString("utf-8"), 10);
        return { value: num, isError: false, bytesConsumed: crlf + 2 };
      }
      case "$": { // Bulk string, e.g. $4\r\ntest\r\n or $-1\r\n (nil)
        const len = Number.parseInt(buf.subarray(1, crlf).toString("utf-8"), 10);
        if (len === -1) {
          return { value: null, isError: false, bytesConsumed: crlf + 2 };
        }
        const dataStart = crlf + 2;
        const dataEnd = dataStart + len;
        if (buf.length < dataEnd + 2) return null; // Need more data
        const val = buf.subarray(dataStart, dataEnd).toString("utf-8");
        return { value: val, isError: false, bytesConsumed: dataEnd + 2 };
      }
      case "*": { // Array, e.g. *2\r\n$3\r\nfoo\r\n$3\r\nbar\r\n
        const count = Number.parseInt(buf.subarray(1, crlf).toString("utf-8"), 10);
        if (count === -1) {
          return { value: null, isError: false, bytesConsumed: crlf + 2 };
        }
        let offset = crlf + 2;
        const arrayValues = [];
        for (let i = 0; i < count; i++) {
          const item = this.parseResp(buf.subarray(offset));
          if (!item) return null; // Incomplete array item
          arrayValues.push(item.value);
          offset += item.bytesConsumed;
        }
        return { value: arrayValues, isError: false, bytesConsumed: offset };
      }
      default:
        // Unrecognized RESP marker, skip line
        return { value: null, isError: true, bytesConsumed: crlf + 2 };
    }
  }

  // --- Convenience Redis Operations ---

  async get(key: string): Promise<string | null> {
    return this.sendCommand("GET", [key]);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds && ttlSeconds > 0) {
      await this.sendCommand("SET", [key, value, "EX", String(ttlSeconds)]);
    } else {
      await this.sendCommand("SET", [key, value]);
    }
  }

  async del(key: string): Promise<void> {
    await this.sendCommand("DEL", [key]);
  }

  async exists(key: string): Promise<boolean> {
    const res = await this.sendCommand("EXISTS", [key]);
    return Number(res) === 1;
  }

  async incr(key: string): Promise<number> {
    return this.sendCommand("INCR", [key]);
  }

  async expire(key: string, seconds: number): Promise<void> {
    await this.sendCommand("EXPIRE", [key, String(seconds)]);
  }

  async flushdb(): Promise<void> {
    await this.sendCommand("FLUSHDB");
  }

  disconnect() {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
    this.connected = false;
    this.connecting = false;
  }
}
