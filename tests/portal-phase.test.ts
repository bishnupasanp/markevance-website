import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sql = readFileSync('portal/phase-1-2.sql', 'utf8');
const tables = [...sql.matchAll(/^create table public\.(\w+)/gm)].map(
  ([, name]) => name,
);

test('phase 1-2 enables row-level security on every new table', () => {
  assert.ok(tables.length >= 16, 'expected the phase 1-2 tables');
  const rlsLoop = sql.match(
    /enable row level security', t\);[\s\S]*?end loop/,
  )?.[0];
  const rlsList = sql.slice(
    sql.indexOf('-- Privileges and row-level security'),
    sql.indexOf("enable row level security', t);"),
  );
  assert.ok(rlsLoop, 'RLS loop present');
  for (const table of tables) {
    assert.ok(rlsList.includes(`'${table}'`), `${table} has RLS`);
  }
});

test('phase 1-2 audits every new table', () => {
  const auditList = sql.slice(
    sql.indexOf('-- audit everything'),
    sql.indexOf("portal_private.audit()', t || '_audit'"),
  );
  for (const table of tables) {
    assert.ok(auditList.includes(`'${table}'`), `${table} is audited`);
  }
});

test('security-definer functions pin an empty search path and are closed to anon', () => {
  const definers = [
    ...sql.matchAll(
      /create function (public\.\w+)\([^)]*\)[\s\S]*?security definer([^\n]*)/g,
    ),
  ];
  assert.ok(definers.length > 10);
  for (const [, name = '', rest = ''] of definers) {
    assert.match(rest, /set search_path = ''/, `${name} search path`);
    assert.match(
      sql,
      new RegExp(
        `revoke all on function[\\s\\S]*?${name.replace('.', '\\.')}\\(`,
      ),
      `${name} revoked from public/anon`,
    );
  }
});

test('anon never receives table or function grants', () => {
  assert.doesNotMatch(sql, /grant [^;]* to [^;]*\banon\b/i);
});

test('portal files bucket stays private', () => {
  assert.match(sql, /'portal-files', 'portal-files', false/);
  assert.match(sql, /on conflict \(id\) do update set public = false/);
});
