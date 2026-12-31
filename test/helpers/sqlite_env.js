// 라우트 시험용입니다. migration/mysql/schema.sql 의 표를 SQLite 에 만들고, 어댑터(lib/mysqldb.js)처럼 감쌉니다.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = readFileSync(new URL('../../migration/mysql/schema.sql', import.meta.url), 'utf8');

function columns(table) {
  const start = SCHEMA.indexOf(`CREATE TABLE \`${table}\` (`);
  if (start < 0) throw new Error(`schema.sql 에 ${table} 이 없습니다`);
  return [...SCHEMA.slice(start, SCHEMA.indexOf(') ENGINE', start)).matchAll(/^\s+`([^`]+)`\s+[A-Z]+/gm)].map((m) => m[1]);
}

export function sqliteEnv(tables) {
  const db = new DatabaseSync(':memory:');
  for (const t of tables) db.exec(`CREATE TABLE ${t} (${columns(t).map((c) => `"${c}"`).join(', ')})`);
  const insert = (table, row) => db.prepare(`INSERT INTO ${table} (${Object.keys(row).map((c) => `"${c}"`).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`)
    .run(...Object.values(row));
  const MYSQL = {
    prepare(sql) {
      let params = [];
      return {
        bind(...p) { params = p; return this; },
        async all() { return { results: db.prepare(sql).all(...params).map((r) => ({ ...r })) }; },
        async raw() { return db.prepare(sql).all(...params).map((r) => Object.values(r)); },
      };
    },
  };
  return { env: { MYSQL }, insert };
}
