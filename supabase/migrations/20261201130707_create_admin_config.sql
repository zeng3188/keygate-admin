/*
# 密钥兑换系统 - 创建 admin_config 表（存放管理口令）

管理口令只保存 SHA-256 哈希。此迁移不会插入默认口令；首次部署时，
请按 supabase/README.md 中的步骤设置新的管理口令哈希。
*/
CREATE TABLE IF NOT EXISTS admin_config (
  id integer PRIMARY KEY DEFAULT 1,
  admin_token_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE admin_config ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE ON admin_config TO service_role;

DROP POLICY IF EXISTS "service_role_admin_config" ON admin_config;
CREATE POLICY "service_role_admin_config"
ON admin_config
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);
