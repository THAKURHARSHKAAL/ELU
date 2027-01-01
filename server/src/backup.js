// A safe copy of the database every day, and the last 7 are kept. Copy the folder to another place too.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { db } from './db.js';
import { config, today } from './config.js';

const KEEP = 7, NAME = /^elu-\d{4}-\d\d-\d\d\.db$/;
export async function backup(folder = process.env.BACKUP_DIR || join(dirname(config.dbPath), 'backups')) {
  const file = join(folder, `elu-${today()}.db`);
  if (existsSync(file)) return null;
  mkdirSync(folder, { recursive: true });
  await db.backup(`${file}.part`);
  renameSync(`${file}.part`, file); // only whole copies carry the real name
  for (const old of readdirSync(folder).filter((f) => NAME.test(f)).sort().slice(0, -KEEP)) rmSync(join(folder, old));
  return file;
}
export function dailyBackup() {
  const go = () => backup().catch((e) => console.error('Backup failed:', e.message));
  go(); setInterval(go, 36e5).unref();
}
