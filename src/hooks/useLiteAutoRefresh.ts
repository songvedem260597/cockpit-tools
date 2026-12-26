import { useEffect } from 'react';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { useAccountStore } from '../stores/useAccountStore';
import { useClaudeAccountStore } from '../stores/useClaudeAccountStore';
import { useCodexAccountStore } from '../stores/useCodexAccountStore';

type LiteRefreshConfig = {
  codex_auto_refresh_minutes?: number;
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

    const runCodexRefresh = async () => {
      try {
        await useCodexAccountStore.getState().refreshAllQuotas();
      } catch (error) {
        console.error('[Lite][AutoRefresh] Codex refresh failed:', error);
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
      clearIntervals();
      try {
        const config = await invoke<LiteRefreshConfig>('get_general_config');
        if (disposed) return;

        const codexMs = toIntervalMs(config.codex_auto_refresh_minutes);
        const claudeMs = toIntervalMs(config.claude_auto_refresh_minutes);
        if (codexMs) {
          intervalIds.push(window.setInterval(runCodexRefresh, codexMs));
        }
        if (claudeMs) {
          intervalIds.push(window.setInterval(runClaudeRefresh, claudeMs));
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
      void unlisten.then((remove) => remove());
      void stopSwitchListener.then((remove) => remove());
      if (startupTimer !== undefined) window.clearTimeout(startupTimer);
      clearIntervals();
      window.removeEventListener('config-updated', handleConfigUpdate);
    };
  }, []);
}
