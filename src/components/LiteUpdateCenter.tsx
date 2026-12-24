import { useCallback, useEffect, useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { ExternalLink, GitCommitHorizontal, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  LITE_SOURCE_BASE_COMMIT,
  LITE_SOURCE_BASE_DATE,
  LITE_SOURCE_BASE_VERSION,
  LITE_VERSION,
  UPSTREAM_API_URL,
  UPSTREAM_REPOSITORY_URL,
} from '../liteVersion';
import './LiteUpdateCenter.css';

type UpstreamFile = { filename?: string };
type UpstreamCommit = {
  sha: string;
  html_url: string;
  commit?: { message?: string };
};
type CompareResponse = {
  status?: string;
  ahead_by?: number;
  commits?: UpstreamCommit[];
  files?: UpstreamFile[];
};
type ReleaseResponse = {
  tag_name?: string;
  html_url?: string;
  published_at?: string;
  name?: string;
};

type RelevantChange = {
  sha: string;
  url: string;
  title: string;
  areas: string[];
};

type UpdateState =
  | { state: 'idle' | 'checking' }
  | {
      state: 'ready';
      latestTag: string;
      latestReleaseUrl: string;
      aheadBy: number;
      changes: RelevantChange[];
      checkedAt: string;
    }
  | { state: 'error'; message: string };

function classifyChange(commit: UpstreamCommit): RelevantChange | null {
  const title = (commit.commit?.message || '').split(/\r?\n/, 1)[0].trim();
  const text = title.toLowerCase();
  const areas = new Set<string>();

  if (
    text.includes('codex') ||
    text.includes('api service') ||
    text.includes('agent identity') ||
    text.includes('responses api') ||
    text.includes('spark')
  ) {
    areas.add('Codex');
  }
  if (text.includes('antigravity')) areas.add('Antigravity');
  if (/windows|powershell|classic sidebar/i.test(text)) areas.add('Windows');

  if (areas.size === 0) return null;
  return {
    sha: commit.sha,
    url: commit.html_url,
    title: title || 'Thay đổi mã nguồn liên quan',
    areas: Array.from(areas),
  };
}

function hasRelevantSourceFiles(files: UpstreamFile[]): boolean {
  return files.some((file) => {
    const path = (file.filename || '').toLowerCase();
    return (
      path.includes('codex') ||
      path.includes('antigravity') ||
      /windows|powershell|useclassicnavscale/.test(path) ||
      path.includes('agent_identity') ||
      path.includes('api_service')
    );
  });
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!response.ok) throw new Error(`GitHub trả về HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

export function LiteUpdateCenter() {
  const [result, setResult] = useState<UpdateState>({ state: 'idle' });

  const check = useCallback(async () => {
    setResult({ state: 'checking' });
    try {
      const [compare, release] = await Promise.all([
        fetchJson<CompareResponse>(
          `${UPSTREAM_API_URL}/compare/${LITE_SOURCE_BASE_COMMIT}...main`,
        ),
        fetchJson<ReleaseResponse>(`${UPSTREAM_API_URL}/releases/latest`),
      ]);
      const files = compare.files || [];
      const changes = (compare.commits || [])
        .map((commit) => classifyChange(commit))
        .filter((change): change is RelevantChange => Boolean(change))
        .slice(0, 12);
      if (changes.length === 0 && hasRelevantSourceFiles(files) && compare.commits?.length) {
        changes.push({
          sha: compare.commits[compare.commits.length - 1].sha,
          url: `${UPSTREAM_REPOSITORY_URL}/compare/${LITE_SOURCE_BASE_COMMIT}...main`,
          title: 'Repo gốc có thay đổi trong mã Codex, Antigravity hoặc Windows',
          areas: ['Cần xem bản so sánh mã nguồn'],
        });
      }
      setResult({
        state: 'ready',
        latestTag: release.tag_name || 'Chưa gắn thẻ',
        latestReleaseUrl: release.html_url || UPSTREAM_REPOSITORY_URL,
        aheadBy: Number(compare.ahead_by) || 0,
        changes,
        checkedAt: new Date().toLocaleString('vi-VN'),
      });
    } catch (error) {
      setResult({
        state: 'error',
        message: `Không thể kiểm tra repo gốc: ${String(error)}`,
      });
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const checking = result.state === 'checking';
  const ready = result.state === 'ready';
  const openExternal = (url: string) => {
    void openUrl(url).catch(() => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  };

  return (
    <main className="main-content lite-update-page">
      <header className="lite-update-header">
        <div>
          <span className="lite-content-eyebrow">CẬP NHẬT MÃ NGUỒN</span>
          <h1>Kiểm tra bản chính</h1>
          <p>
            Theo dõi thay đổi liên quan đến Codex, Antigravity và Windows trước khi đưa vào bản Lite.
          </p>
        </div>
        <button type="button" className="lite-update-refresh" onClick={() => void check()} disabled={checking}>
          {checking ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} />}
          {checking ? 'Đang kiểm tra...' : 'Kiểm tra lại'}
        </button>
      </header>

      <section className="lite-update-summary">
        <div>
          <span>Bản Lite đang dùng</span>
          <strong>v{LITE_VERSION}</strong>
        </div>
        <div>
          <span>Codex, Antigravity và Windows</span>
          <strong>{LITE_SOURCE_BASE_VERSION}</strong>
          <small>{LITE_SOURCE_BASE_DATE} · {LITE_SOURCE_BASE_COMMIT.slice(0, 8)}</small>
        </div>
        <div>
          <span>Repo gốc mới nhất</span>
          <strong>{ready ? result.latestTag : 'Đang kiểm tra'}</strong>
          {ready ? <small>{result.aheadBy} commit sau mốc Lite</small> : null}
        </div>
      </section>

      {result.state === 'error' ? (
        <div className="lite-update-message error">{result.message}</div>
      ) : null}

      {ready && result.changes.length === 0 ? (
        <div className="lite-update-message success">
          <ShieldCheck size={20} />
          <div>
            <strong>Đã đồng bộ phần liên quan</strong>
            <p>Chưa có thay đổi mới cần đưa vào Codex, Antigravity hoặc Windows của bản Lite.</p>
          </div>
        </div>
      ) : null}

      {ready && result.changes.length > 0 ? (
        <section className="lite-update-changes">
          <div className="lite-update-section-title">
            <GitCommitHorizontal size={18} />
            <div>
              <h2>Có {result.changes.length} thay đổi cần xem</h2>
              <p>Chỉ hiển thị các commit có khả năng ảnh hưởng đến Codex, Antigravity hoặc Windows.</p>
            </div>
          </div>
          {result.changes.map((change) => (
            <button
              key={change.sha}
              type="button"
              className="lite-update-change"
              onClick={() => openExternal(change.url)}
            >
              <span className="lite-update-change-icon"><GitCommitHorizontal size={15} /></span>
              <span className="lite-update-change-body">
                <strong>{change.title}</strong>
                <small>{change.areas.join(' · ')} · {change.sha.slice(0, 8)}</small>
              </span>
              <ExternalLink size={15} />
            </button>
          ))}
        </section>
      ) : null}

      <footer className="lite-update-footer">
        <span>{ready ? `Kiểm tra lúc ${result.checkedAt}` : 'Bản Lite ghi nhận mốc mã nguồn và ngày build trong ứng dụng.'}</span>
        <button type="button" onClick={() => openExternal(UPSTREAM_REPOSITORY_URL)}>
          Mở repo gốc <ExternalLink size={13} />
        </button>
      </footer>
    </main>
  );
}
