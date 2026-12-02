/*
# 密钥兑换系统 - 创建 license_keys 表

1. 新表说明
- `license_keys`：存储所有生成的兑换密钥
  - `id`：唯一标识（自动生成）
  - `key`：密钥字符串（唯一，格式如 XXXX-XXXX-XXXX-XXXX）
  - `type`：密钥类型，"monthly"（一个月）或 "permanent"（永久）
  - `duration_days`：有效天数，月卡 30，永久为空（永不过期）
  - `bound_device`：绑定的设备标识（首次激活时记录，防止一码多用）
  - `activated_at`：首次激活时间（未激活为空）
  - `expires_at`：到期时间（激活时间 + 30 天，永久密钥为空）
  - `revoked`：是否已作废（管理页面手动作废）
  - `created_at`：创建时间

2. 安全设置
- 启用 RLS 行级安全。
- 密钥表不暴露给浏览器直接访问；所有读写都通过 Edge Function（用 service_role 权限）完成，
  因此只授予 service_role 权限，anon / authenticated 一律无权限，防止别人绕过接口乱查乱改。

3. 附带说明
- 月卡密钥在激活时由服务器计算到期时间，到期后接口自动返回"已过期"，无需人工处理。
- "绑定设备"设计：同一密钥第一次激活时绑定设备号，之后只有该设备可用。
*/
CREATE TABLE IF NOT EXISTS license_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  type text NOT NULL CHECK (type IN ('monthly', 'permanent')),
  duration_days integer,
  bound_device text,
  activated_at timestamptz,
  expires_at timestamptz,
  revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE license_keys ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON license_keys TO service_role;

DROP POLICY IF EXISTS "service_role_full_access" ON license_keys;
CREATE POLICY "service_role_full_access"
ON license_keys
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);
