# Supabase 后端

GitHub Pages 只发布管理网页；`functions/license-api` 需要单独部署到 Supabase，数据库由 `migrations/` 创建。Edge Function 从 Supabase 的服务端环境变量读取 `SUPABASE_URL` 和 `SUPABASE_SERVICE_ROLE_KEY`。**不要把 service-role key 放进 GitHub、前端变量或 `.env.example`。**

## 初始化管理口令

迁移会创建 `admin_config` 表，但不会写入默认管理口令或默认哈希。首次设置时，为管理口令选择一个足够长且唯一的值，在本机 PowerShell 生成其 SHA-256 哈希：

```powershell
$token = Read-Host "输入新的管理口令"
$sha = [System.Security.Cryptography.SHA256]::Create()
$hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($token))).Replace("-", "").ToLowerInvariant()
$hash
```

在 Supabase SQL Editor 执行以下语句，将 `<上一步生成的哈希>` 替换为计算结果：

```sql
INSERT INTO public.admin_config (id, admin_token_hash)
VALUES (1, '<上一步生成的哈希>')
ON CONFLICT (id)
DO UPDATE SET admin_token_hash = EXCLUDED.admin_token_hash, updated_at = now();
```

管理网页登录时输入原始管理口令，不是 SHA-256 哈希。不要把口令或哈希提交到代码仓库。
