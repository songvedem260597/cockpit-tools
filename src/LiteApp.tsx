import { lazy, Suspense, useEffect, useState } from 'react';
import { message } from '@tauri-apps/plugin-dialog';
import { isRecentCodexSwitch } from './utils/codexDesktopLogin';
import { useCodexAccountStore } from './stores/useCodexAccountStore';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { Bell, Boxes, Bot, LoaderCircle, Settings } from 'lucide-react';
import './App.css';
import './LiteApp.css';
import './styles/lite-typography.css';
import { WindowsWindowTitlebar } from './components/layout/WindowsWindowTitlebar';
import { CloseConfirmDialog } from './components/CloseConfirmDialog';
import { subscribeTauriEvent } from './utils/tauriEventListener';
import { ClaudeIcon } from './components/icons/ClaudeIcon';
import { syncLiteLanguage } from './i18n-lite';
import type { Page } from './types/navigation';
import { CodexSwitchProgressModal } from './components/CodexSwitchProgressModal';
import { useCodexQuotaSync } from './hooks/useCodexQuotaSync';
import { useLiteAutoRefresh } from './hooks/useLiteAutoRefresh';
import { initWakeupNotificationListener } from './utils/wakeupNotificationListener';

const AntigravityQuotaForecastPage = lazy(() => import('./pages/AntigravityQuotaForecastPage'));
const AntigravityTokenUsagePage = lazy(() =>
  import('./pages/AntigravityTokenUsagePage').then((module) => ({ default: module.AntigravityTokenUsagePage })),
);
const AccountsPage = lazy(() =>
  import('./pages/AccountsPage').then((module) => ({ default: module.AccountsPage })),
);
const CodexAccountsPage = lazy(() =>
  import('./pages/CodexAccountsPage').then((module) => ({ default: module.CodexAccountsPage })),
);
const ClaudeAccountsPage = lazy(() =>
  import('./pages/ClaudeAccountsPage').then((module) => ({ default: module.ClaudeAccountsPage })),
);
const InstancesPage = lazy(() =>
  import('./pages/InstancesPage').then((module) => ({ default: module.InstancesPage })),
);
const WakeupTasksPage = lazy(() =>
  import('./pages/WakeupTasksPage').then((module) => ({ default: module.WakeupTasksPage })),
);
const WakeupVerificationPage = lazy(() =>
  import('./pages/WakeupVerificationPage').then((module) => ({
    default: module.WakeupVerificationPage,
  })),
);
const LiteSettingsPage = lazy(() =>
  import('./pages/LiteSettingsPage').then((module) => ({ default: module.LiteSettingsPage })),
);
const LiteUpdateCenter = lazy(() =>
  import('./components/LiteUpdateCenter').then((module) => ({
    default: module.LiteUpdateCenter,
  })),
);

type LiteSection = 'codex' | 'claude' | 'antigravity' | 'updates' | 'settings';
type LiteConfig = { language?: string; theme?: string };

const PLATFORM_STORAGE_KEY = 'cockpit-lite.platform';
const ANTIGRAVITY_PAGE_STORAGE_KEY = 'cockpit-lite.antigravity-page';
const ANTIGRAVITY_PAGES: readonly Page[] = ['overview', 'instances', 'antigravity-usage', 'antigravity-forecast', 'wakeup', 'verification'];

const LITE_SECTIONS: readonly LiteSection[] = [
  'codex',
  'claude',
  'antigravity',
  'updates',
  'settings',
];

function loadSection(): LiteSection {
  const saved = localStorage.getItem(PLATFORM_STORAGE_KEY) as LiteSection | null;
  return saved && LITE_SECTIONS.includes(saved) ? saved : 'codex';
}

function loadAntigravityPage(): Page {
  const saved = localStorage.getItem(ANTIGRAVITY_PAGE_STORAGE_KEY) as Page | null;
  return saved && ANTIGRAVITY_PAGES.includes(saved) ? saved : 'overview';
}

function applyTheme(theme = 'system') {
  const normalized = theme.trim().toLowerCase();
  const resolved =
    normalized === 'dark' ||
    (normalized === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      ? 'dark'
      : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
}

export default function LiteApp() {
  const { t } = useTranslation();
  const [section, setSection] = useState<LiteSection>(loadSection);
  const [antigravityPage, setAntigravityPage] = useState<Page>(loadAntigravityPage);

  const [closeDialogTrayVisible, setCloseDialogTrayVisible] = useState<boolean | null>(null);

  useLiteAutoRefresh();
  useCodexQuotaSync();

  useEffect(() => {
    let warningOpen = false;
    return subscribeTauriEvent<string>('codex:desktop-login-mismatch', async ({ payload }) => {
      if (warningOpen || !isRecentCodexSwitch(useCodexAccountStore.getState().currentAccount, payload)) return;
      warningOpen = true;
      try {
        await message(t('codex.switchProgress.desktopMismatchHint'), {
          title: t('codex.switchProgress.desktopMismatch'),
          kind: 'warning',
        });
      } finally {
        warningOpen = false;
      }
    });
  }, [t]);

  useEffect(() => {
    return subscribeTauriEvent<boolean>('window:close_requested', ({ payload }) => {
      setCloseDialogTrayVisible(payload);
    });
  }, []);

  useEffect(() => {
    initWakeupNotificationListener();
    document.body.classList.add('cockpit-lite-runtime');
    return () => document.body.classList.remove('cockpit-lite-runtime');
  }, []);

  useEffect(() => {
    let disposed = false;
    const syncConfig = async () => {
      try {
        const config = await invoke<LiteConfig>('get_general_config');
        if (disposed) return;
        applyTheme(config.theme);
        await syncLiteLanguage(config.language);
      } catch (error) {
        console.error('[Lite] Không thể tải cấu hình dùng chung:', error);
        applyTheme('system');
      }
    };
    void syncConfig();
    window.addEventListener('config-updated', syncConfig);
    return () => {
      disposed = true;
      window.removeEventListener('config-updated', syncConfig);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(PLATFORM_STORAGE_KEY, section);
  }, [section]);

  const navigateAntigravity = (page: Page) => {
    if (!ANTIGRAVITY_PAGES.includes(page)) return;
    localStorage.setItem(ANTIGRAVITY_PAGE_STORAGE_KEY, page);
    setAntigravityPage(page);
  };

  const loading = (
    <div className="lite-loading">
      <LoaderCircle size={24} className="spin" />
      <span>{t('common.loading', 'Đang tải...')}</span>
    </div>
  );

  return (
    <div className="app-container app-container-windows cockpit-lite-shell">
      <WindowsWindowTitlebar />
      {closeDialogTrayVisible !== null && (
        <CloseConfirmDialog
          trayVisible={closeDialogTrayVisible}
          onClose={() => setCloseDialogTrayVisible(null)}
        />
      )}
      <aside className="lite-platform-rail" aria-label="Điều hướng Cockpit Lite">
        <div className="lite-brand" title="Cockpit Lite">CL</div>
        <button
          type="button"
          className={`lite-platform-button${section === 'codex' ? ' active' : ''}`}
          onClick={() => setSection('codex')}
          title="Codex"
        >
          <Bot size={20} />
          <span>Codex</span>
        </button>
        <button
          type="button"
          className={`lite-platform-button${section === 'claude' ? ' active' : ''}`}
          onClick={() => setSection('claude')}
          title="Claude"
        >
          <ClaudeIcon size={20} className="lite-platform-image-icon" />
          <span>Claude</span>
        </button>
        <button
          type="button"
          className={`lite-platform-button${section === 'antigravity' ? ' active' : ''}`}
          onClick={() => setSection('antigravity')}
          title="Antigravity"
        >
          <Boxes size={20} />
          <span>Antigravity</span>
        </button>
        <div className="lite-platform-spacer" />
        <button
          type="button"
          className={`lite-platform-button${section === 'updates' ? ' active' : ''}`}
          onClick={() => setSection('updates')}
          title="Cập nhật mã nguồn"
        >
          <Bell size={19} />
          <span>Cập nhật</span>
        </button>
        <button
          type="button"
          className={`lite-platform-button${section === 'settings' ? ' active' : ''}`}
          onClick={() => setSection('settings')}
          title="Cài đặt"
        >
          <Settings size={20} />
          <span>Cài đặt</span>
        </button>
      </aside>

      <main className="main-wrapper lite-main-wrapper">
        <Suspense fallback={loading}>
          {section === 'settings' ? <LiteSettingsPage /> : null}
          {section === 'updates' ? <LiteUpdateCenter /> : null}
          {section === 'codex' ? <CodexAccountsPage active /> : null}
          {section === 'claude' ? <ClaudeAccountsPage subPlatform="desktop" /> : null}
          {section === 'antigravity' && antigravityPage === 'overview' ? (
            <AccountsPage onNavigate={navigateAntigravity} />
          ) : null}
          {section === 'antigravity' && antigravityPage === 'instances' ? (
            <InstancesPage onNavigate={navigateAntigravity} />
          ) : null}
          {section === 'antigravity' && antigravityPage === 'antigravity-usage' ? (
            <AntigravityTokenUsagePage onNavigate={navigateAntigravity} />
          ) : null}
          {section === 'antigravity' && antigravityPage === 'antigravity-forecast' ? (
            <AntigravityQuotaForecastPage onNavigate={navigateAntigravity} />
          ) : null}
          {section === 'antigravity' && antigravityPage === 'wakeup' ? (
            <WakeupTasksPage onNavigate={navigateAntigravity} />
          ) : null}
          {section === 'antigravity' && antigravityPage === 'verification' ? (
            <WakeupVerificationPage onNavigate={navigateAntigravity} />
          ) : null}
        </Suspense>
      </main>
      <CodexSwitchProgressModal />
    </div>
  );
}
