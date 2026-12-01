import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { readFile, unlink, writeFile } from 'node:fs/promises';

export function openDatabase(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename),{recursive:true,mode:0o700});
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  db.exec('CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY)');
  for (const {tag} of JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries) {
    if (db.prepare('SELECT 1 FROM local_migrations WHERE name=?').get(tag)) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!db.prepare('SELECT 1 FROM local_migrations WHERE name=?').get(tag)) {
        db.exec(readFileSync(new URL('../drizzle/' + tag + '.sql',import.meta.url),'utf8'));
        db.prepare('INSERT INTO local_migrations(name) VALUES(?)').run(tag);
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const prepare = (sql) => ({
    bind(...values) {
      const statement = db.prepare(sql);
      return {
        async all() { return {results:statement.all(...values)}; },
        async first() { return statement.get(...values) ?? null; },
        async run() { return {meta:{changes:statement.run(...values).changes}}; },
        execute() { return {meta:{changes:statement.run(...values).changes}}; }
      };
    }
  });
  return {
    raw:db, prepare,
    async batch(statements) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = statements.map((statement) => statement.execute());
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}

export function openBucket(directory) {
  mkdirSync(directory,{recursive:true,mode:0o700});
  const filename = (key) => {
    if (!/^[0-9a-f-]{36}$/i.test(key)) throw new Error('Invalid object key');
    return `${directory}/${key}`;
  };
  return {
    async put(key,body,options) {
      const path = filename(key);
      await writeFile(path,Buffer.from(body),{mode:0o600});
      await writeFile(path + '.json',JSON.stringify(options?.customMetadata || {}),{mode:0o600});
    },
    async get(key) {
      const path = filename(key);
      if (!existsSync(path)) return null;
      const data = await readFile(path);
      const customMetadata = JSON.parse(await readFile(path + '.json','utf8'));
      return {customMetadata,async arrayBuffer(){ return data.buffer.slice(data.byteOffset,data.byteOffset + data.byteLength); }};
    },
    async delete(key) {
      const path = filename(key);
      await Promise.all([unlink(path),unlink(path + '.json')]);
    }
  };
}
