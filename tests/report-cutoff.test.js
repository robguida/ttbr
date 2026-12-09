const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'src', 'ops', 'analytics', 'pull-report.sh'), 'utf8');
const fmt = /^CUTOFF_FMT='\+(.*)'$/m.exec(script)[1];
assert.strictEqual(fmt, '%d/%b/%Y');

// Same needle the box builds: "[DD/Mon/YYYY:" from the box date (C locale month names).
const needle = (d) => {
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  return `[${String(d.getDate()).padStart(2, '0')}/${mon}/${d.getFullYear()}:`;
};
const line = (day, ip) => `${ip} - - [${day}:10:00:00 +0000] "GET / HTTP/1.1" 200 512 "-" "Mozilla/5.0"`;
const log = [
  line('02/Nov/2026', '192.0.2.10'),
  line('02/Nov/2026', '192.0.2.11'),
  line('01/Nov/2026', '198.51.100.7'),
  line('31/Oct/2026', '198.51.100.8'),
];
const cut = (day) => log.filter((l) => !l.includes(needle(day)));

test('cutoff needle drops the given day and keeps the others', () => {
  const kept = cut(new Date(2026, 10, 2));
  assert.strictEqual(needle(new Date(2026, 10, 2)), '[02/Nov/2026:');
  assert.strictEqual(kept.length, 2);
  assert.ok(kept.every((l) => !l.includes('[02/Nov/2026:')));
  assert.ok(kept.some((l) => l.includes('[01/Nov/2026:')) && kept.some((l) => l.includes('[31/Oct/2026:')));
});

test('cutoff is off by default and only added with --to-midnight', () => {
  assert.ok(/^CUT=0$/m.test(script));
  assert.ok(/--to-midnight\) CUT=1/.test(script));
  assert.ok(/^CUT_STAGE=''$/m.test(script));
  assert.ok(/if \[ "\$CUT" = 1 \]; then\r?\n\s+CUT_STAGE=/.test(script));
  assert.ok(script.includes("access.log'${CUT_STAGE} \\"));
});
