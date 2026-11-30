// Runs the test files one after another (each in its own process), on any OS.
// Usage: node tests/run.js unit | integration | all
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Load .env if dotenv is installed (the unit tests do not need it).
await import('dotenv/config').catch(() => {});

const here = path.dirname(fileURLToPath(import.meta.url));
const suite = process.argv[2] ?? 'all';

const listFiles = (folder) =>
  readdirSync(path.join(here, folder))
    .filter((name) => name.endsWith('.test.js'))
    .sort()
    .map((name) => path.join(here, folder, name));

const folders = suite === 'all' ? ['unit', 'integration'] : [suite];
if (!folders.every((f) => ['unit', 'integration'].includes(f))) {
  console.error('Usage: node tests/run.js unit | integration | all');
  process.exit(1);
}

if (folders.includes('integration') && !process.env.MONGODB_URI_TEST) {
  console.error(
    'MONGODB_URI_TEST is not set.\n' +
      'Integration tests need a SEPARATE MongoDB database whose name contains "test", for example:\n' +
      '  MONGODB_URI_TEST=mongodb://127.0.0.1:27017/campusspace_test\n' +
      'The suite ERASES that database. Add the line to .env, or run only the unit tests with: npm run test:unit'
  );
  process.exit(1);
}

let failed = 0;
for (const folder of folders) {
  for (const file of listFiles(folder)) {
    console.log(`\n=== ${path.relative(path.join(here, '..'), file)} ===`);
    const result = spawnSync(process.execPath, ['--test', file], {
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'test' },
    });
    if (result.status !== 0) failed += 1;
  }
}

console.log(failed === 0 ? '\nAll test files passed.' : `\n${failed} test file(s) FAILED.`);
process.exit(failed === 0 ? 0 : 1);
