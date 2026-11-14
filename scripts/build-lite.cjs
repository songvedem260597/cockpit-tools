const { spawnSync } = require('node:child_process');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const childEnv = {
  ...process.env,
  CARGO_TARGET_DIR: path.join(repoRoot, 'target-lite'),
  COCKPIT_LITE_BUILD: '1',
};

// Tauri CLI treats CI as the boolean value for --ci. Some shells expose CI=1,
// which newer Tauri releases reject because they require true/false.
if (childEnv.CI === '1') childEnv.CI = 'true';

const result = spawnSync(
  process.execPath,
  [
    path.join(repoRoot, 'scripts', 'tauri.cjs'),
    'build',
    '--config',
    'src-tauri/tauri.lite.conf.json',
    '--bundles',
    'nsis',
  ],
  {
    cwd: repoRoot,
    stdio: 'inherit',
    env: childEnv,
  },
);

if (result.error) throw result.error;
process.exit(typeof result.status === 'number' ? result.status : 1);
