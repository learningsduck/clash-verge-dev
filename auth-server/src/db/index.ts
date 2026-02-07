import initSqlJs, { type Database } from "sql.js";
import { config } from "../config.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let db: Database | null = null;

function getDb(): Database {
  if (!db) throw new Error("Database not initialized. Call initDb() first.");
  return db;
}

/** 启动时调用一次，初始化数据库（异步） */
export async function initDb(): Promise<void> {
  const dir = path.dirname(config.db.path);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const SQL = await initSqlJs({
    locateFile: (file: string) =>
      path.join(__dirname, "..", "..", "node_modules", "sql.js", "dist", file),
  });
  const fileExists = fs.existsSync(config.db.path);

  if (fileExists) {
    const buffer = fs.readFileSync(config.db.path);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_id TEXT NOT NULL UNIQUE,
      device_id TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);
  db.run("CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_sessions_token_id ON sessions(token_id)");
  db.run(`
    CREATE TABLE IF NOT EXISTS sms_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      code TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);
  db.run("CREATE INDEX IF NOT EXISTS idx_sms_codes_phone ON sms_codes(phone)");
  persist();
}

function persist(): void {
  if (db) {
    const data = db.export();
    fs.writeFileSync(config.db.path, Buffer.from(data));
  }
}

export type User = { id: number; phone: string; created_at: number };
export type Session = {
  id: number;
  user_id: number;
  token_id: string;
  device_id: string;
  created_at: number;
};

function rowToUser(row: (string | number)[]): User {
  return { id: row[0] as number, phone: row[1] as string, created_at: row[2] as number };
}
function rowToSession(row: (string | number)[]): Session {
  return {
    id: row[0] as number,
    user_id: row[1] as number,
    token_id: row[2] as string,
    device_id: row[3] as string,
    created_at: row[4] as number,
  };
}

export function findUserByPhone(phone: string): User | undefined {
  const d = getDb();
  const stmt = d.prepare("SELECT id, phone, created_at FROM users WHERE phone = ?");
  stmt.bind([phone]);
  if (stmt.step()) {
    const row = stmt.get() as (string | number)[] | undefined;
    stmt.free();
    return row ? rowToUser(row) : undefined;
  }
  stmt.free();
  return undefined;
}

export function createUser(phone: string): User {
  const d = getDb();
  d.run("INSERT INTO users (phone) VALUES (?)", [phone]);
  persist();
  return findUserByPhone(phone)!;
}

export function findOrCreateUser(phone: string): User {
  let u = findUserByPhone(phone);
  if (!u) u = createUser(phone);
  return u;
}

export function createSession(userId: number, tokenId: string, deviceId: string): void {
  const d = getDb();
  d.run("INSERT INTO sessions (user_id, token_id, device_id) VALUES (?, ?, ?)", [
    userId,
    tokenId,
    deviceId,
  ]);
  persist();
}

export function invalidateOtherSessions(userId: number, currentTokenId: string): void {
  const d = getDb();
  d.run("DELETE FROM sessions WHERE user_id = ? AND token_id != ?", [userId, currentTokenId]);
  persist();
}

export function findSessionByTokenId(tokenId: string): Session | undefined {
  const d = getDb();
  const stmt = d.prepare(
    "SELECT id, user_id, token_id, device_id, created_at FROM sessions WHERE token_id = ?"
  );
  stmt.bind([tokenId]);
  if (stmt.step()) {
    const row = stmt.get() as (string | number)[] | undefined;
    stmt.free();
    return row ? rowToSession(row) : undefined;
  }
  stmt.free();
  return undefined;
}

export function deleteSession(tokenId: string): void {
  const d = getDb();
  d.run("DELETE FROM sessions WHERE token_id = ?", [tokenId]);
  persist();
}

export function saveSmsCode(phone: string, code: string, expiresAt: number): void {
  const d = getDb();
  d.run("INSERT INTO sms_codes (phone, code, expires_at) VALUES (?, ?, ?)", [
    phone,
    code,
    expiresAt,
  ]);
  persist();
}

export function getLatestSmsCode(phone: string): { code: string; expires_at: number } | undefined {
  const d = getDb();
  const stmt = d.prepare(
    "SELECT code, expires_at FROM sms_codes WHERE phone = ? ORDER BY id DESC LIMIT 1"
  );
  stmt.bind([phone]);
  if (stmt.step()) {
    const row = stmt.get();
    stmt.free();
    return row ? { code: row[0] as string, expires_at: row[1] as number } : undefined;
  }
  stmt.free();
  return undefined;
}

export function getLatestSmsSendTime(phone: string): number | null {
  const d = getDb();
  const stmt = d.prepare("SELECT created_at FROM sms_codes WHERE phone = ? ORDER BY id DESC LIMIT 1");
  stmt.bind([phone]);
  if (stmt.step()) {
    const row = stmt.get();
    stmt.free();
    return row ? (row[0] as number) : null;
  }
  stmt.free();
  return null;
}
