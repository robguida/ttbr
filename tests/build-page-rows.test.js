const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const B = require('../src/ops/analytics/build-page-rows.js');
const { loadPageList } = require('../src/ops/analytics/extract.js');

const root = path.resolve(__dirname, '..');
const script = path.join(root, 'src', 'ops', 'analytics', 'build-page-rows.js');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ga = iso => `${iso.slice(8)}/${MON[+iso.slice(5, 7) - 1]}/${iso.slice(0, 4)}`;
const panel = obj => ({ data: Object.entries(obj).map(([d, n]) => ({ data: d.replace(/-/g, ''), visitors: { count: n } })) });
const html = j => '<html><script>var json_data=' + JSON.stringify(j) + ';</script></html>';

// All temp folders live under analytics/test-tmp (gitignored) and are removed after each test.
function tmp(t) {
  const base = path.join(root, 'analytics', 'test-tmp');
  fs.mkdirSync(base, { recursive: true });
  const d = fs.mkdtempSync(path.join(base, 'ttbr-rows-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}
const named = (list, k) => list.map(([n, v]) => ({ data: n, visitors: { count: v } }));

// One fake pull: ttbr-visits/readers/appjs-<date>.html. days = {iso: visitors}; ping/appjs = {iso: visitors}.
function writeSet(dir, date, o) {
  const keys = Object.keys(o.days).sort();
  const main = {
    general: { start_date: ga(o.start || keys[0]), end_date: ga(o.end || keys[keys.length - 1]) },
    visitors: panel(o.days), requests: { data: [] },
    static_requests: { data: [{ data: '/v/home.gif', hits: { count: 6 }, visitors: { count: 4 } }] },
    referring_sites: { data: [{ data: 'www.google.com', visitors: { count: 3 } }, { data: 'example.net', visitors: { count: 1 } }] },
    not_found: { data: [{ data: '/favicon.ico', hits: { count: 5 } }, { data: '/wp-admin/x.php', hits: { count: 9 } }] },
    browsers: { data: named(o.browsers || [['Chrome', 5], ['Safari', 3]]) },
    os: { data: named(o.os || [['Windows', 5], ['iOS', 3]]) },
  };
  for (const k of o.drop || []) delete main[k];
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `ttbr-visits-${date}.html`), html(main));
  if (o.ping) fs.writeFileSync(path.join(dir, `ttbr-readers-${date}.html`), html({ general: main.general, visitors: panel(o.ping) }));
  if (o.appjs) fs.writeFileSync(path.join(dir, `ttbr-appjs-${date}.html`), html({ general: main.general, visitors: panel(o.appjs) }));
}
const range = (from, to, f) => {
  const out = {};
  for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10);
    out[d] = f(d);
  }
  return out;
};
const dayNo = d => +d.slice(8);

function run(args) {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: root });
  let manifest = null;
  try { manifest = JSON.parse(r.stdout.trim().split('\n').pop()); } catch (e) { /* no manifest */ }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, manifest };
}
const rd = (dir, n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
const paths = d => ({ rep: path.join(d, 'reports'), hist: path.join(d, 'state', 'hist.json'), out: path.join(d, 'upload') });
const opts = (p, extra = []) => ['--reports', p.rep, '--history', p.hist, '--out', p.out, ...extra];

// Set A: 11-01..11-07 (edges 01 and 07). Set B: 11-05..11-12 (edges 05 and 12), 05 is smaller than A's.
function scenario(p) {
  writeSet(p.rep, '2026-11-08', {
    days: range('2026-11-01', '2026-11-07', d => dayNo(d) * 10),
    ping: range('2026-11-02', '2026-11-07', () => 2), appjs: range('2026-11-01', '2026-11-07', d => (d === '2026-11-01' ? 4 : 5)),
  });
  writeSet(p.rep, '2026-11-15', {
    days: Object.assign(range('2026-11-05', '2026-11-12', d => dayNo(d) * 10 + 6), { '2026-11-05': 45 }),
    ping: range('2026-11-05', '2026-11-12', () => 3), appjs: range('2026-11-05', '2026-11-12', () => 7),
  });
}

test('rebuild from several report sets: newer wins on middle days, larger kept on a part-seen edge day', t => {
  const p = paths(tmp(t));
  scenario(p);
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history']));
  assert.strictEqual(r.status, 0, r.stderr);
  const days = Object.fromEntries(rd(p.out, 'days.json').map(d => [d.day, d.visitors]));
  assert.strictEqual(days['2026-11-01'], 10);   // only set A
  assert.strictEqual(days['2026-11-05'], 50);   // B's edge day is smaller: the larger (A's) stays
  assert.strictEqual(days['2026-11-06'], 66);   // middle day: newer set wins
  assert.strictEqual(days['2026-11-07'], 76);
  assert.strictEqual(days['2026-11-12'], 126);
  assert.strictEqual(r.manifest.history.first, '2026-11-01');
  assert.strictEqual(r.manifest.history.last, '2026-11-12');
  assert.strictEqual(r.manifest.history.days, 12);
  assert.strictEqual(r.manifest.history.pruned, 0);
  const readers = Object.fromEntries(rd(p.out, 'readers.json').map(d => [d.day, d]));
  assert.deepStrictEqual(readers['2026-11-01'], { day: '2026-11-01', low: 4, high: 4, source: 'backfill' });
  assert.deepStrictEqual(readers['2026-11-03'], { day: '2026-11-03', low: 2, high: 5, source: 'ping' });
  assert.deepStrictEqual(readers['2026-11-06'], { day: '2026-11-06', low: 3, high: 7, source: 'ping' }); // newer wins
});

test('a weekly run adds a new set to the kept history and keeps one .bak of the old history', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const before = fs.readFileSync(p.hist, 'utf8');
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2) });
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(fs.readFileSync(p.hist + '.bak', 'utf8'), before);
  assert.notStrictEqual(fs.readFileSync(p.hist, 'utf8'), before);
  const days = Object.fromEntries(rd(p.out, 'days.json').map(d => [d.day, d.visitors]));
  assert.strictEqual(days['2026-11-12'], 200);   // part-day: 126 vs 200, the larger
  assert.strictEqual(days['2026-11-01'], 10);    // old days are never dropped
  assert.strictEqual(r.manifest.built, '2026-11-23');
  assert.strictEqual(r.manifest.report, '2026-11-22');
  assert.strictEqual(r.manifest.history.last, '2026-11-21');
});

test('a part-seen edge day keeps the larger number, and a later report covering it in the middle wins', () => {
  // an old history file that still carries a "partial" flag loads, and the flag is ignored
  const hist = { version: 1, site: 'travelthebackroads.com', days: { '2026-11-05': { visitors: 50 }, '2026-11-12': { visitors: 90, partial: true } }, readers: {} };
  let h = B.mergeDays(hist, [{ day: '2026-11-05', visitors: 45 }, { day: '2026-11-12', visitors: 126 }], { start: '2026-11-05', end: '2026-11-12' });
  assert.strictEqual(h.days['2026-11-05'].visitors, 50);
  assert.strictEqual(h.days['2026-11-12'].visitors, 126);
  h = B.mergeDays(h, [{ day: '2026-11-05', visitors: 7 }, { day: '2026-11-12', visitors: 120 }], { start: '2026-11-01', end: '2026-11-20' });
  assert.strictEqual(h.days['2026-11-05'].visitors, 7);
  assert.strictEqual(h.days['2026-11-12'].visitors, 120);
  assert.ok(Object.values(h.days).every(c => !('partial' in c)));
});

test('a row before the report window start is treated as an edge: the larger number is kept', () => {
  const hist = { version: 1, site: 'travelthebackroads.com', days: { '2026-10-30': { visitors: 50 } }, readers: {} };
  const h = B.mergeDays(hist, [{ day: '2026-10-30', visitors: 20 }], { start: '2026-11-01', end: '2026-11-07' });
  assert.strictEqual(h.days['2026-10-30'].visitors, 50);
});

test('a day no report covered stays missing (a gap is never invented)', t => {
  const p = paths(tmp(t));
  writeSet(p.rep, '2026-11-08', { days: range('2026-11-01', '2026-11-05', () => 10), ping: range('2026-11-02', '2026-11-05', () => 1), appjs: range('2026-11-01', '2026-11-05', () => 1) });
  writeSet(p.rep, '2026-11-15', { days: range('2026-11-08', '2026-11-12', () => 20), ping: range('2026-11-08', '2026-11-12', () => 1), appjs: range('2026-11-08', '2026-11-12', () => 1) });
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history']));
  assert.strictEqual(r.status, 0, r.stderr);
  const days = rd(p.out, 'days.json').map(d => d.day);
  assert.ok(!days.includes('2026-11-06') && !days.includes('2026-11-07'));
  assert.strictEqual(days.length, 10);
});

test('a null readers day never overwrites a day that has numbers', () => {
  const hist = { version: 1, site: 'travelthebackroads.com', days: {}, readers: { '2026-11-03': { low: 2, high: 5, source: 'ping' } } };
  const h = B.mergeReaders(hist, [{ day: '2026-11-03', low: null, high: null, source: 'none' }, { day: '2026-11-04', low: null, high: null, source: 'none' }], { start: '2026-11-01', end: '2026-11-09' });
  assert.deepStrictEqual(h.readers['2026-11-03'], { low: 2, high: 5, source: 'ping' });
  assert.deepStrictEqual(h.readers['2026-11-04'], { low: null, high: null, source: 'none' });
  const h2 = B.mergeReaders(h, [{ day: '2026-11-04', low: 1, high: 2, source: 'ping' }], { start: '2026-11-01', end: '2026-11-09' });
  assert.deepStrictEqual(h2.readers['2026-11-04'], { low: 1, high: 2, source: 'ping' });
});

test('a report set with no readers part: readers is listed as failed, the other lists still build, history readers are kept', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const readersBefore = fs.readFileSync(path.join(p.out, 'readers.json'), 'utf8');
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200) });   // no readers or app.js file
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.manifest.failedDatasets, ['readers']);
  assert.ok(r.manifest.datasets.some(d => d.id === 'days') && r.manifest.datasets.some(d => d.id === 'pages'));
  assert.ok(!r.manifest.datasets.some(d => d.id === 'readers'));
  assert.strictEqual(fs.readFileSync(path.join(p.out, 'readers.json'), 'utf8'), readersBefore);   // old file left alone
  assert.ok(r.manifest.warnings.some(w => /readers report/.test(w)));
  assert.strictEqual(rd(p.out, 'days.json').find(d => d.day === '2026-11-15').visitors, 200);
  const hist = rd(path.dirname(p.hist), 'hist.json');
  // the days the newest set covers for the first time (11-13..11-21) get NO readers rows: no null rows are invented
  const newDays = Object.keys(range('2026-11-13', '2026-11-21', () => 0));
  assert.ok(newDays.every(d => d in hist.days), 'the days list does have them');
  assert.deepStrictEqual(Object.keys(hist.readers).filter(d => d >= '2026-11-13'), []);
});

test('a readers or app.js part that reads but has no day list is treated as missing: stored middle readers days are not overwritten', t => {
  for (const which of ['readers', 'appjs']) {
    const p = paths(tmp(t));
    scenario(p);
    assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
    const mid = () => rd(path.dirname(p.hist), 'hist.json').readers['2026-11-06'];
    assert.deepStrictEqual(mid(), { low: 3, high: 7, source: 'ping' });
    writeSet(p.rep, '2026-11-22', { days: range('2026-11-05', '2026-11-21', () => 200), ping: range('2026-11-05', '2026-11-21', () => 1), appjs: range('2026-11-05', '2026-11-21', () => 2) });
    const g = { start_date: '05/Nov/2026', end_date: '21/Nov/2026' };
    fs.writeFileSync(path.join(p.rep, `ttbr-${which}-2026-11-22.html`), html({ general: g }));   // reads fine, no visitors panel
    const r = run(opts(p, ['--today', '2026-11-23']));
    assert.strictEqual(r.status, 0, r.stderr);
    assert.deepStrictEqual(r.manifest.failedDatasets, ['readers'], which);
    assert.deepStrictEqual(mid(), { low: 3, high: 7, source: 'ping' }, which);
  }
});

test('a readers file that exists but whose app.js part cannot be read does not overwrite stored middle readers days', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-05', '2026-11-21', () => 200), ping: range('2026-11-05', '2026-11-21', () => 1) });
  fs.writeFileSync(path.join(p.rep, 'ttbr-appjs-2026-11-22.html'), '<html>garbled</html>');
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.manifest.failedDatasets, ['readers']);
  const hist = rd(path.dirname(p.hist), 'hist.json');
  assert.deepStrictEqual(hist.readers['2026-11-06'], { low: 3, high: 7, source: 'ping' });   // high is still 7
  assert.strictEqual(hist.days['2026-11-06'].visitors, 200);                                  // the days list did take it
});

test('seeds are the lowest priority; a day only a seed has is kept; nothing is pruned', t => {
  const p = paths(tmp(t));
  const seedDir = path.join(path.dirname(p.hist), 'seed');
  fs.mkdirSync(seedDir, { recursive: true });
  fs.writeFileSync(path.join(seedDir, 'a.json'), JSON.stringify([{ day: '2024-01-01', visitors: 5 }, { day: '2026-10-30', visitors: 138 }, { day: '2026-11-03', visitors: 999 }, { day: '2026-11-01', visitors: 500 }]));
  fs.writeFileSync(path.join(seedDir, 'b.json'), JSON.stringify([{ day: '2026-10-30', low: 26, high: 26, source: 'backfill' }, { day: '2026-11-03', low: 90, high: 99, source: 'ping' }]));
  scenario(p);
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history', '--seed', seedDir]));
  assert.strictEqual(r.status, 0, r.stderr);
  const days = Object.fromEntries(rd(p.out, 'days.json').map(d => [d.day, d.visitors]));
  assert.strictEqual(days['2026-11-03'], 30);    // the report beats the seed on a middle day
  assert.strictEqual(days['2026-11-01'], 500);   // a report's part-seen first day keeps the larger number
  assert.strictEqual(days['2026-10-30'], 138);   // seed-only day kept
  assert.strictEqual(days['2024-01-01'], 5);     // no 13-month prune
  const readers = Object.fromEntries(rd(p.out, 'readers.json').map(d => [d.day, d]));
  assert.deepStrictEqual(readers['2026-11-03'], { day: '2026-11-03', low: 2, high: 5, source: 'ping' });
  assert.strictEqual(readers['2026-10-30'].low, 26);
  assert.strictEqual(r.manifest.history.first, '2024-01-01');
  assert.strictEqual(r.manifest.history.pruned, 0);
});

test('a bad seed file and a garbled older report are skipped and named; the rest builds', t => {
  const p = paths(tmp(t));
  const seedDir = path.join(path.dirname(p.hist), 'seed');
  fs.mkdirSync(seedDir, { recursive: true });
  fs.writeFileSync(path.join(seedDir, 'bad.json'), '{not json');
  fs.writeFileSync(path.join(seedDir, 'good.json'), JSON.stringify([{ day: '2026-10-30', visitors: 138 }, { day: 'x', visitors: 1 }]));
  scenario(p);
  fs.writeFileSync(path.join(p.rep, 'ttbr-visits-2026-11-03.html'), '<html>garbled</html>');
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history', '--seed', seedDir]));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(r.manifest.warnings.some(w => /^seed: 1 file\(s\) and 1 row\(s\)/.test(w)));
  assert.ok(r.manifest.warnings.some(w => /skipped an older report: ttbr-visits-2026-11-03/.test(w)));
  assert.strictEqual(rd(p.out, 'days.json').find(d => d.day === '2026-10-30').visitors, 138);
  assert.ok(rd(p.out, 'days.json').length > 10);
});

test('a garbled NEWEST report fails the run with nothing written', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const histBefore = fs.readFileSync(p.hist, 'utf8'), daysBefore = fs.readFileSync(path.join(p.out, 'days.json'), 'utf8');
  fs.writeFileSync(path.join(p.rep, 'ttbr-visits-2026-11-22.html'), '<html>garbled</html>');
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 1);
  assert.strictEqual(fs.readFileSync(p.hist, 'utf8'), histBefore);
  assert.strictEqual(fs.readFileSync(path.join(p.out, 'days.json'), 'utf8'), daysBefore);
});

test('weekly run with no history: exit 1, "history not seeded"', t => {
  const p = paths(tmp(t));
  scenario(p);
  const r = run(opts(p, ['--today', '2026-11-16']));
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /history not seeded/);
  assert.ok(!fs.existsSync(p.out));
});

test('--dry-run writes nothing, not even on a rebuild, and prints the manifest', t => {
  const p = paths(tmp(t));
  scenario(p);
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history', '--dry-run']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /DRY RUN/);
  assert.ok(r.manifest && r.manifest.history.days === 12);
  assert.ok(!fs.existsSync(p.out) && !fs.existsSync(p.hist));
  // and on a weekly run over an existing history
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const before = fs.readFileSync(p.hist, 'utf8');
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2) });
  assert.strictEqual(run(opts(p, ['--today', '2026-11-23', '--dry-run'])).status, 0);
  assert.strictEqual(fs.readFileSync(p.hist, 'utf8'), before);
  assert.ok(!fs.existsSync(p.hist + '.bak'));
});

// Adds a day (and a readers day) that no report or seed covers to an existing history file.
function addOrphanDay(file) {
  const h = JSON.parse(fs.readFileSync(file, 'utf8'));
  h.days['2025-01-01'] = { visitors: 9 };
  h.readers['2025-01-01'] = { low: 1, high: 2, source: 'backfill' };
  fs.writeFileSync(file, JSON.stringify(h, null, 1) + '\n');
}
const LOST = /^rebuild: 1 day\(s\) and 1 readers day\(s\) in the old history are not in the rebuilt one; the old history is kept beside it with \.pre-rebuild added to its name/;

test('a rebuild that drops days the old history has: a warning with the count, and the old history kept as .pre-rebuild', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  addOrphanDay(p.hist);
  const old = fs.readFileSync(p.hist, 'utf8');
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.manifest.warnings.filter(w => LOST.test(w)).length, 1);
  assert.strictEqual(fs.readFileSync(p.hist + '.pre-rebuild', 'utf8'), old);                       // a byte copy of the old file
  assert.strictEqual(rd(path.dirname(p.hist), 'hist.json.pre-rebuild').days['2025-01-01'].visitors, 9);
  assert.ok(!('2025-01-01' in rd(path.dirname(p.hist), 'hist.json').days));                        // not merged back in
  // a weekly run (it rewrites .bak) leaves the .pre-rebuild copy alone
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2) });
  assert.strictEqual(run(opts(p, ['--today', '2026-11-23'])).status, 0);
  assert.strictEqual(fs.readFileSync(p.hist + '.pre-rebuild', 'utf8'), old);
  // a second lossy rebuild never overwrites the first copy; it takes a dated name
  addOrphanDay(p.hist);
  const old2 = fs.readFileSync(p.hist, 'utf8');
  const r2 = run(opts(p, ['--today', '2026-11-23', '--rebuild-history']));
  assert.strictEqual(r2.status, 0, r2.stderr);
  assert.ok(r2.manifest.warnings.some(w => /kept beside it with \.pre-rebuild-2026-11-23 added to its name/.test(w)));
  assert.strictEqual(fs.readFileSync(p.hist + '.pre-rebuild', 'utf8'), old);
  assert.strictEqual(fs.readFileSync(p.hist + '.pre-rebuild-2026-11-23', 'utf8'), old2);
});

test('a rebuild that drops nothing: no warning and no .pre-rebuild copy', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(!r.manifest.warnings.some(w => /^rebuild: /.test(w)));
  assert.ok(fs.readdirSync(path.dirname(p.hist)).every(n => !n.includes('.pre-rebuild')));
});

test('a lossy rebuild on a dry run: the warning, but no copy and nothing written', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  addOrphanDay(p.hist);
  const old = fs.readFileSync(p.hist, 'utf8');
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history', '--dry-run']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /DRY RUN/);
  assert.strictEqual(r.manifest.warnings.filter(w => LOST.test(w)).length, 1);
  assert.ok(fs.readdirSync(path.dirname(p.hist)).every(n => !n.includes('.pre-rebuild')));
  assert.strictEqual(fs.readFileSync(p.hist, 'utf8'), old);
});

test('manifest shape and output row shapes', t => {
  const p = paths(tmp(t));
  scenario(p);
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history']));
  const m = rd(p.out, 'manifest.json');
  assert.deepStrictEqual(Object.keys(m), ['site', 'built', 'report', 'window', 'datasets', 'failedDatasets', 'history', 'warnings']);
  assert.strictEqual(m.site, 'travelthebackroads.com');
  assert.deepStrictEqual(m.window, { from: '2026-11-05', to: '2026-11-12' });
  assert.deepStrictEqual(m.datasets.map(d => d.id), ['days', 'pages', 'referrers', 'browsers', 'os', 'readers', 'window', 'sources', 'missing']);
  for (const d of m.datasets) { assert.strictEqual(d.file, d.id + '.json'); assert.strictEqual(d.rows, rd(p.out, d.file).length); }
  assert.deepStrictEqual(m.failedDatasets, []);
  assert.deepStrictEqual(Object.keys(m.history), ['first', 'last', 'days', 'pruned']);
  assert.deepStrictEqual(m, r.manifest);
  const keys = n => Object.keys(rd(p.out, n)[0]);
  assert.deepStrictEqual(keys('days.json'), ['day', 'visitors']);
  assert.deepStrictEqual(keys('readers.json'), ['day', 'low', 'high', 'source']);
  assert.deepStrictEqual(keys('pages.json'), ['page', 'visitors', 'views']);
  assert.deepStrictEqual(keys('referrers.json'), ['site', 'visitors']);
  assert.deepStrictEqual(keys('browsers.json'), ['name', 'visitors']);
  assert.deepStrictEqual(keys('os.json'), ['name', 'visitors']);
  assert.deepStrictEqual(keys('sources.json'), ['group', 'source', 'visitors']);
  assert.deepStrictEqual(keys('missing.json'), ['path', 'hits', 'kind']);
  assert.deepStrictEqual(rd(p.out, 'window.json'), [{ from: '2026-11-05', to: '2026-11-12', visitorDays: 45 + 66 + 76 + 86 + 96 + 106 + 116 + 126 }]);
  assert.strictEqual(rd(p.out, 'pages.json').length, loadPageList().length);
  // the same row shapes as the hand-made upload set, when it is on this machine (it is not committed)
  const hand = path.join(root, 'analytics', 'data');
  const map = { 'days.json': 'visits-by-day.json', 'pages.json': 'top-pages.json', 'readers.json': 'readers-by-day.json', 'referrers.json': 'referring-sites.json',
    'os.json': 'operating-systems.json', 'missing.json': 'not-found.json', 'browsers.json': 'browsers.json', 'sources.json': 'sources.json', 'window.json': 'window.json' };
  for (const [mine, theirs] of Object.entries(map)) {
    if (!fs.existsSync(path.join(hand, theirs))) continue;
    assert.deepStrictEqual(keys(mine), Object.keys(rd(hand, theirs)[0]), mine);
  }
});

test('browser and system names are cut to family plus major version, and equal rows are added together', t => {
  const p = paths(tmp(t));
  writeSet(p.rep, '2026-11-08', { days: range('2026-11-01', '2026-11-07', () => 10), ping: range('2026-11-02', '2026-11-07', () => 1), appjs: range('2026-11-01', '2026-11-07', () => 1),
    browsers: [['Chrome 120.0.6099', 4], ['Chrome 120.0.1', 3], ['Safari 17.2.1', 2], ['Firefox', 1]], os: [['Windows 10.0', 5], ['Windows 10.1', 2], ['iOS', 1]] });
  const r = run(opts(p, ['--today', '2026-11-09', '--rebuild-history']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(rd(p.out, 'browsers.json'), [{ name: 'Chrome 120', visitors: 7 }, { name: 'Safari 17', visitors: 2 }, { name: 'Firefox', visitors: 1 }]);
  assert.deepStrictEqual(rd(p.out, 'os.json'), [{ name: 'Windows 10', visitors: 7 }, { name: 'iOS', visitors: 1 }]);
});

test('the final check refuses "@", "://", addresses and browser strings', () => {
  for (const bad of ['a@b', 'bob@example.org', 'http://x', 'https://example.org/a', '192.0.2.5', '2001:db8::1', 'fe80:0:0:0:1:2:3:4',
    'Mozilla/5.0 (Windows NT 10.0)', 'AppleWebKit/537', '/var/log/httpd/access.log',
    'a192.168.1.10z.example.com', 'x1.2.3.4_.evil.com']) {                  // an address joined to a letter or "_"
    assert.ok(B.addressLike(bad), bad);
    assert.ok(B.pageLeak('browsers', [{ name: bad, visitors: 1 }], ''), bad);
  }
  for (const ok of ['Chrome 120', 'Windows 10', 'Others', 'Norway: fjords, Oslo, Bergen', 'Safari 17.2.1', 'Chrome 120.0.6099']) assert.ok(!B.pageLeak('browsers', [{ name: ok, visitors: 1 }], ''), ok);
  // host names show only where the page already shows them
  assert.ok(!B.pageLeak('referrers', [{ site: 'www.google.com', visitors: 1 }], ''));
  assert.ok(B.pageLeak('browsers', [{ name: 'www.google.com', visitors: 1 }], ''));
  assert.ok(!B.pageLeak('missing', [{ path: '/sitemap.xml', hits: 1, kind: 'file' }], ''));
});

test('a leaky list is not written and is named in failedDatasets; the other lists still build', t => {
  const p = paths(tmp(t));
  writeSet(p.rep, '2026-11-08', { days: range('2026-11-01', '2026-11-07', () => 10), ping: range('2026-11-02', '2026-11-07', () => 1), appjs: range('2026-11-01', '2026-11-07', () => 1),
    browsers: [['Mozilla/5.0 (Windows NT 10.0)', 4], ['Chrome', 2]], os: [['bob@example.org', 3], ['2001:db8::1', 1]] });
  const r = run(opts(p, ['--today', '2026-11-09', '--rebuild-history']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.manifest.failedDatasets, ['browsers', 'os']);
  assert.ok(!fs.existsSync(path.join(p.out, 'browsers.json')) && !fs.existsSync(path.join(p.out, 'os.json')));
  assert.ok(fs.existsSync(path.join(p.out, 'days.json')) && fs.existsSync(path.join(p.out, 'pages.json')));
  assert.ok(!/bob@|Mozilla|2001/.test(JSON.stringify(r.manifest) + r.stdout));
});

test('leaky text in the history refuses the whole run; nothing in out changes', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const h = JSON.parse(fs.readFileSync(p.hist, 'utf8'));
  h.site = 'bad@example.org';
  fs.writeFileSync(p.hist, JSON.stringify(h));
  const before = fs.readFileSync(path.join(p.out, 'days.json'), 'utf8');
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2) });
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /REFUSED/);
  assert.ok(!/bad@example/.test(r.stderr + r.stdout));
  assert.strictEqual(fs.readFileSync(path.join(p.out, 'days.json'), 'utf8'), before);
  assert.ok(fs.readdirSync(p.out).every(n => !n.endsWith('.part')));
});

test('an address-like file already in the upload folder refuses the run', t => {
  const p = paths(tmp(t));
  scenario(p);
  fs.mkdirSync(p.out, { recursive: true });
  fs.writeFileSync(path.join(p.out, 'stray.json'), JSON.stringify([{ x: 'someone@example.org' }]));
  const r = run(opts(p, ['--today', '2026-11-16', '--rebuild-history']));
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /REFUSED.*stray\.json/);
  assert.ok(!fs.existsSync(p.hist));
});

test('all-or-nothing write: a failure part-way leaves out and history unchanged and no .part files behind', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const snap = () => Object.fromEntries([p.hist, ...fs.readdirSync(p.out).map(n => path.join(p.out, n))].map(f => [f, fs.readFileSync(f, 'utf8')]));
  const before = snap();
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2) });
  fs.mkdirSync(path.join(p.out, 'pages.json.part'));          // a folder where a staging file must go: the write fails
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /could not write/);
  fs.rmdirSync(path.join(p.out, 'pages.json.part'));
  assert.deepStrictEqual(snap(), before);
  assert.ok(!fs.existsSync(p.hist + '.part') && !fs.existsSync(p.hist + '.bak'));
  assert.ok(fs.readdirSync(p.out).every(n => !n.endsWith('.part')));
});

test('a warning is added when the newest report ends on the day it was pulled', t => {
  const p = paths(tmp(t));
  writeSet(p.rep, '2026-11-08', { days: range('2026-11-01', '2026-11-08', () => 10), ping: range('2026-11-02', '2026-11-08', () => 1), appjs: range('2026-11-01', '2026-11-08', () => 1) });
  const r = run(opts(p, ['--today', '2026-11-09', '--rebuild-history']));
  assert.ok(r.manifest.warnings.some(w => /ends on the day it was pulled/.test(w)));
  const q = paths(tmp(t));
  writeSet(q.rep, '2026-11-08', { days: range('2026-11-01', '2026-11-07', () => 10), ping: range('2026-11-02', '2026-11-07', () => 1), appjs: range('2026-11-01', '2026-11-07', () => 1) });
  assert.ok(!run(opts(q, ['--today', '2026-11-09', '--rebuild-history'])).manifest.warnings.some(w => /ends on the day it was pulled/.test(w)));
});

test('bad options are refused, each with its own message; valid options on a real scenario exit 0', t => {
  const p = paths(tmp(t));
  scenario(p);                                   // real reports, so only the option itself can cause a failure
  const bad = (extra, re) => { const r = run(opts(p, extra)); assert.strictEqual(r.status, 1); assert.match(r.stderr, re); };
  bad([], /--today YYYY-MM-DD is required/);
  bad(['--today', '2026-13-40'], /--today YYYY-MM-DD is required/);
  bad(['--today', '2026-11-16', '--nope'], /unknown option --nope/);
  bad(['--today'], /--today needs a value/);
  bad(['--today', '2026-11-16', 'stray'], /unexpected argument: stray/);
  assert.ok(!fs.existsSync(p.hist) && !fs.existsSync(p.out));
  const ok = run(opts(p, ['--today', '2026-11-16', '--rebuild-history']));
  assert.strictEqual(ok.status, 0, ok.stderr);
});

test('a whole panel missing from the newest report is not written as an empty list; it is named in failedDatasets, the rest build', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const before = Object.fromEntries(['browsers', 'os', 'referrers', 'sources', 'missing', 'pages'].map(n => [n, fs.readFileSync(path.join(p.out, n + '.json'), 'utf8')]));
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2),
    drop: ['browsers', 'referring_sites', 'not_found', 'static_requests', 'os'] });   // static_requests: the page pings live there ("requests" stays, empty)
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.manifest.failedDatasets, ['pages', 'referrers', 'browsers', 'os', 'sources', 'missing']);
  for (const n of ['pages', 'browsers', 'os', 'referrers', 'sources', 'missing']) {
    assert.strictEqual(fs.readFileSync(path.join(p.out, n + '.json'), 'utf8'), before[n], n);   // last week's file left alone
    assert.ok(r.manifest.warnings.includes(n + ': not built (the report has no usable list for it)'), n);
  }
  assert.ok(['days', 'readers', 'window'].every(id => r.manifest.datasets.some(d => d.id === id)));
  assert.strictEqual(rd(p.out, 'days.json').find(d => d.day === '2026-11-15').visitors, 200);
});

test('a newest report with no usable day list: days is named in failedDatasets, last week\'s days.json and the history days are left alone', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const daysBefore = fs.readFileSync(path.join(p.out, 'days.json'), 'utf8');
  const sourcesBefore = fs.readFileSync(path.join(p.out, 'sources.json'), 'utf8');
  const histDays = () => JSON.stringify(rd(path.dirname(p.hist), 'hist.json').days);
  const hb = histDays();
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2), drop: ['visitors'] });
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(r.manifest.failedDatasets.includes('days'));
  assert.ok(r.manifest.failedDatasets.includes('sources'));      // its "No source shown" row is built from the visitors panel
  assert.strictEqual(fs.readFileSync(path.join(p.out, 'sources.json'), 'utf8'), sourcesBefore);
  assert.ok(r.manifest.warnings.includes('days: not built (the report has no usable list for it)'));
  assert.strictEqual(fs.readFileSync(path.join(p.out, 'days.json'), 'utf8'), daysBefore);
  assert.strictEqual(histDays(), hb);
  assert.ok(r.manifest.datasets.some(d => d.id === 'pages'));                                  // the rest still build
});

test('a day row with a bad count (a string) is skipped and counted, not fatal: one warning, other days built, that day unchanged', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);
  const histDays = () => rd(path.dirname(p.hist), 'hist.json').days;
  const before = histDays()['2026-11-15'];
  writeSet(p.rep, '2026-11-22', { days: Object.assign(range('2026-11-12', '2026-11-21', () => 200), { '2026-11-15': 'x' }), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2) });
  const r = run(opts(p, ['--today', '2026-11-23']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(r.manifest.warnings.includes('history: 1 day row(s) in the reports had a bad count or date and were skipped; those days are unchanged'));
  assert.strictEqual(r.manifest.warnings.filter(w => /^history: /.test(w)).length, 1);
  assert.deepStrictEqual(histDays()['2026-11-15'], before);            // that day not changed
  assert.strictEqual(histDays()['2026-11-16'].visitors, 200);          // the other days were built
  assert.ok(r.manifest.datasets.some(d => d.id === 'days'));
});

test('a panel that is present but empty is a real empty list; one bad row inside a panel is only a warning', t => {
  const p = paths(tmp(t));
  writeSet(p.rep, '2026-11-08', { days: Object.assign(range('2026-11-01', '2026-11-07', () => 10), { bad: 5 }), start: '2026-11-01', end: '2026-11-07',
    ping: range('2026-11-02', '2026-11-07', () => 1), appjs: range('2026-11-01', '2026-11-07', () => 1), browsers: [] });   // "bad" is not a day
  const r = run(opts(p, ['--today', '2026-11-09', '--rebuild-history']));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.manifest.failedDatasets, []);
  assert.deepStrictEqual(rd(p.out, 'browsers.json'), []);
  assert.ok(r.manifest.warnings.includes('extract: 1 problem(s) with the day list'));
  assert.strictEqual(rd(p.out, 'days.json').length, 7);            // the real days still built
});

test('a weekly run whose newest report is older than the newest kept day gets one fixed warning', t => {
  const p = paths(tmp(t));
  scenario(p);
  assert.strictEqual(run(opts(p, ['--today', '2026-11-16', '--rebuild-history'])).status, 0);   // history ends 2026-11-12
  const rep2 = path.join(path.dirname(p.rep), 'reports2');
  writeSet(rep2, '2026-11-10', { days: range('2026-11-03', '2026-11-09', () => 77), ping: range('2026-11-03', '2026-11-09', () => 1), appjs: range('2026-11-03', '2026-11-09', () => 1) });
  const old = run(['--reports', rep2, '--history', p.hist, '--out', p.out, '--today', '2026-11-16']);
  assert.strictEqual(old.status, 0, old.stderr);
  const text = 'the newest report is older than the newest day already kept; its numbers may replace newer ones on its middle days';
  assert.strictEqual(old.manifest.warnings.filter(w => w === text).length, 1);
  // it is the report's window end that counts, not the pull date: pulled long after, window still behind the kept days
  const rep3 = path.join(path.dirname(p.rep), 'reports3');
  writeSet(rep3, '2026-11-30', { days: range('2026-11-03', '2026-11-09', () => 77), ping: range('2026-11-03', '2026-11-09', () => 1), appjs: range('2026-11-03', '2026-11-09', () => 1) });
  const late = run(['--reports', rep3, '--history', p.hist, '--out', p.out, '--today', '2026-12-01']);
  assert.strictEqual(late.status, 0, late.stderr);
  assert.strictEqual(late.manifest.warnings.filter(w => w === text).length, 1);
  // an ordinary weekly run (newer report) does not get it
  writeSet(p.rep, '2026-11-22', { days: range('2026-11-12', '2026-11-21', () => 200), ping: range('2026-11-12', '2026-11-21', () => 1), appjs: range('2026-11-12', '2026-11-21', () => 2) });
  assert.ok(!run(opts(p, ['--today', '2026-11-23'])).manifest.warnings.includes(text));
});

test('a null seed readers day never overwrites a number, and a set with a missing readers part adds no readers rows, through a full run', t => {
  // The null itself only arrives through seeds (a report set with a missing readers part is skipped for readers).
  // Seeds go in first; a null seed after a number seed leaves the number, then the report sets run.
  const p = paths(tmp(t));
  const seedDir = path.join(path.dirname(p.hist), 'seed');
  fs.mkdirSync(seedDir, { recursive: true });
  fs.writeFileSync(path.join(seedDir, 'a.json'), JSON.stringify([{ day: '2026-10-30', low: 26, high: 26, source: 'backfill' }, { day: '2026-10-31', low: null, high: null, source: 'none' }]));
  fs.writeFileSync(path.join(seedDir, 'b.json'), JSON.stringify([{ day: '2026-10-30', low: null, high: null, source: 'none' }, { day: '2026-10-31', low: 9, high: 9, source: 'backfill' }]));
  scenario(p);
  // a middle set with no readers parts; its days 10-27..10-29 are covered by no other set
  writeSet(p.rep, '2026-11-12', { days: range('2026-10-27', '2026-11-11', () => 55) });
  const r = run(opts(p, ['--today', '2026-11-23', '--rebuild-history', '--seed', seedDir]));
  assert.strictEqual(r.status, 0, r.stderr);
  const readers = Object.fromEntries(rd(p.out, 'readers.json').map(d => [d.day, d]));
  assert.strictEqual(readers['2026-10-30'].low, 26);
  assert.strictEqual(readers['2026-10-31'].low, 9);
  assert.ok(r.manifest.warnings.some(w => /1 older report\(s\) had a missing or unreadable readers/.test(w)));
  const hist = rd(path.dirname(p.hist), 'hist.json');
  assert.ok(Object.values(hist.readers).every(c => c.low !== null));
  for (const d of ['2026-10-27', '2026-10-28', '2026-10-29']) {
    assert.strictEqual(hist.days[d].visitors, 55, d);          // the days list took them
    assert.ok(!(d in hist.readers), d);                         // no readers row was invented for them
  }
});

test('listReportSets reads only the reports folder itself, not subfolders (excluded reports stay out)', t => {
  const d = tmp(t);
  writeSet(d, '2026-11-08', { days: range('2026-11-01', '2026-11-07', () => 10) });
  writeSet(path.join(d, 'excluded'), '2026-11-02', { days: range('2026-10-30', '2026-11-01', () => 10) });
  assert.deepStrictEqual(B.listReportSets(d).map(x => x.date), ['2026-11-08']);
});
