const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'src', 'ops', 'analytics');
const wrapper = fs.readFileSync(path.join(dir, 'pull-report-weekly.sh'), 'utf8');

test('the weekly wrapper refuses arguments, then runs pull-report.sh with --to-midnight and nothing else, and holds no server details', () => {
  const code = wrapper.split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#'));
  assert.strictEqual(code.length, 2);
  assert.match(code[0], /^\[ "\$#" -eq 0 \] \|\| \{ echo "usage: [^"]*" >&2; exit 2; \}$/);
  assert.match(code[1], /^exec bash "\$\(dirname "\$\{BASH_SOURCE\[0\]\}"\)\/pull-report\.sh" --to-midnight$/);
  for (const line of code) assert.ok(!/ssh|webbox|TTBR_SSH|\.pem|\bkey\b|\d{1,3}(\.\d{1,3}){3}|@/i.test(line), line);
});

test('the weekly wrapper has no carriage return (a CRLF checkout would break the switch)', () => {
  assert.ok(!wrapper.includes('\r'));
});

test('run for real against a stub pull script, the wrapper passes exactly --to-midnight', t => {
  const bash = spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8' });
  if (bash.error || bash.status !== 0) { t.skip('bash is not available here'); return; }
  const base = path.join(root, 'analytics', 'test-tmp');
  fs.mkdirSync(base, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(base, 'ttbr-wrapper-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.writeFileSync(path.join(tmp, 'pull-report-weekly.sh'), wrapper.replace(/\r\n/g, '\n'));
  fs.writeFileSync(path.join(tmp, 'pull-report.sh'), '#!/usr/bin/env bash\necho "ARGS:$#:$*"\n');   // stub: no server contact
  const r = spawnSync('bash', ['pull-report-weekly.sh'], { cwd: tmp, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout.trim(), 'ARGS:1:--to-midnight');
});

test('given any argument (e.g. --dry-run), the wrapper prints usage, exits 2 and never calls the pull script', t => {
  const bash = spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8' });
  if (bash.error || bash.status !== 0) { t.skip('bash is not available here'); return; }
  const base = path.join(root, 'analytics', 'test-tmp');
  fs.mkdirSync(base, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(base, 'ttbr-wrapper-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const marker = path.join(tmp, 'stub-was-called');
  fs.writeFileSync(path.join(tmp, 'pull-report-weekly.sh'), wrapper.replace(/\r\n/g, '\n'));
  // stub: no server contact; leaves a marker file if it is ever run
  fs.writeFileSync(path.join(tmp, 'pull-report.sh'), '#!/usr/bin/env bash\ntouch "$(dirname "${BASH_SOURCE[0]}")/stub-was-called"\necho "STUB-CALLED:$*"\n');
  for (const args of [['--dry-run'], ['--to-midnight'], ['']]) {
    const r = spawnSync('bash', ['pull-report-weekly.sh', ...args], { cwd: tmp, encoding: 'utf8' });
    assert.strictEqual(r.status, 2, `args ${JSON.stringify(args)}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /^usage: pull-report-weekly\.sh /);
    assert.strictEqual(r.stderr.trim().split('\n').length, 1);
    assert.ok(!r.stdout.includes('STUB-CALLED'), r.stdout);
    assert.ok(!fs.existsSync(marker), 'the pull script stub was run');
  }
});
