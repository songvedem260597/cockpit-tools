import type { PlatformId } from '../types/platform';

export type AntigravityRuntimeTarget = Extract<PlatformId, 'antigravity' | 'antigravity_ide'>;

export const ANTIGRAVITY_RUNTIME_TARGET_STORAGE_KEY = 'agtools.antigravity.runtime_target.v1';
export const ANTIGRAVITY_RUNTIME_TARGET_CHANGED_EVENT =
  'agtools-antigravity-runtime-target-changed';
export const DEFAULT_ANTIGRAVITY_RUNTIME_TARGET: AntigravityRuntimeTarget = 'antigravity';

export function antigravityAppPathTarget(target: AntigravityRuntimeTarget): 'antigravity_legacy' | 'antigravity' {
  return target === 'antigravity' ? 'antigravity_legacy' : 'antigravity';
}

export function isAntigravityRuntimeTarget(value: unknown): value is AntigravityRuntimeTarget {
  return value === 'antigravity' || value === 'antigravity_ide';
}

export function normalizeAntigravityRuntimeTarget(
  _value: unknown,
): AntigravityRuntimeTarget {
  return DEFAULT_ANTIGRAVITY_RUNTIME_TARGET;
}

// Lite keeps one Antigravity runtime target; upstream hooks must not override it.
export function hasSavedAntigravityRuntimeTarget(): boolean {
  return true;
}

export function getAntigravityRuntimeTarget(): AntigravityRuntimeTarget {
  return DEFAULT_ANTIGRAVITY_RUNTIME_TARGET;
}

export function setAntigravityRuntimeTarget(
  _target: AntigravityRuntimeTarget,
): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    ANTIGRAVITY_RUNTIME_TARGET_STORAGE_KEY,
    DEFAULT_ANTIGRAVITY_RUNTIME_TARGET,
  );
  window.dispatchEvent(
    new CustomEvent(ANTIGRAVITY_RUNTIME_TARGET_CHANGED_EVENT, {
      detail: DEFAULT_ANTIGRAVITY_RUNTIME_TARGET,
    }),
  );
}

export function setAntigravityRuntimeTargetFromPlatform(platformId: PlatformId): void {
  if (isAntigravityRuntimeTarget(platformId)) {
    setAntigravityRuntimeTarget(DEFAULT_ANTIGRAVITY_RUNTIME_TARGET);
  }
}

export * from './antigravityRuntimeTarget';
