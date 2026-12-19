export const API_BASE = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export class AuthError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export function getStoredSessionTokens() {
  try {
    return JSON.parse(
      localStorage.getItem("chakravyuh_session_tokens") || "{}"
    );
  } catch {
    return {};
  }
}

export function saveSessionToken(sid, token) {
  if (!sid || !token) return;
  try {
    const map = getStoredSessionTokens();
    map[sid] = token;
    localStorage.setItem("chakravyuh_session_tokens", JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getRuntimeAdminKey() {
  try {
    return sessionStorage.getItem("chakravyuh_admin_key") || "";
  } catch {
    return "";
  }
}

export function setRuntimeAdminKey(val) {
  try {
    const trimmed = String(val || "").trim();
    if (trimmed) {
      sessionStorage.setItem("chakravyuh_admin_key", trimmed);
    } else {
      sessionStorage.removeItem("chakravyuh_admin_key");
    }
  } catch {
    // ignore storage errors
  }
}

export function buildAuthHeaders({
  sessionId = null,
  sessionToken = null,
  includeJsonContentType = true,
} = {}) {
  const headers = {};
  if (includeJsonContentType) {
    headers["Content-Type"] = "application/json";
  }
  const tok =
    sessionToken || (sessionId ? getStoredSessionTokens()[sessionId] : null);
  if (tok) {
    headers["X-Session-Token"] = tok;
  }
  const adminKey = getRuntimeAdminKey();
  if (adminKey) {
    headers["X-Admin-Key"] = adminKey;
  }
  return headers;
}

export async function apiFetch(
  path,
  {
    sessionId = null,
    sessionToken = null,
    headers = {},
    timeoutMs = 20000,
    ...options
  } = {}
) {
  const authHeaders = buildAuthHeaders({
    sessionId,
    sessionToken,
    includeJsonContentType: Boolean(options.body),
  });

  const controller = new AbortController();
  const timeoutId =
    timeoutMs > 0
      ? setTimeout(() => controller.abort(new Error("timeout")), timeoutMs)
      : null;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: options.signal || controller.signal,
      headers: {
        ...authHeaders,
        ...headers,
      },
    });
  } catch (err) {
    if (controller.signal.aborted && !options.signal?.aborted) {
      throw new Error(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s.`
      );
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (res.status === 401 || res.status === 403) {
    const errBody = await res.json().catch(() => ({}));
    throw new AuthError(
      res.status,
      errBody.detail || `Authentication required (HTTP ${res.status})`
    );
  }
  return res;
}
