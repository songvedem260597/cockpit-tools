import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enResources from './locales/en.json';
import viResources from './locales/vi.json';

let initialized = false;

function normalizeLiteLanguage(language?: string): 'vi' | 'en' {
  const normalized = (language ?? '').trim().toLowerCase();
  return normalized === 'vi' || normalized === 'vi-vn' ? 'vi' : 'en';
}

export async function initLiteI18n(): Promise<void> {
  if (initialized) return;
  const saved = normalizeLiteLanguage(localStorage.getItem('app-language') ?? 'vi');
  await i18n.use(initReactI18next).init({
    resources: {
      vi: { translation: viResources },
      en: { translation: enResources },
    },
    lng: saved,
    fallbackLng: 'vi',
    supportedLngs: ['vi', 'en'],
    load: 'currentOnly',
    initImmediate: false,
    interpolation: { escapeValue: false },
  });
  initialized = true;
}

export async function syncLiteLanguage(language?: string): Promise<string> {
  await initLiteI18n();
  const resolved = normalizeLiteLanguage(language);
  if (i18n.language !== resolved) await i18n.changeLanguage(resolved);
  localStorage.setItem('app-language', resolved);
  return resolved;
}

export default i18n;
