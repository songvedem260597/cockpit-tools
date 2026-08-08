import { useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useAccountStore } from '../stores/useAccountStore';
import { useClaudeAccountStore } from '../stores/useClaudeAccountStore';
import { useCodexAccountStore } from '../stores/useCodexAccountStore';

type LiteRefreshConfig = {
  auto_refresh_minutes?: number;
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

    const runAntigravityRefresh = async () => {
      try {
        await useAccountStore.getState().refreshAllQuotas();
      } catch (error) {
        console.error('[Lite][AutoRefresh] Antigravity refresh failed:', error);
      }
    };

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

        const antigravityMs = toIntervalMs(config.auto_refresh_minutes);
        const codexMs = toIntervalMs(config.codex_auto_refresh_minutes);
        const claudeMs = toIntervalMs(config.claude_auto_refresh_minutes);
        if (antigravityMs) {
          intervalIds.push(window.setInterval(runAntigravityRefresh, antigravityMs));
        }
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
      if (startupTimer !== undefined) window.clearTimeout(startupTimer);
      clearIntervals();
      window.removeEventListener('config-updated', handleConfigUpdate);
    };
  }, []);
}
