import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import type { PlatformId } from '../types/platform';
import { AntigravityIcon } from '../components/icons/AntigravityIcon';
import { AntigravityIdeIcon } from '../components/icons/AntigravityIdeIcon';
import { CodexIcon } from '../components/icons/CodexIcon';

export function getPlatformLabel(platformId: PlatformId, _t: TFunction): string {
  if (platformId === 'antigravity') return 'Antigravity';
  if (platformId === 'antigravity_ide') return 'Antigravity IDE';
  if (platformId === 'codex') return 'Codex';
  return platformId;
}

export function renderPlatformIcon(platformId: PlatformId, size = 20): ReactNode {
  if (platformId === 'antigravity') {
    return <AntigravityIcon style={{ width: size, height: size }} />;
  }
  if (platformId === 'antigravity_ide') {
    return <AntigravityIdeIcon style={{ width: size, height: size }} />;
  }
  if (platformId === 'codex') return <CodexIcon size={size} />;
  return null;
}
