import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import {
  AppWindow,
  Boxes,
  Bot,
  CheckCircle2,
  FolderOpen,
  LoaderCircle,
  Save,
  Settings2,
} from 'lucide-react';
import * as codexService from '../services/codexService';
import { ClaudeIcon } from '../components/icons/ClaudeIcon';

type SettingsSection = 'app' | 'codex' | 'claude' | 'antigravity';

interface LiteGeneralConfig {
  language: string;
  default_terminal?: string;
  theme: string;
  ui_scale?: number;
  auto_refresh_minutes: number;
  codex_auto_refresh_minutes: number;
  claude_auto_refresh_minutes: number;
  close_behavior: 'ask' | 'minimize' | 'quit';
  startup_minimized?: boolean;
  app_auto_launch_enabled?: boolean;
  opencode_app_path: string;
  antigravity_legacy_app_path: string;
  codex_app_path: string;
  claude_app_path: string;
  vscode_app_path: string;
  opencode_sync_on_switch: boolean;
  codex_launch_on_switch: boolean;
  antigravity_launch_on_switch?: boolean;
}

const parsePositiveInteger = (value: string): number | undefined => {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

const previewConfig: LiteGeneralConfig = {
  language: 'vi',
  default_terminal: 'system',
  theme: 'system',
  ui_scale: 1,
  auto_refresh_minutes: 10,
  codex_auto_refresh_minutes: 10,
  claude_auto_refresh_minutes: 10,
  close_behavior: 'ask',
  startup_minimized: false,
  app_auto_launch_enabled: false,
  opencode_app_path: '',
  antigravity_legacy_app_path: 'C:\\Program Files\\Antigravity\\Antigravity.exe',
  codex_app_path: 'C:\\Program Files\\WindowsApps\\OpenAI.Codex.exe',
  claude_app_path: '',
  vscode_app_path: '',
  opencode_sync_on_switch: false,
  codex_launch_on_switch: true,
  antigravity_launch_on_switch: true,
};

export function LiteSettingsPage() {
  const [section, setSection] = useState<SettingsSection>('app');
  const [config, setConfig] = useState<LiteGeneralConfig | null>(null);
  const [contextWindow, setContextWindow] = useState('');
  const [compactLimit, setCompactLimit] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let disposed = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [general, quick] = await Promise.all([
          invoke<LiteGeneralConfig>('get_general_config'),
          codexService.getCodexQuickConfig(),
        ]);
        if (disposed) return;
        setConfig(general);
        setContextWindow(
          quick.detected_model_context_window == null
            ? ''
            : String(quick.detected_model_context_window),
        );
        setCompactLimit(
          quick.detected_auto_compact_token_limit == null
            ? ''
            : String(quick.detected_auto_compact_token_limit),
        );
      } catch (loadError) {
        if (disposed) return;
        if (!(window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
          setConfig(previewConfig);
          setContextWindow('1000000');
          setCompactLimit('900000');
        } else {
          setError(`Không thể tải cài đặt: ${String(loadError)}`);
        }
      } finally {
        if (!disposed) setLoading(false);
      }
    };
    void load();
    return () => {
      disposed = true;
    };
  }, []);

  const updateConfig = <K extends keyof LiteGeneralConfig>(
    key: K,
    value: LiteGeneralConfig[K],
  ) => {
    setConfig((current) => (current ? { ...current, [key]: value } : current));
    setNotice('');
  };

  const pickExecutable = async (
    key: 'codex_app_path' | 'antigravity_legacy_app_path' | 'claude_app_path',
  ) => {
    try {
      const selected = await open({
        multiple: false,
        directory: false,
        filters: [{ name: 'Ứng dụng Windows', extensions: ['exe'] }],
      });
      const path = Array.isArray(selected) ? selected[0] : selected;
      if (path) updateConfig(key, path);
    } catch (pickError) {
      setError(`Không thể chọn ứng dụng: ${String(pickError)}`);
    }
  };

  const save = async () => {
    if (!config || saving) return;
    const parsedContextWindow = contextWindow.trim()
      ? parsePositiveInteger(contextWindow)
      : undefined;
    const parsedCompactLimit = compactLimit.trim()
      ? parsePositiveInteger(compactLimit)
      : undefined;
    if (contextWindow.trim() && !parsedContextWindow) {
      setError('Cửa sổ ngữ cảnh phải là số nguyên lớn hơn 0.');
      return;
    }
    if (compactLimit.trim() && !parsedCompactLimit) {
      setError('Ngưỡng tự động thu gọn phải là số nguyên lớn hơn 0.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await invoke('patch_general_config', {
        updates: {
          language: config.language || 'vi',
          default_terminal: config.default_terminal || 'system',
          theme: config.theme || 'system',
          ui_scale: config.ui_scale ?? 1,
          auto_refresh_minutes: Number(config.auto_refresh_minutes) || 10,
          codex_auto_refresh_minutes: Number(config.codex_auto_refresh_minutes) || 10,
          claude_auto_refresh_minutes: Number(config.claude_auto_refresh_minutes) || 10,
          close_behavior: config.close_behavior || 'ask',
          startup_minimized: Boolean(config.startup_minimized),
          app_auto_launch_enabled: Boolean(config.app_auto_launch_enabled),
          opencode_app_path: config.opencode_app_path || '',
          antigravity_legacy_app_path: config.antigravity_legacy_app_path || '',
          codex_app_path: config.codex_app_path || '',
          claude_app_path: config.claude_app_path || '',
          vscode_app_path: config.vscode_app_path || '',
          opencode_sync_on_switch: Boolean(config.opencode_sync_on_switch),
          codex_launch_on_switch: Boolean(config.codex_launch_on_switch),
          antigravity_launch_on_switch: Boolean(config.antigravity_launch_on_switch),
        },
      });
      await codexService.saveCodexQuickConfig(parsedContextWindow, parsedCompactLimit);
      window.dispatchEvent(new Event('config-updated'));
      setNotice('Đã lưu cài đặt.');
    } catch (saveError) {
      setError(`Không thể lưu cài đặt: ${String(saveError)}`);
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'app', label: 'Ứng dụng', icon: <AppWindow size={17} /> },
    { id: 'codex', label: 'Codex', icon: <Bot size={17} /> },
    { id: 'claude', label: 'Claude', icon: <ClaudeIcon size={17} /> },
    { id: 'antigravity', label: 'Antigravity', icon: <Boxes size={17} /> },
  ];

  return (
    <main className="main-content lite-settings-page">
      <header className="lite-settings-header">
        <div className="lite-settings-heading">
          <span className="lite-content-icon"><Settings2 size={20} /></span>
          <div>
            <span className="lite-content-eyebrow">COCKPIT LITE</span>
            <h1>Cài đặt</h1>
            <p>Thiết lập ứng dụng, Codex và Antigravity tại một nơi.</p>
          </div>
        </div>
        <button className="lite-settings-save" type="button" onClick={() => void save()} disabled={!config || saving}>
          {saving ? <LoaderCircle size={16} className="spin" /> : <Save size={16} />}
          <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
        </button>
      </header>

      <nav className="lite-settings-tabs" aria-label="Nhóm cài đặt">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={section === tab.id ? 'active' : ''}
            onClick={() => setSection(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {notice ? <div className="lite-settings-notice success"><CheckCircle2 size={16} />{notice}</div> : null}
      {error ? <div className="lite-settings-notice error">{error}</div> : null}

      {loading || !config ? (
        <div className="lite-settings-loading"><LoaderCircle size={22} className="spin" />Đang tải cài đặt...</div>
      ) : (
        <section className="lite-settings-card">
          {section === 'app' ? (
            <>
              <div className="lite-settings-section-title">
                <AppWindow size={18} />
                <div><h2>Cài đặt ứng dụng</h2><p>Giao diện và hành vi của Cockpit Lite.</p></div>
              </div>
              <label className="lite-settings-row">
                <span><strong>Ngôn ngữ</strong><small>Ngôn ngữ hiển thị của ứng dụng.</small></span>
                <select value={config.language} onChange={(event) => updateConfig('language', event.target.value)}>
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </label>
              <label className="lite-settings-row">
                <span><strong>Giao diện</strong><small>Chọn sáng, tối hoặc theo Windows.</small></span>
                <select value={config.theme} onChange={(event) => updateConfig('theme', event.target.value)}>
                  <option value="system">Theo hệ thống</option>
                  <option value="light">Sáng</option>
                  <option value="dark">Tối</option>
                </select>
              </label>
              <label className="lite-settings-row">
                <span><strong>Khi đóng cửa sổ</strong><small>Chọn cách Cockpit Lite xử lý khi bấm nút đóng.</small></span>
                <select value={config.close_behavior} onChange={(event) => updateConfig('close_behavior', event.target.value as LiteGeneralConfig['close_behavior'])}>
                  <option value="ask">Luôn hỏi</option>
                  <option value="minimize">Thu nhỏ xuống khay</option>
                  <option value="quit">Thoát ứng dụng</option>
                </select>
              </label>
              <label className="lite-settings-row">
                <span><strong>Khởi động cùng Windows</strong><small>Tự mở Cockpit Lite sau khi đăng nhập Windows.</small></span>
                <input type="checkbox" checked={Boolean(config.app_auto_launch_enabled)} onChange={(event) => updateConfig('app_auto_launch_enabled', event.target.checked)} />
              </label>
              <label className="lite-settings-row">
                <span><strong>Khởi động thu nhỏ</strong><small>Tự động thu cửa sổ xuống thanh tác vụ sau khi Cockpit Lite mở xong.</small></span>
                <input type="checkbox" checked={Boolean(config.startup_minimized)} onChange={(event) => updateConfig('startup_minimized', event.target.checked)} />
              </label>
            </>
          ) : null}

          {section === 'codex' ? (
            <>
              <div className="lite-settings-section-title">
                <Bot size={18} />
                <div><h2>Cài đặt Codex</h2><p>Đường dẫn, làm mới hạn mức và giới hạn ngữ cảnh.</p></div>
              </div>
              <label className="lite-settings-row">
                <span><strong>Tự động làm mới</strong><small>Chu kỳ cập nhật hạn mức Codex, tính bằng phút.</small></span>
                <input className="lite-settings-number" type="number" min="1" max="1440" value={config.codex_auto_refresh_minutes} onChange={(event) => updateConfig('codex_auto_refresh_minutes', Number(event.target.value))} />
              </label>
              <div className="lite-settings-row">
                <span><strong>Đường dẫn Codex</strong><small>Chọn tệp thực thi của ứng dụng Codex.</small></span>
                <div className="lite-settings-path"><input value={config.codex_app_path} onChange={(event) => updateConfig('codex_app_path', event.target.value)} placeholder="Tự động nhận diện" /><button type="button" onClick={() => void pickExecutable('codex_app_path')}><FolderOpen size={15} />Chọn</button></div>
              </div>
              <label className="lite-settings-row">
                <span><strong>Mở Codex sau khi chuyển</strong><small>Tự khởi chạy Codex sau khi đổi tài khoản.</small></span>
                <input type="checkbox" checked={Boolean(config.codex_launch_on_switch)} onChange={(event) => updateConfig('codex_launch_on_switch', event.target.checked)} />
              </label>
              <label className="lite-settings-row">
                <span><strong>Cửa sổ ngữ cảnh</strong><small>Để trống để dùng mặc định của Codex.</small></span>
                <input className="lite-settings-number wide" type="number" min="1" value={contextWindow} placeholder="Mặc định" onChange={(event) => setContextWindow(event.target.value)} />
              </label>
              <label className="lite-settings-row">
                <span><strong>Ngưỡng tự động thu gọn</strong><small>Để trống để dùng mặc định của Codex.</small></span>
                <input className="lite-settings-number wide" type="number" min="1" value={compactLimit} placeholder="Mặc định" onChange={(event) => setCompactLimit(event.target.value)} />
              </label>
            </>
          ) : null}

          {section === 'claude' ? (
            <>
              <div className="lite-settings-section-title">
                <ClaudeIcon size={18} />
                <div><h2>Cài đặt Claude</h2><p>Đường dẫn Claude Desktop và chu kỳ làm mới hạn mức.</p></div>
              </div>
              <label className="lite-settings-row">
                <span><strong>Tự động làm mới</strong><small>Chu kỳ cập nhật hạn mức Claude, tính bằng phút.</small></span>
                <input className="lite-settings-number" type="number" min="1" max="1440" value={config.claude_auto_refresh_minutes} onChange={(event) => updateConfig('claude_auto_refresh_minutes', Number(event.target.value))} />
              </label>
              <div className="lite-settings-row">
                <span><strong>Đường dẫn Claude</strong><small>Chọn Claude.exe thật; bản Microsoft Store chỉ dùng được cho tài khoản mặc định.</small></span>
                <div className="lite-settings-path"><input value={config.claude_app_path} onChange={(event) => updateConfig('claude_app_path', event.target.value)} placeholder="Tự động nhận diện" /><button type="button" onClick={() => void pickExecutable('claude_app_path')}><FolderOpen size={15} />Chọn</button></div>
              </div>
              <div className="lite-settings-runtime-note">
                Claude CLI dùng chung tài khoản với Claude Desktop, chuyển đổi ngay trong tab Claude.
              </div>
            </>
          ) : null}

          {section === 'antigravity' ? (
            <>
              <div className="lite-settings-section-title">
                <Boxes size={18} />
                <div><h2>Cài đặt Antigravity</h2><p>Bản Lite chỉ sử dụng Antigravity độc lập, không tự chuyển sang IDE.</p></div>
              </div>
              <label className="lite-settings-row">
                <span><strong>Tự động làm mới</strong><small>Chu kỳ cập nhật hạn mức Antigravity, tính bằng phút.</small></span>
                <input className="lite-settings-number" type="number" min="1" max="1440" value={config.auto_refresh_minutes} onChange={(event) => updateConfig('auto_refresh_minutes', Number(event.target.value))} />
              </label>
              <div className="lite-settings-row">
                <span><strong>Đường dẫn Antigravity</strong><small>Chọn tệp thực thi của ứng dụng Antigravity độc lập.</small></span>
                <div className="lite-settings-path"><input value={config.antigravity_legacy_app_path} onChange={(event) => updateConfig('antigravity_legacy_app_path', event.target.value)} placeholder="Tự động nhận diện" /><button type="button" onClick={() => void pickExecutable('antigravity_legacy_app_path')}><FolderOpen size={15} />Chọn</button></div>
              </div>
              <label className="lite-settings-row">
                <span><strong>Mở Antigravity sau khi chuyển</strong><small>Tự khởi chạy Antigravity sau khi đổi tài khoản.</small></span>
                <input type="checkbox" checked={Boolean(config.antigravity_launch_on_switch)} onChange={(event) => updateConfig('antigravity_launch_on_switch', event.target.checked)} />
              </label>
              <div className="lite-settings-runtime-note">
                Đích chuyển tài khoản hiện tại: <strong>Antigravity độc lập</strong>
              </div>
            </>
          ) : null}
        </section>
      )}
    </main>
  );
}
