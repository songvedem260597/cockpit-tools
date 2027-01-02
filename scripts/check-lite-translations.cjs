const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const vi = JSON.parse(fs.readFileSync(path.join(root, 'src/locales/vi.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(root, 'src/locales/en.json'), 'utf8'));
const cjkPattern = /[\u3400-\u9fff]/u;

function walk(value, keyPath, matches) {
  if (typeof value === 'string') {
    if (cjkPattern.test(value)) matches.push(`${keyPath}: ${value}`);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    walk(child, keyPath ? `${keyPath}.${key}` : key, matches);
  }
}

function getValue(key, locale = vi) {
  return key.split('.').reduce((value, part) => value?.[part], locale);
}

const files = [
  'src/LiteApp.tsx',
  'src/components/QuickSettingsPopover.tsx',
  'src/pages/CodexAccountsPage.tsx',
  'src/pages/ClaudeAccountsPage.tsx',
  'src/pages/ClaudeInstancesPage.tsx',
  'src/components/platform/PlatformOverviewTabsHeader-lite.tsx',
  'src/components/OverviewTabsHeader-lite.tsx',
  'src/components/AntigravityInstalledVersionBadge-lite.tsx',
  'src/pages/LiteSettingsPage.tsx',
];

const missing = new Set();
for (const key of ['workspaceUi.left5h', 'workspaceUi.leftWeek', 'antigravityTokenUsage.forecast.tab',
  'codex.switchProgress.desktopMismatch', 'codex.switchProgress.desktopMismatchHint']) {
  for (const [lang, locale] of Object.entries({ vi, en })) {
    const value = getValue(key, locale);
    if (typeof value !== 'string' || !value.trim() || value === key) missing.add(lang + '.' + key);
  }
}
for (const relativePath of files) {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) continue;
  const source = fs.readFileSync(absolutePath, 'utf8');
  for (const match of source.matchAll(/\bt\(\s*['"]([^'"]+)['"]/g)) {
    if (getValue(match[1]) === undefined) missing.add(match[1]);
  }
}

const cjkValues = [];
walk(vi, '', cjkValues);

if (cjkValues.length || missing.size) {
  if (cjkValues.length) {
    console.error(`Bản dịch tiếng Việt còn ${cjkValues.length} chuỗi tiếng Trung:`);
    console.error(cjkValues.join('\n'));
  }
  if (missing.size) {
    console.error(`Thiếu ${missing.size} khóa dịch trong các màn hình Lite:`);
    console.error([...missing].sort().join('\n'));
  }
  process.exitCode = 1;
} else {
  console.log('Bản dịch Lite hợp lệ: không còn tiếng Trung và không thiếu khóa được kiểm tra.');
}
