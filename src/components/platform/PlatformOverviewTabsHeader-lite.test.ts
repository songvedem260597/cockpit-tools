import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { PlatformOverviewTabsHeader, type PlatformOverviewTab } from './PlatformOverviewTabsHeader-lite';

async function renderHeader(tabs: PlatformOverviewTab[], withRegistry = false) {
  const i18n = createInstance();
  await i18n.init({ lng: 'vi', resources: { vi: { translation: {} } } });
  const pageRegistry = withRegistry
    ? tabs.filter((id) => id !== ('future-tab' as PlatformOverviewTab)).map((id) => ({
        id,
        label: `Registered: ${id}`,
        icon: createElement('span', null, '#'),
      }))
    : undefined;
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n },
    createElement(PlatformOverviewTabsHeader, {
      platform: 'codex',
      active: 'overview',
      tabs,
      pageRegistry,
    })));
}

test('Lite Codex header renders new upstream proxy and layout tabs without crashing', async () => {
  const html = await renderHeader(['overview', 'proxy', 'top-layout']);
  assert.match(html, /Codex/);
  assert.match(html, /Quản lý proxy/);
  assert.match(html, /Bố cục tab/);
});

test('Lite header uses the upstream page registry instead of outdated tab data', async () => {
  const html = await renderHeader(['overview', 'proxy', 'top-layout'], true);
  assert.match(html, /Registered: overview/);
  assert.match(html, /Registered: proxy/);
  assert.match(html, /Registered: top-layout/);
});

test('Lite header ignores unknown upstream tabs rather than blanking the window', async () => {
  const html = await renderHeader(['overview', 'future-tab' as PlatformOverviewTab, 'proxy']);
  assert.match(html, /Codex/);
  assert.match(html, /Quản lý proxy/);
  assert.doesNotMatch(html, /future-tab/);
});
