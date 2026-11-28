import assert from 'node:assert/strict';
import test from 'node:test';
import {
  budgetBand,
  leadsFromCsv,
  parseCsv,
} from '../src/lib/portal/leads-import.ts';

test('CSV parser handles quotes, commas, newlines and BOM', () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","he said ""hi""\nthere"\n'), [
    ['a', 'b'],
    ['x, y', 'he said "hi"\nthere'],
  ]);
});

test('budget values from the consultation form map to database bands', () => {
  assert.equal(budgetBand('under-50000'), 'under_50k');
  assert.equal(budgetBand('NPR 100,000 – 200,000'), '100k_200k');
  assert.equal(budgetBand('NPR 200,000+'), '200k_plus');
  assert.equal(budgetBand('Not sure yet'), 'not_sure');
  assert.equal(budgetBand('lots'), null);
});

test('Formspree export becomes clean lead rows', () => {
  const csv = [
    '_id,_date,name,email,company,industry,website,phone,monthlyBudget,challenge',
    'abc1,2026-11-20T10:00:00Z,Ram Shrestha,RAM@Example.com,Example Pvt Ltd,Software,https://example.com,9800000000,50000-100000,"Leads, but no follow-up"',
    'abc2,2026-11-21,,x@y.com,No Name Co,,,,,',
    'abc3,not a date,Sita,not-an-email,Sita Co,,javascript:alert(1),,unsure,',
  ].join('\n');
  const result = leadsFromCsv(csv);
  assert.equal(result.skipped, 1);
  assert.equal(result.rows.length, 2);
  assert.deepEqual(result.rows[0], {
    external_id: 'abc1',
    received_on: '2026-11-20',
    name: 'Ram Shrestha',
    email: 'ram@example.com',
    phone: '9800000000',
    company: 'Example Pvt Ltd',
    website: 'https://example.com',
    sector: 'Software',
    budget_band: '50k_100k',
    problem: 'Leads, but no follow-up',
  });
  assert.equal(result.rows[1]!.email, null, 'invalid email dropped');
  assert.equal(result.rows[1]!.website, null, 'unsafe URL dropped');
  assert.equal(result.rows[1]!.received_on, null);
});

test('import reports missing required columns instead of guessing', () => {
  const result = leadsFromCsv('email,phone\na@b.co,1');
  assert.deepEqual(result.missingColumns, ['name', 'company']);
  assert.equal(result.rows.length, 0);
});
