import { useRef, useState } from 'react';
import { adminRequest } from './lib/api';
import './index.css';

interface KeyRow {
  key: string;
  type: 'daily' | 'monthly' | 'permanent';
  bound_device: string | null;
  activated_at: string | null;
  expires_at: string | null;
  revoked: boolean;
  created_at: string;
}

type Filter = 'all' | 'daily' | 'monthly' | 'permanent' | 'unused' | 'revoked';

const STORAGE_KEY = 'license_admin_token';

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('zh-CN', { hour12: false });
}

function statusOf(row: KeyRow): { label: string; className: string } {
  if (row.revoked) return { label: '已作废', className: 'tag tag-error' };
  if (!row.activated_at) return { label: '未激活', className: 'tag tag-neutral' };
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now())
    return { label: '已过期', className: 'tag tag-warning' };
  return { label: row.type === 'permanent' ? '永久有效' : '使用中', className: 'tag tag-success' };
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEY) ?? '');
  const [loggedIn, setLoggedIn] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [genCount, setGenCount] = useState(10);
  const [genType, setGenType] = useState<'daily' | 'monthly' | 'permanent'>('monthly');
  const [newKeys, setNewKeys] = useState<string[]>([]);
  const [revokeKey, setRevokeKey] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState('');
  const cancelRevokeRef = useRef<HTMLButtonElement>(null);

  const authedFetch = (path: string, method = 'GET', body?: unknown, adminToken = token) =>
    adminRequest(path, adminToken, { method, body });

  const loadKeys = (t: string) =>
    authedFetch('/admin/keys', 'GET', undefined, t).then((d) => {
      const data = d as { keys: KeyRow[] };
      setKeys(data.keys);
      localStorage.setItem(STORAGE_KEY, t);
    });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoading(true);
    try {
      await loadKeys(tokenInput);
      setToken(tokenInput);
      setLoggedIn(true);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const refresh = async () => {
    setLoading(true);
    try {
      await loadKeys(token);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setLoading(true);
    try {
      const d = (await authedFetch('/admin/keys', 'POST', { type: genType, count: genCount })) as {
        keys: { key: string }[];
      };
      setNewKeys(d.keys.map((k) => k.key));
      await loadKeys(token);
      const typeLabel = genType === 'daily' ? '日卡' : genType === 'monthly' ? '月卡' : '永久';
      setNotice(`成功生成 ${d.keys.length} 个${typeLabel}密钥`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '生成失败');
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = (key: string) => {
    setRevokeError('');
    setRevokeKey(key);
  };

  const confirmRevoke = async () => {
    if (!revokeKey) return;
    setLoading(true);
    setRevokeError('');
    try {
      await authedFetch('/admin/keys/revoke', 'POST', { key: revokeKey });
      await loadKeys(token);
      setRevokeKey(null);
      setNotice('兑换码已作废');
    } catch (err) {
      setRevokeError(err instanceof Error ? err.message : '作废失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (text: string, successNotice: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(successNotice);
    } catch {
      setNotice('复制失败，请检查浏览器剪贴板权限');
    }
  };

  const copyAll = (list: string[]) => copyText(list.join('\n'), '已复制到剪贴板');

  const filtered = keys.filter((row) => {
    if (filter === 'daily') return row.type === 'daily';
    if (filter === 'monthly') return row.type === 'monthly';
    if (filter === 'permanent') return row.type === 'permanent';
    if (filter === 'unused') return !row.activated_at && !row.revoked;
    if (filter === 'revoked') return row.revoked;
    return true;
  });

  const stats = {
    total: keys.length,
    unused: keys.filter((k) => !k.activated_at && !k.revoked).length,
    active: keys.filter(
      (k) => k.activated_at && !k.revoked && (!k.expires_at || new Date(k.expires_at).getTime() > Date.now()),
    ).length,
    expired: keys.filter((k) => k.expires_at && new Date(k.expires_at).getTime() <= Date.now()).length,
  };

  if (!loggedIn) {
    return (
      <div className="page page-center">
        <form className="card login-card" onSubmit={handleLogin}>
          <div className="brand-mark" aria-hidden="true">K</div>
          <p className="eyebrow">KEYGATE / ADMIN</p>
          <h1>密钥管理</h1>
          <p className="muted">使用管理口令进入控制台</p>
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="管理口令"
            autoFocus
          />
          {loginError && <p className="error-msg">{loginError}</p>}
          <button type="submit" className="btn btn-primary" disabled={loading || !tokenInput}>
            {loading ? '验证中…' : '进入'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="topbar-copy">
          <p className="eyebrow">KEYGATE / CONTROL PANEL</p>
          <h1>密钥管理</h1>
          <p className="muted">生成兑换密钥，并查看激活与设备状态</p>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-ghost" onClick={refresh} disabled={loading}>
            刷新
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => {
              localStorage.removeItem(STORAGE_KEY);
              setLoggedIn(false);
              setKeys([]);
            }}
          >
            退出
          </button>
        </div>
      </header>

      <div className="stats">
        <div className="stat">
          <span className="stat-num">{stats.total}</span>
          <span className="stat-label">总密钥</span>
        </div>
        <div className="stat">
          <span className="stat-num">{stats.unused}</span>
          <span className="stat-label">未激活</span>
        </div>
        <div className="stat">
          <span className="stat-num">{stats.active}</span>
          <span className="stat-label">使用中</span>
        </div>
        <div className="stat">
          <span className="stat-num">{stats.expired}</span>
          <span className="stat-label">已过期</span>
        </div>
      </div>

      {notice && <div className="notice" role="status" aria-live="polite">{notice}</div>}

      {newKeys.length > 0 && (
        <div className="card new-keys">
          <h2>刚生成的密钥（复制后发给买家）</h2>
          <pre className="key-list">{newKeys.join('\n')}</pre>
          <button className="btn btn-primary" onClick={() => copyAll(newKeys)}>
            全部复制
          </button>
          <button className="btn btn-ghost" onClick={() => setNewKeys([])}>
            收起
          </button>
        </div>
      )}

      <form className="card gen-form" onSubmit={handleGenerate}>
        <h2>生成新密钥</h2>
        <div className="gen-controls">
          <label>
            类型
            <select
              value={genType}
              onChange={(e) => setGenType(e.target.value as 'daily' | 'monthly' | 'permanent')}
            >
              <option value="daily">日卡（激活后 24 小时）</option>
              <option value="monthly">月卡（激活后 30 天）</option>
              <option value="permanent">永久</option>
            </select>
          </label>
          <label>
            数量
            <input
              type="number"
              min={1}
              max={100}
              value={genCount}
              onChange={(e) => setGenCount(Math.min(100, Math.max(1, parseInt(e.target.value) || 1)))}
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            生成
          </button>
        </div>
      </form>

      <div className="filters">
        {(
          [
            ['all', '全部'],
            ['unused', '未激活'],
            ['daily', '日卡'],
            ['monthly', '月卡'],
            ['permanent', '永久'],
            ['revoked', '已作废'],
          ] as [Filter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            className={`filter-btn ${filter === id ? 'active' : ''}`}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>密钥</th>
              <th>类型</th>
              <th>状态</th>
              <th>激活时间</th>
              <th>到期时间</th>
              <th>绑定设备</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => {
              const st = statusOf(row);
              return (
                <tr key={row.key}>
                  <td>
                    <div className="key-cell">
                      <span className="mono">{row.key}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm key-copy"
                        aria-label={`复制密钥 ${row.key}`}
                        onClick={() => copyText(row.key, '密钥已复制到剪贴板')}
                      >
                        复制
                      </button>
                    </div>
                  </td>
                  <td>{row.type === 'daily' ? '日卡' : row.type === 'monthly' ? '月卡' : '永久'}</td>
                  <td>
                    <span className={st.className}>{st.label}</span>
                  </td>
                  <td>{formatDate(row.activated_at)}</td>
                  <td>{formatDate(row.expires_at)}</td>
                  <td className="mono device">{row.bound_device ?? '—'}</td>
                  <td>
                    {!row.revoked && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleRevoke(row.key)}
                      >
                        作废
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="empty">
                  暂无密钥，先用上面的表单生成一批吧
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {revokeKey && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loading) setRevokeKey(null);
          }}
        >
          <section
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="revoke-title"
            aria-describedby="revoke-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !loading) setRevokeKey(null);
            }}
          >
            <div className="dialog-icon" aria-hidden="true">!</div>
            <p className="eyebrow">KEYGATE / CONFIRM</p>
            <h2 id="revoke-title">确定作废这枚兑换码？</h2>
            <code className="dialog-key">{revokeKey}</code>
            <p id="revoke-description" className="dialog-copy">
              作废后，这枚兑换码将无法继续使用，且不能恢复。
            </p>
            {revokeError && <p className="dialog-error" role="alert">{revokeError}</p>}
            <div className="dialog-actions">
              <button
                ref={cancelRevokeRef}
                type="button"
                className="btn btn-ghost"
                disabled={loading}
                onClick={() => setRevokeKey(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-danger-confirm"
                disabled={loading}
                onClick={confirmRevoke}
              >
                {loading ? '正在作废…' : '确认作废'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
