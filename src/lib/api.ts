const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
export const API_URL = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/license-api` : null;

function getApiUrl(): string {
  if (!API_URL) {
    throw new Error('尚未配置 Supabase 项目地址，请先设置 VITE_SUPABASE_URL。');
  }
  return API_URL;
}

export interface LicenseKey {
  id: string;
  key: string;
  type: 'daily' | 'monthly' | 'permanent';
  duration_days: number | null;
  bound_device: string | null;
  activated_at: string | null;
  expires_at: string | null;
  revoked: boolean;
  created_at: string;
}

export interface RedeemResult {
  status: 'valid' | 'invalid' | 'expired' | 'revoked' | 'bound' | 'error';
  type?: string;
  expires_at?: string | null;
  message?: string;
}

export async function adminRequest<T>(
  path: string,
  adminToken: string,
  options?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`${getApiUrl()}${path}`, {
    method: options?.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Token': adminToken,
    },
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `请求失败 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export function redeemKey(key: string, device: string): Promise<RedeemResult> {
  return fetch(`${getApiUrl()}/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, device }),
  }).then((res) => {
    if (!res.ok) return { status: 'error' as const, message: `请求失败 (${res.status})` };
    return res.json() as Promise<RedeemResult>;
  });
}
