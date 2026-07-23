import React from 'react';
import ReactDOM from 'react-dom/client';
import LiteApp from './LiteApp';
import { initLiteI18n } from './i18n-lite';
import { captureError, initErrorReporter, markFrontendReady } from './utils/errorReporter';

initErrorReporter();
void initLiteI18n();

const rootElement = document.getElementById('root');
if (!rootElement) {
  const error = new Error('Root element not found');
  captureError(error, { source: 'lite_frontend_boot', phase: 'root_lookup' });
  throw error;
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <LiteApp />
  </React.StrictMode>,
);

window.requestAnimationFrame(() => markFrontendReady('lite_react_mounted'));
