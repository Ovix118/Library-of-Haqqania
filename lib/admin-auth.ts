export const ADMIN_SESSION_COOKIE = "haqqania_admin_token";

export type AdminVerifyResult =
  | { ok: true; userId: string; email: string }
  | { ok: false; status: 401 | 403 | 503; message: string };

function getAllowedAdminEmails(): Set<string> | null {
  const raw = process.env.ADMIN_EMAILS?.trim();
  if (!raw) return null;
  const list = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.length > 0 ? new Set(list) : null;
}

/**
 * Verifies a Supabase JWT server-side (Edge & Node runtime compatible):
 * 1. Fails closed if Supabase env vars are missing.
 * 2. Validates the JWT with Supabase Auth (/auth/v1/user).
 * 3. Confirms the user passes the PostgreSQL `is_admin()` RPC check.
 * 4. If `ADMIN_EMAILS` is set in server env, enforces explicit email allowlist membership.
 */
export async function verifySupabaseAdminToken(
  token: string | null | undefined
): Promise<AdminVerifyResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 503,
      message: "Authentication service is not configured.",
    };
  }

  const cleanToken = token?.trim();
  if (!cleanToken || cleanToken.length > 8192 || /[\r\n\s]/.test(cleanToken)) {
    return {
      ok: false,
      status: 401,
      message: "Librarian sign-in required.",
    };
  }

  const headers = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${cleanToken}`,
  };

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    if (!userRes.ok) {
      return {
        ok: false,
        status: 401,
        message: "Invalid or expired librarian session.",
      };
    }

    const user = (await userRes.json()) as { id?: string; email?: string | null };
    const userId = typeof user?.id === "string" ? user.id : "";
    const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";

    if (!userId || !email) {
      return {
        ok: false,
        status: 401,
        message: "Invalid librarian account.",
      };
    }

    const allowlist = getAllowedAdminEmails();
    if (allowlist && !allowlist.has(email)) {
      return {
        ok: false,
        status: 403,
        message: "This account is not on the authorized librarian allowlist.",
      };
    }

    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/is_admin`, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
    });

    if (!rpcRes.ok) {
      return {
        ok: false,
        status: 403,
        message: "Could not verify librarian permissions.",
      };
    }

    const isAdmin = await rpcRes.json();
    if (isAdmin !== true) {
      return {
        ok: false,
        status: 403,
        message: "Only authorized librarians can access this resource.",
      };
    }

    return { ok: true, userId, email };
  } catch {
    return {
      ok: false,
      status: 401,
      message: "Could not verify librarian session.",
    };
  }
}
