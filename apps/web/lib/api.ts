const API_BASE = "/api-proxy";

export function getStoredAuth(): { token: string | null; orgId: string | null } {
  if (typeof window === "undefined") return { token: null, orgId: null };
  return {
    token: window.localStorage.getItem("ft_token"),
    orgId: window.localStorage.getItem("ft_org_id"),
  };
}

export function setStoredAuth(token: string, orgId?: string | null) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("ft_token", token);
  if (orgId) {
    window.localStorage.setItem("ft_org_id", orgId);
  }
}

export function clearStoredAuth() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem("ft_token");
  window.localStorage.removeItem("ft_org_id");
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipOrgHeader?: boolean } = {}
): Promise<T> {
  const { token, orgId } = getStoredAuth();
  const headers = new Headers(options.headers || {});

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!options.skipOrgHeader && orgId && !headers.has("X-Organization-Id")) {
    headers.set("X-Organization-Id", orgId);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        const errData = await res.json();
        msg = errData.detail || errData.message || msg;
      } catch {
        // ignore json parse error
      }
    } else if (res.status >= 502) {
      msg =
        "Backend API is unreachable. Ensure the FastAPI service is running and BACKEND_API_URL / NEXT_PUBLIC_API_URL is configured.";
    }
    throw new ApiError(msg, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}
