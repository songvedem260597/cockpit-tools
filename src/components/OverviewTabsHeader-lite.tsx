import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AlarmClock, BarChart3, CalendarRange, Layers, ShieldCheck, UserRound } from 'lucide-react';
import type { Page } from '../types/navigation';
import { AntigravityIcon } from './icons/AntigravityIcon';

type Props = {
  active: Page;
  onNavigate?: (page: Page) => void;
  subtitle: string;
  title?: string;
};

type TabSpec = { key: Page; label: string; icon: ReactNode };

export function OverviewTabsHeader({ active, onNavigate, subtitle, title }: Props) {
  const { t } = useTranslation();
  const tabs: TabSpec[] = [
    { key: 'overview', label: t('overview.title', 'Tổng quan tài khoản'), icon: <UserRound className="tab-icon" /> },
    { key: 'instances', label: t('instances.title', 'Nhiều phiên bản'), icon: <Layers className="tab-icon" /> },
    { key: 'antigravity-usage', label: t('antigravityTokenUsage.tab', 'Mức sử dụng'), icon: <BarChart3 className="tab-icon" /> },
    { key: 'antigravity-forecast', label: t('antigravityTokenUsage.forecast.tab'), icon: <CalendarRange className="tab-icon" /> },
    { key: 'wakeup', label: t('wakeup.title', 'Nhiệm vụ đánh thức'), icon: <AlarmClock className="tab-icon" /> },
    { key: 'verification', label: t('wakeup.verification.title', 'Yêu cầu xác minh'), icon: <ShieldCheck className="tab-icon" /> },
  ];

  return (
    <header className="lite-content-header">
      <div className="lite-content-heading">
        <span className="lite-content-eyebrow">WORKSPACE</span>
        <div className="lite-content-title-row">
          <span className="lite-content-icon lite-content-icon-antigravity">
            <AntigravityIcon style={{ width: 21, height: 21 }} />
          </span>
          <div>
            <h1>{title || 'Antigravity'}</h1>
            <p>{subtitle || t('overview.title', 'Quản lý tài khoản Antigravity')}</p>
          </div>
        </div>
      </div>
      <nav className="page-tabs filter-tabs lite-content-tabs" aria-label="Antigravity">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`filter-tab${active === tab.key ? ' active' : ''}`}
            onClick={() => onNavigate?.(tab.key)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </header>
  );
}
