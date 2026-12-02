# KeyGate 密钥管理

这是一个 React + Vite 管理页面，Supabase Edge Function 提供密钥管理 API。

## 本地预览

1. 复制 `.env.example` 为 `.env`。
2. 在 `.env` 中填写 Supabase 项目 URL。
3. 运行 `npm ci`，然后运行 `npm run dev`。

不要把 `.env`、service-role key、管理口令或真实兑换码提交到 GitHub。这个管理页直接请求已部署的 Supabase Edge Function，不需要把任何 service-role key 放进前端。

## 目录说明

- `src/App.tsx`：登录、统计、生成/筛选/作废密钥等页面逻辑。
- `src/index.css`：管理台主题与响应式样式。
- `src/lib/api.ts`：浏览器调用 Supabase Edge Function 的接口封装。
- `supabase/functions/license-api/index.ts`：Supabase 上运行的服务端 API。
- `supabase/migrations/`：创建密钥表和管理配置表的数据库迁移。
- `index.html`：网页入口与页面元信息。
- `vite.config.ts`、`tsconfig.json`：构建与 TypeScript 配置。
- GitHub Pages 只托管前端。Edge Function 和数据库仍须单独部署到 Supabase；部署前端时填写其项目 URL。

GitHub Pages 只托管前端文件，不运行 Supabase API。把此目录中的文件放在**新仓库根目录**；`.github/workflows/pages.yml` 会在推送到 `main` 后构建并发布页面。首次部署时，在 GitHub 仓库 **Settings → Pages** 将发布来源设为 **GitHub Actions**。再到 **Settings → Secrets and variables → Actions → Variables** 添加：

- `VITE_SUPABASE_URL`：Supabase 项目 URL。
