const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { extract, loadPageList } = require('../src/ops/analytics/extract.js');

const root = path.resolve(__dirname, '..');
const script = path.join(root, 'src', 'ops', 'analytics', 'extract.js');
const fixture = path.join(__dirname, 'fixtures', 'fake-report.html');

test('extract keeps only exact /v/<slug>.gif hits and survives bad items', t => {
  const out = (fs.mkdirSync(path.join(root, 'analytics', 'test-tmp'), { recursive: true }), fs.mkdtempSync(path.join(root, 'analytics', 'test-tmp', 'ttbr-extract-')));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  execFileSync('node', [script, fixture, out]);
  const read = n => JSON.parse(fs.readFileSync(path.join(out, n), 'utf8'));
  const pages = read('top-pages.json');
  assert.deepStrictEqual(pages.slice(0, 3).map(p => p.page), ['Norway: fjords, Oslo, Bergen, and Nigardsbreen', 'Home', 'Blog']);
  assert.strictEqual(pages.length, loadPageList().length); // every page on the site, zeros included
  assert.ok(pages.slice(3).every(p => p.views === 0 && p.visitors === 0));
  assert.strictEqual(pages[0].views, 4);
  assert.deepStrictEqual(read('referring-sites.json'), [{ site: 'www.google.com', visitors: 4 }]);
  assert.deepStrictEqual(read('visits-by-day.json').map(d => d.day), ['2026-10-31', '2026-11-01']);
  assert.strictEqual(read('browsers.json')[0].name, 'Chrome');
  assert.strictEqual(read('operating-systems.json')[0].name, 'Windows');
  const s = read('summary.json');
  assert.strictEqual(s.start, '20261025');
  assert.ok(s.failures.length >= 2);
  const all = fs.readdirSync(out).map(f => fs.readFileSync(path.join(out, f), 'utf8')).join('');
  assert.ok(!/wp-login|\b\d{1,3}(\.\d{1,3}){3}\b|\.pem|<script|:\/\//.test(all));
  for (const n of ['readers-by-day.json', 'sources.json', 'not-found.json']) assert.ok(fs.existsSync(path.join(out, n)), n);
});

const ping = (slug, hits, visitors) => ({ data: '/v/' + slug + '.gif', hits: { count: hits }, visitors: { count: visitors } });
const list = [['home', 'Home'], ['blog', 'Blog'], ['new-story', 'A brand new story']];

test('a page with no pings still appears with 0 views and 0 visitors', () => {
  const r = extract({ static_requests: { data: [ping('home', 3, 2)] } }, { pageList: list });
  assert.deepStrictEqual(r.pages, [
    { page: 'Home', visitors: 2, views: 3 }, { page: 'Blog', visitors: 0, views: 0 },
    { page: 'A brand new story', visitors: 0, views: 0 }]);
});

test('a slug added to the page list appears with no edit to extract.js; ties keep the site order', () => {
  const r = extract({ static_requests: { data: [ping('new-story', 5, 4)] } }, { pageList: list });
  assert.strictEqual(r.pages[0].page, 'A brand new story');
  assert.deepStrictEqual(r.pages.slice(1).map(p => p.page), ['Home', 'Blog']);
});

test('"Page not found" shows only when it has hits; unknown slugs are ignored', () => {
  const none = extract({ static_requests: { data: [ping('nope', 9, 9)] } }, { pageList: list });
  assert.ok(!none.pages.some(p => p.page === 'Page not found' || p.page === 'nope'));
  const some = extract({ static_requests: { data: [ping('not-found', 2, 1)] } }, { pageList: list });
  assert.deepStrictEqual(some.pages[0], { page: 'Page not found', visitors: 1, views: 2 });
});

test('if the site page list cannot be read, pinged pages still show and a failure is noted', () => {
  const r = extract({ static_requests: { data: [ping('blog', 2, 1)] } }, { pageFile: path.join(__dirname, 'no-such-app.js') });
  assert.deepStrictEqual(r.pages, [{ page: 'blog', visitors: 1, views: 2 }]);
  assert.ok(r.summary.failures.some(f => /page list could not be read/.test(f)));
});
