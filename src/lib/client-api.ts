/** Minimal JSON client for the PulseHR REST API (browser side). */
export class ApiClientError extends Error {
  constructor(public code: string, message: string, public status: number, public details?: unknown) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
  });
  let json: { success?: boolean; data?: T; error?: { code: string; message: string; details?: unknown } } = {};
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok || json.success === false) {
    if (res.status === 401 && typeof window !== "undefined" && !url.includes("/api/auth/login")) {
      window.location.href = "/login";
    }
    throw new ApiClientError(json.error?.code ?? "ERROR", json.error?.message ?? `Request failed (${res.status})`, res.status, json.error?.details);
  }
  return json.data as T;
}
