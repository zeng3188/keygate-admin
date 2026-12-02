import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey, X-Admin-Token",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function supabaseAdmin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

// 管理口令以 SHA-256 哈希形式存在 admin_config 表里，这里边查边比对
async function isAdmin(req: Request): Promise<boolean> {
  const token = req.headers.get("X-Admin-Token") ?? "";
  if (!token) return false;
  const data = new TextEncoder().encode(token);
  const digestBuffer = await crypto.subtle.digest("SHA-256", data);
  const hash = Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const db = supabaseAdmin();
  const { data: row } = await db
    .from("admin_config")
    .select("admin_token_hash")
    .eq("id", 1)
    .maybeSingle();
  return !!row && row.admin_token_hash === hash;
}

// 生成形如 XXXX-XXXX-XXXX-XXXX 的密钥（去掉易混淆的 0O1I）
const CHARSET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function generateKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const chars = Array.from(bytes, (byte) => CHARSET[byte & 31]);
  return [0, 4, 8, 12].map((start) => chars.slice(start, start + 4).join("")).join("-");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const route = url.pathname.replace(/^\/license-api/, "").replace(/\/$/, "");
    const db = supabaseAdmin();

    // ---------- 管理接口：需要 X-Admin-Token ----------
    if (route === "/admin/keys" && req.method === "GET") {
      if (!(await isAdmin(req))) return json({ error: "unauthorized" }, 401);
      const { data, error } = await db
        .from("license_keys")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) return json({ error: error.message }, 500);
      return json({ keys: data ?? [] });
    }

    if (route === "/admin/keys" && req.method === "POST") {
      if (!(await isAdmin(req))) return json({ error: "unauthorized" }, 401);
      const body = await req.json().catch(() => null);
      const type = body?.type === "permanent" ? "permanent" : "monthly";
      const count = Math.min(Math.max(parseInt(body?.count, 10) || 1, 1), 100);
      const rows = Array.from({ length: count }, () => ({
        key: generateKey(),
        type,
        duration_days: type === "monthly" ? 30 : null,
      }));
      const { data, error } = await db.from("license_keys").insert(rows).select("key, type");
      if (error) return json({ error: error.message }, 500);
      return json({ keys: data ?? [] });
    }

    if (route === "/admin/keys/revoke" && req.method === "POST") {
      if (!(await isAdmin(req))) return json({ error: "unauthorized" }, 401);
      const body = await req.json().catch(() => null);
      const key = String(body?.key ?? "").trim().toUpperCase();
      if (!key) return json({ error: "missing key" }, 400);
      const { error } = await db.from("license_keys").update({ revoked: true }).eq("key", key);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    // ---------- 插件调用的兑换/验证接口：公开 ----------
    if (route === "/redeem" && req.method === "POST") {
      const body = await req.json().catch(() => null);
      const key = String(body?.key ?? "").trim().toUpperCase();
      const device = String(body?.device ?? "").trim();
      if (!key || !device) return json({ status: "invalid", message: "missing key or device" }, 400);

      const { data: row, error } = await db
        .from("license_keys")
        .select("*")
        .eq("key", key)
        .maybeSingle();
      if (error) return json({ status: "error", message: error.message }, 500);
      if (!row) return json({ status: "invalid", message: "key not found" });

      if (row.revoked) return json({ status: "revoked", message: "key revoked" });

      // 首次激活：绑定设备并计算到期时间
      if (!row.activated_at) {
        if (row.bound_device && row.bound_device !== device)
          return json({ status: "bound", message: "bound to another device" });
        const expiresAt =
          row.type === "monthly"
            ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
            : null;
        const { error: updateError } = await db
          .from("license_keys")
          .update({ bound_device: device, activated_at: new Date().toISOString(), expires_at: expiresAt })
          .eq("key", key);
        if (updateError) return json({ status: "error", message: updateError.message }, 500);
        return json({ status: "valid", type: row.type, expires_at: expiresAt });
      }

      // 已激活：检查设备绑定
      if (row.bound_device !== device)
        return json({ status: "bound", message: "bound to another device" });

      // 已激活：检查是否过期
      if (row.expires_at && new Date(row.expires_at).getTime() < Date.now())
        return json({ status: "expired", message: "key expired", expires_at: row.expires_at });

      return json({ status: "valid", type: row.type, expires_at: row.expires_at });
    }

    return json({ error: "not found" }, 404);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "unknown error" }, 500);
  }
});
