import assert from 'node:assert/strict';
import test from 'node:test';
import { loadHookModule, settlePromises } from './helpers/reactHookHarness';

test('Lite schedules each Codex account once and retires changed group timers', async t => {
  const timers = new Map<number, () => void>();
  const window = Object.assign(new EventTarget(), {
    setTimeout: (run: () => void) => { run(); return 1; },
    clearTimeout() {},
    setInterval: (run: () => void, ms: number) => {
      assert.ok(!timers.has(ms), 'duplicate interval');
      timers.set(ms, run);
      return ms;
    },
    clearInterval: (ms: number) => timers.delete(ms),
  });
  const batches: string[][] = [];
  const balances: string[][] = [];
  let interval = 5;
  const accounts = ['regular', 'custom', 'paused', 'free', 'key'].map(id => ({
    id, auth_mode: id === 'key' ? 'apikey' : 'oauth', plan_type: id === 'free' ? 'free' : 'plus',
    tokens: { access_token: 'fixture', refresh_token: 'fixture' },
  }));
  const store = { accounts, accountsLoaded: true, fetchAccounts: async () => {}, fetchCurrentAccount: async () => {} };
  const hook = loadHookModule(new URL('../src/hooks/useLiteAutoRefresh.ts', import.meta.url), {
    '@tauri-apps/api/core': { invoke: async () => ({
      codex_auto_refresh_minutes: 2, codex_auto_refresh_plan_types: ['plus'],
    }) },
    '@tauri-apps/api/event': { listen: async () => () => {} },
    '../stores/useAccountStore': {},
    '../stores/useClaudeAccountStore': {},
    '../stores/useCodexAccountStore': { useCodexAccountStore: { getState: () => store } },
    '../services/codexAccountGroupService': {
      getCodexCustomQuotaRefreshAccountIdsByMinutes: async () => new Map([[interval, ['custom', 'key']]]),
      getCodexInheritPlatformQuotaRefreshAccountIds: async () => ['regular', 'free'],
    },
    '../services/codexService': {
      refreshCodexQuotasBatch: async (ids: string[], options: { background: boolean; respectGroupQuotaRefresh: boolean }) => {
        assert.ok(options.background && options.respectGroupQuotaRefresh);
        batches.push([...ids]);
      },
    },
    '../utils/tauriEventListener': { subscribeTauriEvent: () => () => {} },
    '../services/codexApiKeyUsageRefreshService': {
      refreshCodexApiKeyUsageForAccounts: async (rows: { id: string }[]) => balances.push([...rows].map(row => row.id)),
    },
  }, { window, console });
  t.after(hook.unmount);
  hook.render(hook.exports.useLiteAutoRefresh);
  await settlePromises();
  assert.deepEqual([...timers.keys()].sort(), [120000, 300000]);
  const old = timers.get(300000)!;
  timers.get(120000)!();
  old();
  await settlePromises();
  assert.deepEqual(batches.flat().sort(), ['custom', 'regular']);
  assert.deepEqual(balances, [['key']]);
  interval = 2;
  window.dispatchEvent(new Event('config-updated'));
  await settlePromises();
  assert.deepEqual([...timers.keys()], [120000]);
  old();
  timers.get(120000)!();
  await settlePromises();
  assert.equal(batches.length, 3);
  assert.deepEqual(batches[2], ['regular', 'custom']);
  assert.equal(balances.length, 2);
});
