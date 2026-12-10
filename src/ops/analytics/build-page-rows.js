// Turns a weekly log pull into the ready-made lists the private visits page shows (TTBR-10).
// Usage (run from the project folder):
//   node src/ops/analytics/build-page-rows.js --today YYYY-MM-DD [options]
//     --reports <dir>        the pulled reports (default analytics/reports)
//     --history <file>       the saved per-day record (default analytics/state/page-history.json)
//     --out <dir>            where the page lists go (default analytics/upload)
//     --seed <file|folder>   older page data to start the history from (repeatable; only with --rebuild-history).
//                            A file = a list of {day, visitors} rows, a list of {day, low, high, source} rows, or a
//                            history file. A folder = every .json file in it. Seeds go in first, lowest priority.
//     --rebuild-history      build the history from every report set on disk (oldest first) plus the seeds.
//                            Run it once before the first weekly run. The weekly run never passes it.
//     --dry-run              do everything, write nothing (not the history, not --out); print the manifest.
// Writes <out>/<dataset id>.json for: days, pages, referrers, browsers, os, readers, window, sources, missing,
// and <out>/manifest.json.
//
// Rules:
//   - A report set is the three files of one pull date: ttbr-visits-<date>.html (needed), ttbr-readers-<date>.html and
//     ttbr-appjs-<date>.html (optional). The newest date is the newest set. extract.js reads each set (used as a module).
//   - Day merge (days and readers alike). On a report's middle days the newer report wins. A report's first and last
//     day are only partly seen (the log starts mid-day, the pull can run mid-day): on those the larger number is kept.
//     A null never overwrites a number. A day no report ever covered stays missing; nothing is invented. Seeds are
//     the lowest priority (they go in first, so any report beats them on a middle day).
//   - Nothing is pruned: the history keeps every day (manifest history.pruned is always 0).
//   - Totals only. A final check refuses "@", "://", an IPv4 or IPv6 address, a host name (other than a referring site,
//     a source, the site's own name, or a missing file name), a log path or a browser string. A page dataset that
//     fails it is not written (its old file in --out is left alone) and is listed in failedDatasets; the rest still
//     build. A hit in the manifest or the history refuses the whole run (exit 1).
//   - Manifest warnings use fixed wording only. Detail (masked) goes to stderr.
//   - Browsers and operating systems: family plus at most a major version. Rows that become equal are added together.
//   - Loops over reports, seeds and datasets continue past one bad item and report what failed.
//   - Writes are staged to .part files, then renamed. One .bak of the history file.
//   - A rebuild never merges the old history back in. If the old history has days the rebuilt one lacks, a manifest
//     warning gives the count and the old file is copied to <history>.pre-rebuild (or .pre-rebuild-<today>[-n] when
//     that name is taken); the weekly .bak never overwrites it. No copy on a dry run.
// Exit: 0 built . 1 failed (nothing in --out changed, history unchanged; except when a rename fails partway: the
// message then names the files already replaced).
'use strict';
const fs = require('fs');
const path = require('path');
const X = require('./extract.js');

const SITE = 'travelthebackroads.com';
const HISTORY_VERSION = 1;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const VISITS_RE = /^ttbr-visits-(\d{4}-\d{2}-\d{2})\.html$/;
const DATASETS = ['days', 'pages', 'referrers', 'browsers', 'os', 'readers', 'window', 'sources', 'missing'];
const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

class Fail extends Error { constructor(m) { super(m); this.exit = 1; } }

const realDay = d => {
  if (typeof d !== 'string' || !DAY_RE.test(d)) return false;
  const t = new Date(d + 'T00:00:00Z');
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
const isCount = v => Number.isInteger(v) && v >= 0;
const isCell = v => v === null || isCount(v);
const clone = o => JSON.parse(JSON.stringify(o));
const sortKeys = m => { const o = {}; for (const k of Object.keys(m).sort()) o[k] = m[k]; return o; };

// ---------- address-like text check (totals only) ----------
// IPv4: four 1-3 digit parts with no digit right before or after. Letters and "_" around it do not hide it
// (a "\b" edge would let "a192.168.1.10z" or "x1.2.3.4_" through).
const IPV4 = /(?<![0-9])\d{1,3}(?:\.\d{1,3}){3}(?![0-9])/;
const ADDRESS_RES = [
  IPV4,                                                                         // IPv4
  /(?:^|[^0-9A-Za-z])(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{0,4}(?![0-9A-Za-z])/i,   // IPv6
  /::/,                                                                         // IPv6 shorthand
  /@/,                                                                          // an e-mail address
  /:\/\//,                                                                      // a full link
  /\b(?:Mozilla|AppleWebKit|Gecko|Trident|Chrome|Safari|Firefox|Edg|OPR|Opera|curl|Wget|okhttp|python-requests)\/\d/i,
  /\bMozilla\//i, /\bAppleWebKit\//i, /\blike Gecko\b/i,
  /\((?:Windows NT|X11|Macintosh|iPhone|iPad|Linux; Android|compatible;)/i,    // browser strings
  /(?:^|[\s'"(\/\\])(?:var[\/\\]log|logs?[\/\\])/i, /\.log(?![A-Za-z0-9])/i, /\b(?:access|error)[_-]?log\b/i, // log paths
];
function addressLike(v) {
  if (typeof v === 'string') return ADDRESS_RES.some(r => r.test(v));
  if (Array.isArray(v)) return v.some(addressLike);
  if (v && typeof v === 'object') return Object.keys(v).some(k => addressLike(k) || addressLike(v[k]));
  return false;
}
// Host-name-looking text. File names (days.json, favicon.ico) are plain names, not hosts.
const HOST_RE = /(?:^|[^A-Za-z0-9-])((?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+([A-Za-z]{2,24}))(?![A-Za-z0-9-])/g;
const FILE_EXT = new Set(['json', 'html', 'htm', 'js', 'txt', 'md', 'css', 'part', 'bak', 'xml', 'ico', 'png', 'jpg', 'jpeg',
  'webp', 'gif', 'svg', 'webmanifest', 'woff', 'woff2']);
const hostLike = s => { for (const m of String(s).matchAll(HOST_RE)) if (!FILE_EXT.has(m[2].toLowerCase())) return true; return false; };
// Where the page already shows a host-like name, or free text of the site's own: dataset id -> the key that may hold it.
const HOST_OK = { referrers: 'site', sources: 'source', missing: 'path', pages: 'page' };
function pageLeak(fileId, v, key) {
  if (typeof v === 'string') {
    if (addressLike(v)) return true;
    const hostOk = (key === 'site' && v === SITE) || HOST_OK[fileId] === key;
    return hostOk ? false : hostLike(v);
  }
  if (Array.isArray(v)) return v.some(x => pageLeak(fileId, x, key));
  if (v && typeof v === 'object') return Object.keys(v).some(k => addressLike(k) || hostLike(k) || pageLeak(fileId, v[k], k));
  return false;
}
// Anything echoed from outside (an error text) is cut short and masked (addresses and file paths).
const safe = s => String(s).split('\n')[0].slice(0, 160).replace(new RegExp(IPV4.source, 'g'), '[address]')
  .replace(/[A-Za-z]:[\\/][^\s'"]*/g, '[path]').replace(/(?<=^|[\s'"(])\/(?:[\w.-]+\/)+[\w.-]*/g, '[path]');
const mask = s => safe(s).replace(/"[^"]*"?/g, '"[text]"').replace(/'[^']*'?/g, "'[text]'")
  .replace(HOST_RE, (m, h, tld) => (FILE_EXT.has(tld.toLowerCase()) ? m : m.replace(h, '[host]')));
const detail = (what, s) => console.error('detail (' + what + '): ' + mask(s));

// ---------- history file ----------
const emptyHistory = () => ({ version: HISTORY_VERSION, site: SITE, days: {}, readers: {} });
const readerCell = c => c && typeof c === 'object' && isCell(c.low) && isCell(c.high) && /^[a-z]{1,12}$/.test(String(c.source));
function validateHistory(h) {
  if (!h || typeof h !== 'object' || Array.isArray(h)) throw new Fail('history is not an object');
  if (h.version !== HISTORY_VERSION) throw new Fail('history version is ' + JSON.stringify(h.version) + ', expected ' + HISTORY_VERSION);
  for (const k of ['days', 'readers']) {
    if (!h[k] || typeof h[k] !== 'object' || Array.isArray(h[k])) throw new Fail('history has no ' + k + ' object');
  }
  for (const [d, c] of Object.entries(h.days)) {
    if (!realDay(d)) throw new Fail('history has a bad day: ' + JSON.stringify(safe(d)));
    if (!c || typeof c !== 'object' || !isCell(c.visitors)) throw new Fail('history day ' + d + ' has a bad count');
    delete c.partial;                                              // an old file may carry a "partial" flag; it is ignored
  }
  for (const [d, c] of Object.entries(h.readers)) {
    if (!realDay(d)) throw new Fail('history has a bad readers day: ' + JSON.stringify(safe(d)));
    if (!readerCell(c)) throw new Fail('history readers day ' + d + ' has a bad count');
    delete c.partial;
  }
  return h;
}
function readHistory(file) {
  let h;
  try { h = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Fail('history file does not read: ' + safe(e.message)); }
  return validateHistory(h);
}

// ---------- day merge (pure) ----------
// One merge for both series. cells: {visitors} for days, {low, high, source} for readers.
const SERIES = {
  days: {
    valid: r => isCell(r.visitors),
    isNull: c => c.visitors === null,
    larger: (o, n) => ({ visitors: Math.max(o.visitors, n.visitors) }),
    cell: r => ({ visitors: r.visitors }),
    bare: c => ({ visitors: c.visitors }),
  },
  readers: {
    valid: r => readerCell(r),
    isNull: c => c.low === null || c.high === null,
    larger: (o, n) => ({ low: Math.max(o.low, n.low), high: Math.max(o.high, n.high), source: n.source }),
    cell: r => ({ low: r.low, high: r.high, source: r.source }),
    bare: c => ({ low: c.low, high: c.high, source: c.source }),
  },
};
// rows = [{day, ...}]; win = {start, end} (the report's log window). Value rules, in one place:
//   - a report's middle days: the newer value wins;
//   - a report's first and last day (only partly seen), and any row outside its window: the larger value is kept;
//   - a null never overwrites a number; a number replaces a null;
//   - a day no report covered is never added. A bad row is skipped; the number skipped is returned.
function mergeSeries(kind, map, rows, win) {
  const S = SERIES[kind];
  const next = clone(map);
  let skipped = 0;
  for (const r of rows.slice().sort((a, b) => String(a.day).localeCompare(String(b.day)))) {
    if (!r || !realDay(r.day) || !S.valid(r)) { skipped++; continue; }
    const d = r.day;
    const nv = S.cell(r);
    const edge = d <= win.start || d >= win.end;
    const old = next[d];
    if (!old) { next[d] = S.bare(nv); continue; }
    if (S.isNull(nv)) next[d] = S.bare(old);
    else if (S.isNull(old)) next[d] = S.bare(nv);
    else next[d] = edge ? S.larger(old, nv) : S.bare(nv);
  }
  return { map: sortKeys(next), skipped };
}
// tally (optional) = {skipped: n}; the rows skipped are added to it so the caller can warn once.
const mergeWith = (kind, hist, rows, win, tally) => {
  const m = mergeSeries(kind, hist[kind], rows, win);
  if (tally) tally.skipped += m.skipped;
  return validateHistory(Object.assign(clone(hist), { [kind]: m.map }));
};
const mergeDays = (hist, rows, win, tally) => mergeWith('days', hist, rows, win, tally);
const mergeReaders = (hist, rows, win, tally) => mergeWith('readers', hist, rows, win, tally);

// ---------- seeds ----------
// A seed is told apart by its rows: {day, visitors} = days, {day, low, high, source} = readers.
// A bad file or row is skipped and counted; nothing aborts.
function loadSeed(spec, out, counts) {
  let st;
  try { st = fs.statSync(spec); } catch (e) { counts.badFiles++; return; }
  let files = [spec];
  if (st.isDirectory()) {
    try { files = fs.readdirSync(spec).filter(n => n.toLowerCase().endsWith('.json')).sort().map(n => path.join(spec, n)); }
    catch (e) { counts.badFiles++; return; }
  }
  for (const file of files) {
    let j;
    try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { counts.badFiles++; detail('seed file', e && e.message); continue; }
    let rows;
    if (Array.isArray(j)) rows = j;
    else if (j && typeof j === 'object' && j.days && typeof j.days === 'object' && !Array.isArray(j.days)) {
      rows = Object.entries(j.days).map(([day, c]) => ({ day, visitors: c && c.visitors }))
        .concat(Object.entries(j.readers && typeof j.readers === 'object' ? j.readers : {})
          .map(([day, c]) => ({ day, low: c && c.low, high: c && c.high, source: c && c.source })));
    } else { counts.badFiles++; continue; }
    for (const r of rows) {
      if (r && realDay(r.day) && 'visitors' in r && isCell(r.visitors)) out.days.push({ day: r.day, visitors: r.visitors });
      else if (r && realDay(r.day) && 'low' in r && readerCell(r)) out.readers.push({ day: r.day, low: r.low, high: r.high, source: r.source });
      else counts.badRows++;
    }
  }
}
// Seeds go into an empty history before any report, so they are the lowest priority.
function applySeeds(hist, seeds) {
  for (const r of seeds.days) {
    if (r.visitors === null && hist.days[r.day]) continue;
    hist.days[r.day] = { visitors: r.visitors };
  }
  for (const r of seeds.readers) {
    if ((r.low === null || r.high === null) && hist.readers[r.day]) continue;
    hist.readers[r.day] = { low: r.low, high: r.high, source: r.source };
  }
  hist.days = sortKeys(hist.days);
  hist.readers = sortKeys(hist.readers);
}

// ---------- reports ----------
// A report set = the three files of one pull date. Oldest first.
function listReportSets(dir) {
  let names;
  try { names = fs.readdirSync(dir); } catch (e) { throw new Fail('reports folder does not read: ' + safe(dir)); }
  const sets = [];
  for (const n of names) {
    const m = VISITS_RE.exec(n);
    if (!m || !realDay(m[1])) continue;
    const sib = kind => { const f = path.join(dir, 'ttbr-' + kind + '-' + m[1] + '.html'); return fs.existsSync(f) ? f : null; };
    sets.push({ date: m[1], base: n.replace(/\.html$/, ''), visits: path.join(dir, n), readers: sib('readers'), appjs: sib('appjs') });
  }
  return sets.sort((a, b) => a.date.localeCompare(b.date));
}

// The report's own date text: "26/Nov/2026" (GoAccess) or "20261126".
function isoOf(t) {
  t = String(t || '');
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(t);
  if (m) return realDay(m[1] + '-' + m[2] + '-' + m[3]) ? m[1] + '-' + m[2] + '-' + m[3] : null;
  m = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{4})$/.exec(t);
  if (!m || !MONTHS[m[2][0].toUpperCase() + m[2].slice(1).toLowerCase()]) return null;
  const iso = m[3] + '-' + String(MONTHS[m[2][0].toUpperCase() + m[2].slice(1).toLowerCase()]).padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return realDay(iso) ? iso : null;
}

// Reads one report set with extract.js. Throws Fail when the main report does not read.
function readSet(set) {
  let main;
  try { main = X.parseJsonData(fs.readFileSync(set.visits, 'utf8')); }
  catch (e) { detail('report ' + set.base, e && e.message); throw new Fail('report ' + set.base + ' does not read'); }
  const extra = [];
  const optional = (file, kind) => {
    if (!file) { extra.push(kind + ' report could not be read'); return null; }
    let j;
    try { j = X.parseJsonData(fs.readFileSync(file, 'utf8')); }
    catch (e) { extra.push(kind + ' report could not be read'); return null; }
    // A file that reads but has no day list would make every ping day count as 0; treat it as a missing part.
    if (!(j && j.visitors && Array.isArray(j.visitors.data))) extra.push(kind + ' report has no usable day list');
    return j;
  };
  const readers = optional(set.readers, 'readers');
  const appjs = optional(set.appjs, 'appjs');
  let r;
  try { r = X.extract(main, { readers, appjs }); }
  catch (e) { detail('report ' + set.base, e && e.message); throw new Fail('report ' + set.base + ' does not read'); }
  r.summary.failures.push(...extra);
  const failures = r.summary.failures.map(String);
  let start = isoOf(r.summary.start), end = isoOf(r.summary.end);
  let guessed = false;
  if (!start || !end) {
    guessed = true;
    const w = r.summary.window;
    start = w ? w.from : null; end = w ? w.to : null;
  }
  const win = start && end ? { start, end } : null;
  // A whole panel missing or unreadable is not the same as a panel with no rows (that is a real, empty list).
  const usable = k => !!(main && main[k] && Array.isArray(main[k].data));
  const panelsBad = new Set();
  if (!usable('visitors')) { panelsBad.add('days'); panelsBad.add('sources'); }   // no day list: last week's days.json stays, nothing is merged; "No source shown" = visitor days minus referred, so sources is not built either
  if (!usable('static_requests')) panelsBad.add('pages');          // the page pings are .gif files, filed under static_requests
  if (!usable('referring_sites')) { panelsBad.add('referrers'); panelsBad.add('sources'); }
  if (!usable('browsers')) panelsBad.add('browsers');
  if (!usable('os')) panelsBad.add('os');
  if (!usable('not_found')) panelsBad.add('missing');
  const readersBad = r.summary.readers === null || failures.some(f => /^(readers|appjs) /.test(f));
  return { set, r, win, guessed, failures, readersBad, panelsBad };
}

// Each extract problem is counted under a fixed label.
const EXTRACT_LABELS = [
  [/^visitors: /, 'the day list'], [/^static_requests: |^requests: /, 'the page list'], [/^page list /, 'the site page list'],
  [/^referring_sites: /, 'the referring sites'], [/^not_found: /, 'the missing files'], [/^browsers: /, 'the browsers'],
  [/^os: /, 'the operating systems'], [/^readers report /, 'the readers report'], [/^appjs report /, 'the app.js report'],
];
function extractWarnings(failures) {
  const counts = new Map();
  for (const f of failures) {
    const hit = EXTRACT_LABELS.find(([re]) => re.test(f));
    const label = hit ? hit[1] : 'another part of the report';
    counts.set(label, (counts.get(label) || 0) + 1);
    detail('extract, ' + label, f);
  }
  return [...counts].map(([label, n]) => 'extract: ' + n + ' problem(s) with ' + label);
}

// ---------- datasets ----------
// Family plus at most a major version: "Chrome 120.0.6099" -> "Chrome 120". A name that already looks like a
// browser string, a link or an address is left untouched, so the final check still sees it and refuses it.
const familyOnly = name => ADDRESS_RES.slice(1).some(r => r.test(String(name))) ? String(name) : String(name)
  .replace(/(?<=[A-Za-z)][\s\/])v?(\d+)(?:[._]\d+)+/g, '$1')
  .replace(/([A-Za-z])\/(?=\d)/g, '$1 ').replace(/\s+/g, ' ').trim();
function mergeNamed(rows) {
  const sum = new Map();
  rows.forEach((r, i) => {
    const name = familyOnly(r.name);
    const cur = sum.get(name);
    if (cur) cur.visitors += r.visitors; else sum.set(name, Object.assign({}, r, { name, _i: i }));
  });
  return [...sum.values()].sort((a, b) => b.visitors - a.visitors || a._i - b._i).map(r => { delete r._i; return r; });
}

const NOT_BUILT = {
  days: 'the history did not turn into a day list', pages: 'the page list is not as expected', referrers: 'the extract list is not as expected',
  browsers: 'the extract list is not as expected', os: 'the extract list is not as expected',
  readers: 'the readers report or the app.js report was missing or unreadable', window: 'the report has no day window',
  sources: 'the extract list is not as expected', missing: 'the extract list is not as expected',
};
function buildDatasets(ex, hist, warnings) {
  const s = ex.r;
  const listOf = (rows, shape, what) => { if (!Array.isArray(rows) || !rows.every(shape)) throw new Error(what + ' is not the expected list'); return rows; };
  const named = x => x && typeof x.name === 'string' && isCount(x.visitors);
  const builders = {
    days: () => Object.keys(hist.days).sort().map(day => ({ day, visitors: hist.days[day].visitors })),
    pages: () => listOf(s.pages, x => x && typeof x.page === 'string' && isCount(x.visitors) && isCount(x.views), 'pages'),
    referrers: () => listOf(s.referrers, x => x && typeof x.site === 'string' && isCount(x.visitors), 'referrers'),
    browsers: () => mergeNamed(listOf(s.browsers, named, 'browsers')),
    os: () => mergeNamed(listOf(s.os, named, 'os')),
    readers: () => {
      if (ex.readersBad) throw new Error('readers part missing');
      return Object.keys(hist.readers).sort().map(day => {
        const c = hist.readers[day];
        return { day, low: c.low, high: c.high, source: c.low === null || c.high === null ? 'none' : c.source };
      });
    },
    window: () => {
      const w = s.summary.window;
      if (!w || !realDay(w.from) || !realDay(w.to) || !isCount(s.summary.visitorDays)) throw new Error('no window');
      return [{ from: w.from, to: w.to, visitorDays: s.summary.visitorDays }];
    },
    sources: () => listOf(s.sources, x => x && typeof x.group === 'string' && typeof x.source === 'string' && isCount(x.visitors), 'sources'),
    missing: () => listOf(s.notFound, x => x && typeof x.path === 'string' && isCount(x.hits) && typeof x.kind === 'string', 'missing'),
  };
  const built = {}, failed = [];
  for (const id of DATASETS) {
    try {
      if (ex.panelsBad.has(id)) throw new Error('panel missing');
      built[id] = builders[id]();
    } catch (e) {
      failed.push(id);
      warnings.push(id + ': not built (' + (ex.panelsBad.has(id) ? 'the report has no usable list for it' : NOT_BUILT[id]) + ')');          // fixed text only, never the error's own words
      detail(id, e && e.message);
    }
  }
  return { built, failed };
}

// ---------- args ----------
function parseArgs(argv) {
  const a = { seeds: [] };
  const valued = new Set(['today', 'reports', 'history', 'out', 'seed']);
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z-]+)$/.exec(argv[i]);
    if (!m) throw new Fail('unexpected argument: ' + safe(argv[i]));
    const k = m[1];
    if (k === 'rebuild-history') a.rebuild = true;
    else if (k === 'dry-run') a.dry = true;
    else if (valued.has(k)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new Fail('--' + k + ' needs a value');
      if (k === 'seed') a.seeds.push(argv[++i]); else a[k] = argv[++i];
    } else throw new Fail('unknown option --' + k);
  }
  if (!realDay(a.today)) throw new Fail('--today YYYY-MM-DD is required');
  return a;
}

// The name for the kept pre-rebuild copy: ".pre-rebuild", or, when that is taken, ".pre-rebuild-<today>" and then
// ".pre-rebuild-<today>-2", "-3", ... An existing copy is never overwritten.
function preRebuildSuffix(historyFile, today) {
  if (!fs.existsSync(historyFile + '.pre-rebuild')) return '.pre-rebuild';
  let s = '.pre-rebuild-' + today;
  for (let n = 2; fs.existsSync(historyFile + s); n++) s = '.pre-rebuild-' + today + '-' + n;
  return s;
}

// ---------- staged writes ----------
function stageAll(files) {
  const staged = [];
  try {
    for (const [file, text] of files) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.part', text);
      staged.push(file);
    }
  } catch (e) {
    for (const [f] of files) { try { fs.rmSync(f + '.part', { force: true }); } catch (e2) { /* nothing to clean */ } }
    throw new Fail('could not write: ' + safe(e.message));
  }
  return staged;
}

function main(argv) {
  const a = parseArgs(argv);
  const cwd = process.cwd();
  const reportsDir = path.resolve(cwd, a.reports || path.join('analytics', 'reports'));
  const historyFile = path.resolve(cwd, a.history || path.join('analytics', 'state', 'page-history.json'));
  const outDir = path.resolve(cwd, a.out || path.join('analytics', 'upload'));
  const warnings = [];

  const sets = listReportSets(reportsDir);
  if (!sets.length) throw new Fail('no report found in ' + safe(reportsDir));
  const newest = sets[sets.length - 1];

  // history
  let hist, prior = null, rejected = false;
  if (a.rebuild) {
    hist = emptyHistory();
    const seeds = { days: [], readers: [] }, counts = { badFiles: 0, badRows: 0 };
    for (const s of a.seeds) loadSeed(s, seeds, counts);
    if (counts.badFiles || counts.badRows) warnings.push('seed: ' + counts.badFiles + ' file(s) and ' + counts.badRows + ' row(s) did not read and were skipped');
    applySeeds(hist, seeds);
    if (fs.existsSync(historyFile)) {
      try { prior = readHistory(historyFile); } catch (e) {
        rejected = true;
        warnings.push('the old history file did not check out; it is replaced, a copy is kept beside it with .rejected added to its name (not on a dry run)');
        detail('old history', e && e.message);
      }
    }
  } else {
    if (a.seeds.length) warnings.push('--seed is only used with --rebuild-history; ignored');
    if (!fs.existsSync(historyFile)) throw new Fail('history not seeded: ' + safe(historyFile) + ' does not exist. Run once with --rebuild-history.');
    hist = readHistory(historyFile);
  }

  const keptLast = Object.keys(hist.days).sort().pop() || '';
  let newestEx = null;
  const tally = { skipped: 0 };
  let olderSkipped = 0, olderNoReaders = 0, olderPullDay = 0, olderGuessed = 0;
  for (const set of (a.rebuild ? sets : [newest])) {
    const isNewest = set === newest;
    let ex;
    try {
      ex = readSet(set);
      if (!ex.win) throw new Fail('report ' + set.base + ' has no days');
      if (!a.rebuild && isNewest && keptLast && ex.win.end < keptLast) {
        warnings.push('the newest report is older than the newest day already kept; its numbers may replace newer ones on its middle days');
      }
      let next = mergeDays(hist, ex.r.days, ex.win, tally);
      if (!ex.readersBad) next = mergeReaders(next, ex.r.readersByDay, ex.win, tally);
      hist = next;
    } catch (e) {
      if (isNewest) throw e;                                                // the newest report must read
      olderSkipped++;                                                       // loop rule: carry on with the rest
      warnings.push('skipped an older report: ' + set.base + ' (it does not read)');
      detail('skipped report', e && e.message);
      continue;
    }
    if (ex.win.end === set.date) { if (isNewest) warnings.push(set.base + ': the report ends on the day it was pulled; that last day is only partly counted'); else olderPullDay++; }
    if (ex.guessed) { if (isNewest) warnings.push(set.base + ': log window not found in the report; the first and last day of its day list are treated as partial'); else olderGuessed++; }
    if (isNewest) { newestEx = ex; warnings.push(...extractWarnings(ex.failures)); }
    else if (ex.readersBad) olderNoReaders++;
  }
  if (tally.skipped) warnings.push('history: ' + tally.skipped + ' day row(s) in the reports had a bad count or date and were skipped; those days are unchanged');
  if (olderPullDay) warnings.push(olderPullDay + ' older report(s) end on the day they were pulled; that last day was treated as partly counted');
  if (olderGuessed) warnings.push(olderGuessed + ' older report(s) had no log window; their first and last days were treated as partial');
  if (olderNoReaders) warnings.push(olderNoReaders + ' older report(s) had a missing or unreadable readers or app.js part; their readers rows were not used');
  // A rebuild starts from the seeds and the reports on disk only. Days the old history has that the rebuilt one lacks
  // are not merged back in; they are counted, and the old file is kept as a copy the weekly .bak never overwrites.
  let preRebuild = null;
  if (a.rebuild && prior) {
    const lost = k => Object.keys(prior[k]).filter(d => !(d in hist[k])).length;
    const lostDays = lost('days'), lostReaders = lost('readers');
    if (lostDays || lostReaders) {
      preRebuild = preRebuildSuffix(historyFile, a.today);
      warnings.push('rebuild: ' + lostDays + ' day(s) and ' + lostReaders + ' readers day(s) in the old history are not in the rebuilt one; '
        + 'the old history is kept beside it with ' + preRebuild + ' added to its name (not on a dry run)');
    }
  }
  const dsets = buildDatasets(newestEx, hist, warnings);

  // final self-check, part 1 (loop rule): a page dataset with leaky text is not written; the others still are.
  const failedSet = new Set(dsets.failed);
  for (const id of DATASETS) {
    if (!(id in dsets.built) || !pageLeak(id, clone(dsets.built[id]), '')) continue;
    delete dsets.built[id];
    failedSet.add(id);
    warnings.push(id + ': not built (refused by the page check: address-like text)');
  }
  const failedDatasets = DATASETS.filter(id => failedSet.has(id));

  const dayKeys = Object.keys(hist.days).sort();
  const w = newestEx.r.summary.window;
  const manifest = { site: SITE, built: a.today, report: newest.date, window: { from: w ? w.from : '', to: w ? w.to : '' },
    datasets: DATASETS.filter(id => id in dsets.built).map(id => ({ id, file: id + '.json', rows: dsets.built[id].length })),
    failedDatasets, history: { first: dayKeys[0] || '', last: dayKeys[dayKeys.length - 1] || '', days: dayKeys.length, pruned: 0 }, warnings };

  // final self-check, part 2: nothing leaky in the history file or the manifest, and nothing address-like already
  // sitting in the upload folder. Any hit refuses the whole run. Names only in the refusal, never the text found.
  const files = [[historyFile, JSON.stringify(hist, null, 1) + '\n']];
  for (const id of DATASETS) if (id in dsets.built) files.push([path.join(outDir, id + '.json'), JSON.stringify(dsets.built[id])]);
  files.push([path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n']);
  const bad = [];
  for (const [f, text] of files.filter(([f]) => f === historyFile || path.basename(f) === 'manifest.json')) {
    if (pageLeak(path.basename(f).replace(/\.json$/, ''), JSON.parse(text), '')) bad.push(path.basename(f));
  }
  const replaced = new Set(files.map(f => path.basename(f[0])));
  if (fs.existsSync(outDir)) {
    for (const n of fs.readdirSync(outDir)) {
      if (!n.endsWith('.json') || replaced.has(n)) continue;
      try { if (addressLike(JSON.parse(fs.readFileSync(path.join(outDir, n), 'utf8')))) bad.push(n); } catch (e) { bad.push(n + ' (does not read)'); }
    }
  }
  if (bad.length) throw new Fail('REFUSED: address-like text found in ' + bad.join(', ') + '. Nothing was written.');

  if (a.dry) {
    console.log('DRY RUN: nothing written.');
    console.log(JSON.stringify(manifest));
    return 0;
  }
  const staged = stageAll(files);
  const replacedNow = [];
  try {
    if (preRebuild) fs.copyFileSync(historyFile, historyFile + preRebuild, fs.constants.COPYFILE_EXCL);   // never overwrites an older copy
    if (fs.existsSync(historyFile) && (!a.rebuild || prior)) fs.copyFileSync(historyFile, historyFile + '.bak');
    else if (rejected && fs.existsSync(historyFile)) fs.copyFileSync(historyFile, historyFile + '.rejected');
    for (const f of staged) { fs.renameSync(f + '.part', f); replacedNow.push(path.basename(f)); }
  } catch (e) {
    for (const f of staged) { try { fs.rmSync(f + '.part', { force: true }); } catch (e2) { /* nothing to clean */ } }
    detail('write', e && e.message);
    throw new Fail('could not finish writing (' + ((e && e.code) || 'error') + '). ' + (replacedNow.length
      ? 'Already replaced: ' + replacedNow.join(', ') + '. Every other file is as it was.'
      : 'Nothing was replaced.'));
  }
  console.log(JSON.stringify(manifest));
  return 0;
}

function run(argv) {
  try { return main(argv); } catch (e) {
    if (e instanceof Fail) { console.error('FAILED: ' + e.message); return e.exit; }
    console.error('FAILED: ' + safe(e && e.message)); return 1;
  }
}

module.exports = { mergeDays, mergeReaders, validateHistory, addressLike, pageLeak, mergeNamed, listReportSets, isoOf, run };
if (require.main === module) process.exitCode = run(process.argv.slice(2));
