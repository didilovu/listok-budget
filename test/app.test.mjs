import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import * as m from '../dist/model.mjs';

test('копейки, фильтры, доли расходов, баланс и история', () => {
  assert.equal(m.cents('1 245,09'), 124509);
  assert.equal(m.cents('1,009'), null);
  let s = m.account(m.empty(), { name: 'Карта', opening: 10000 });
  s = m.account(s, { name: 'Наличные', opening: 500 });
  const [card, cash] = s.accounts;
  const add = (type, amount, category, date, account = card.id) => {
    s = m.entry(s, { type, amount, date, category, account, note: '' });
  };
  add('income', 10000, 'Зарплата', '2026-12-01');
  add('expense', 1001, 'Продукты', '2026-12-01');
  add('expense', 3003, 'Транспорт', '2026-12-02');
  add('expense', 999, 'Продукты', '2026-11-30');
  add('expense', 100, 'Транспорт', '2026-12-03', cash.id);
  const { income, expense, net, categories } = m.summary(m.select(s, '2026-12', card.id));
  assert.deepEqual([income, expense, net, ...categories.map(c => c.pct)], [10000, 4004, 5996, 75, 25]);
  assert.equal(m.balance(s, card.id), 14997);
  const e = s.entries[2];
  s = m.entry(s, { ...e, amount: 2000 }, e.id);
  assert.equal(s.history[0].before.amount, 3003);
  assert.equal(s.history[0].after.amount, 2000);
  s = m.account(s, { ...card, name: 'Архив', archived: true }, card.id);
  assert.equal(s.history[1].after.accountName, 'Карта');
  assert.throws(() => add('expense', 1, 'Другое', '2026-12-01'));
  s = m.removeEntry(s, e.id);
  assert.equal(s.history[0].after, null);
  assert.deepEqual(m.unpack(JSON.stringify(s)), s);
  assert.throws(() => m.unpack({ ...s, entries: [{ ...s.entries[0], date: '2026-02-31' }] }));
  assert.equal(m.restore(m.empty(), JSON.stringify(s)).history[0].action, 'restore');
});

test('manifest, PNG и офлайн-кэш работают в подкаталоге GitHub Pages', async () => {
  const dist = new URL('../dist/', import.meta.url);
  const scope = 'https://example.github.io/listok-budget/';
  const manifest = JSON.parse(await readFile(new URL('app.webmanifest', dist), 'utf8'));
  assert.equal(new URL(manifest.scope, scope).href, scope);
  assert.equal(new URL(manifest.start_url, scope).href, scope);
  for (const icon of manifest.icons) {
    assert.ok(new URL(icon.src, scope).href.startsWith(scope));
    const png = await readFile(new URL(icon.src, dist));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(icon.sizes, png.readUInt32BE(16) + 'x' + png.readUInt32BE(20));
  }
  const html = await readFile(new URL('index.html', dist), 'utf8');
  for (const [, file] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.ok(new URL(file, scope).href.startsWith(scope));
    await readFile(new URL(file, dist));
  }
  const handlers = new Map(), responses = new Map();
  const cache = {
    put: async (url, response) => responses.set(url.href, response),
    match: async request => responses.get(request.url)
  };
  let offline = false;
  runInNewContext(await readFile(new URL('sw.js', dist), 'utf8'), {
    URL, caches: { open: async () => cache },
    fetch: async url => {
      if (offline) throw new Error('offline');
      assert.ok(url.href.startsWith(scope));
      const file = url.href.slice(scope.length) || 'index.html';
      return new Response(await readFile(new URL(file, dist)));
    },
    self: {
      registration: { scope }, skipWaiting: async () => {},
      addEventListener: (name, handler) => handlers.set(name, handler)
    }
  });
  let result;
  handlers.get('install')({ waitUntil: promise => { result = promise; } });
  await result;
  assert.equal(responses.size, 9);
  offline = true;
  handlers.get('fetch')({
    request: { method: 'GET', mode: 'navigate', url: scope },
    respondWith: promise => { result = promise; }
  });
  assert.match(await (await result).text(), /Листок/);
});
