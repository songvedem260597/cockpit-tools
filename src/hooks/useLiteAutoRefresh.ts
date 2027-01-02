import { useEffect } from 'react';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { useAccountStore } from '../stores/useAccountStore';
import { useClaudeAccountStore } from '../stores/useClaudeAccountStore';
import { useCodexAccountStore } from '../stores/useCodexAccountStore';
import {
  getCodexAccountGroups,
  getCodexCustomQuotaRefreshAccountIdsByMinutes,
  getCodexInheritPlatformQuotaRefreshAccountIds,
} from '../services/codexAccountGroupService';
import { refreshCodexQuotasBatch } from '../services/codexService';
import { refreshCodexApiKeyUsageForAccounts } from '../services/codexApiKeyUsageRefreshService';
import { isCodexApiKeyAccount, isCodexNewApiAccount } from '../types/codex';
import { createCodexAutomaticQuotaRefreshPredicate } from '../utils/codexAutoRefreshPlanScope';
import { subscribeTauriEvent } from '../utils/tauriEventListener';

type LiteRefreshConfig = {
  codex_auto_refresh_minutes?: number;
  codex_auto_refresh_plan_types?: string[];
  claude_auto_refresh_minutes?: number;
};

const START_DELAY_MS = 2_500;

function toIntervalMs(minutes: number | undefined): number | null {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  return Math.max(60_000, Math.round(minutes * 60_000));
}

export function useLiteAutoRefresh() {
  useEffect(() => {
    let disposed = false;
    let startupTimer: number | undefined;
    const intervalIds: number[] = [];

    const clearIntervals = () => {
      while (intervalIds.length > 0) {
        window.clearInterval(intervalIds.pop());
      }
    };

    // The native Antigravity scheduler refreshes quotas even with the window closed.
    const unlisten = listen<{ platformId?: string }>('accounts:changed', ({ payload }) => {
      if (!disposed && payload.platformId === 'antigravity') {
        void useAccountStore.getState().fetchAccounts({ background: true, fresh: true });
      }
    });

    const stopSwitchListener = listen<{ type?: string }>('codex:switch-progress', ({ payload }) => {
      if (!disposed && payload.type === 'complete') {
        void useCodexAccountStore.getState().fetchCurrentAccount();
      }
    });

    const stopGroupSync = subscribeTauriEvent('codex:account-groups-changed', async () => {
      if (!disposed) await getCodexAccountGroups(true);
    });

    let generation = 0;
    const running = new Set<number>();
    const runCodexRefresh = async (minutes: number, config: LiteRefreshConfig, version: number) => {
      if (disposed || version !== generation || running.has(minutes)) return;
      running.add(minutes);
      try {
        const store = useCodexAccountStore.getState();
        if (!store.accountsLoaded) await store.fetchAccounts();
        const { accounts } = useCodexAccountStore.getState();
        const custom = await getCodexCustomQuotaRefreshAccountIdsByMinutes();
        const due = new Set(custom.get(minutes));
        if (minutes === config.codex_auto_refresh_minutes) {
          const inherited = await getCodexInheritPlatformQuotaRefreshAccountIds(accounts.map(a => a.id));
          inherited.forEach(id => due.add(id));
        }
        if (disposed || version !== generation || !due.size) return;
        const members = accounts.filter(a => due.has(a.id));
        const eligible = createCodexAutomaticQuotaRefreshPredicate(config.codex_auto_refresh_plan_types);
        const ids = members.filter(eligible).map(a => a.id);
        const keys = members.filter(a => isCodexApiKeyAccount(a) && !isCodexNewApiAccount(a));
        if (ids.length) await refreshCodexQuotasBatch(ids, { background: true, respectGroupQuotaRefresh: true });
        if (keys.length) await refreshCodexApiKeyUsageForAccounts(keys);
        if (ids.length || keys.length) {
          await store.fetchAccounts();
          await store.fetchCurrentAccount();
        }
      } catch (error) {
        console.error('[Lite][AutoRefresh] Codex refresh failed:', error);
      } finally {
        running.delete(minutes);
      }
    };

    const runClaudeRefresh = async () => {
      try {
        await useClaudeAccountStore.getState().refreshAllTokens();
      } catch (error) {
        console.error('[Lite][AutoRefresh] Claude refresh failed:', error);
      }
    };

    const configure = async () => {
      const version = ++generation;
      clearIntervals();
      try {
        const config = await invoke<LiteRefreshConfig>('get_general_config');
        if (disposed || version !== generation) return;

        const claudeMs = toIntervalMs(config.claude_auto_refresh_minutes);
        if (claudeMs) {
          intervalIds.push(window.setInterval(runClaudeRefresh, claudeMs));
        }
        const custom = await getCodexCustomQuotaRefreshAccountIdsByMinutes().catch(() => new Map<number, string[]>());
        if (disposed || version !== generation) return;
        const schedules = new Set(custom.keys());
        if (config.codex_auto_refresh_minutes) schedules.add(config.codex_auto_refresh_minutes);
        for (const minutes of schedules) {
          const ms = toIntervalMs(minutes);
          if (ms) intervalIds.push(window.setInterval(() => void runCodexRefresh(minutes, config, version), ms));
        }
      } catch (error) {
        console.error('[Lite][AutoRefresh] Failed to load refresh settings:', error);
      }
    };

    startupTimer = window.setTimeout(configure, START_DELAY_MS);
    const handleConfigUpdate = () => void configure();
    window.addEventListener('config-updated', handleConfigUpdate);

    return () => {
      disposed = true;
      stopGroupSync();
      void unlisten.then((remove) => remove());
      void stopSwitchListener.then((remove) => remove());
      if (startupTimer !== undefined) window.clearTimeout(startupTimer);
      clearIntervals();
      window.removeEventListener('config-updated', handleConfigUpdate);
    };
  }, []);
}
