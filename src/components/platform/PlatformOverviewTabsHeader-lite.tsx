import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock3, FolderOpen, Globe2, Layers, PanelTop, Server } from 'lucide-react';
import { CodexIcon } from '../icons/CodexIcon';

export type PlatformOverviewTab =
  | 'overview'
  | 'wakeup'
  | 'instances'
  | 'sessions'
  | 'providers'
  | 'proxy'
  | 'top-layout';
export type PlatformOverviewHeaderId = 'codex';

type TabSpec = {
  key: PlatformOverviewTab;
  label: string;
  icon: ReactNode;
};

type Props = {
  platform: PlatformOverviewHeaderId;
  active: PlatformOverviewTab;
  onTabChange?: (tab: PlatformOverviewTab) => void;
  tabs?: PlatformOverviewTab[];
  pageRegistry?: { id: PlatformOverviewTab; label: string; icon: ReactNode }[];
  tabPlacement?: Partial<Record<PlatformOverviewTab, 'top' | 'more'>>;
};

export function PlatformOverviewTabsHeader({ active, onTabChange, tabs, pageRegistry }: Props) {
  const { t } = useTranslation();
  const tabOrder: PlatformOverviewTab[] = tabs?.length ? tabs : ['overview', 'instances'];
  const defaults: Record<PlatformOverviewTab, TabSpec> = {
    overview: {
      key: 'overview',
      label: t('overview.title', 'Tổng quan tài khoản'),
      icon: <CodexIcon className="tab-icon" />,
    },
    providers: {
      key: 'providers',
      label: t('codex.modelProviders.tab', 'Nhà cung cấp mô hình'),
      icon: <Server className="tab-icon" />,
    },
    wakeup: {
      key: 'wakeup',
      label: t('codex.wakeup.tab', 'Tác vụ đánh thức'),
      icon: <Clock3 className="tab-icon" />,
    },
    instances: {
      key: 'instances',
      label: t('instances.title', 'Nhiều phiên bản'),
      icon: <Layers className="tab-icon" />,
    },
    sessions: {
      key: 'sessions',
      label: t('codex.sessionManager.title', 'Quản lý phiên'),
      icon: <FolderOpen className="tab-icon" />,
    },
    proxy: {
      key: 'proxy',
      label: t('codex.proxy.management', 'Quản lý proxy'),
      icon: <Globe2 className="tab-icon" />,
    },
    'top-layout': {
      key: 'top-layout',
      label: t('codex.more.topLayoutTitle', 'Bố cục tab'),
      icon: <PanelTop className="tab-icon" />,
    },
  };

  // Upstream Codex adds tabs through pageRegistry and a saved tab order.
  // The Lite header must not crash the entire window on an unknown tab.
  const registry: Partial<Record<PlatformOverviewTab, TabSpec>> = pageRegistry?.length
    ? Object.fromEntries(
        pageRegistry.map((item) => [
          item.id,
          { key: item.id, label: item.label, icon: item.icon },
        ]),
      )
    : defaults;
  const visibleTabs = tabOrder.flatMap((id) => {
    const item = registry[id];
    return item ? [item] : [];
  });

  return (
    <header className="lite-content-header">
      <div className="lite-content-heading">
        <span className="lite-content-eyebrow">WORKSPACE</span>
        <div className="lite-content-title-row">
          <span className="lite-content-icon"><CodexIcon size={19} /></span>
          <div>
            <h1>Codex</h1>
            <p>{t('overview.title', 'Quản lý tài khoản và phiên làm việc')}</p>
          </div>
        </div>
      </div>
      <nav className="page-tabs filter-tabs lite-content-tabs" aria-label="Codex">
        {visibleTabs.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`filter-tab${active === item.key ? ' active' : ''}`}
            onClick={() => onTabChange?.(item.key)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </header>
  );
}
