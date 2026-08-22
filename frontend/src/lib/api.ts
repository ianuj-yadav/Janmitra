"use client";

import { useAuthStore } from "@/store/auth";

import type {
  ChatStreamDone,
  ChatStreamMeta,
  ChatStreamSources,
} from "@/types";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function extractMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object") {
    const d = detail as Record<string, unknown>;
    // backend error envelope: { success: false, error: { code, message } }
    if (d.error && typeof d.error === "object") {
      const err = d.error as Record<string, unknown>;
      if (typeof err.message === "string") return err.message;
    }
    if (typeof d.message === "string") return d.message;
    if (typeof d.detail === "string") return d.detail;
  }
  return fallback;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  formData?: FormData;
  auth?: boolean; // attach bearer token (default true)
  signal?: AbortSignal;
}

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  const { refreshToken, setTokens, logout } = useAuthStore.getState();
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) {
      logout();
      return false;
    }
    const data = await res.json();
    setTokens(data.access_token, data.refresh_token);
    return true;
  } catch {
    return false;
  }
}

export async function api<T = unknown>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = "GET", body, formData, auth = true, signal } = options;

  const doFetch = async (): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (auth) {
      const token = useAuthStore.getState().accessToken;
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    if (body !== undefined && !formData) {
      headers["Content-Type"] = "application/json";
    }
    return fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal,
    });
  };

  let res: Response = await doFetch();

  // On 401: try to refresh the token once, then retry the request.
  if (res.status === 401 && auth) {
    if (!refreshInFlight) {
      refreshInFlight = tryRefresh().finally(() => {
        refreshInFlight = null;
      });
    }
    const refreshed = await refreshInFlight;
    if (refreshed) {
      res = await doFetch();
    } else {
      useAuthStore.getState().logout();
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
      throw new ApiError(401, "Session expired. Please sign in again.");
    }
  }

  if (!res.ok) {
    let detail: unknown = null;
    try {
      detail = await res.json();
    } catch {
      /* non-JSON error body */
    }
    const message = extractMessage(detail, `Request failed (${res.status})`);
    throw new ApiError(res.status, message, detail);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/* ------------------------------ helpers ------------------------------ */

export const getQuery = (params: Record<string, string | number | boolean | undefined | null>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

/* ---------------------------- SSE streaming ---------------------------- */

export interface ChatStreamCallbacks {
  onMeta?: (meta: ChatStreamMeta) => void;
  onDelta?: (text: string) => void;
  onSources?: (payload: ChatStreamSources) => void;
  onDone?: (payload: ChatStreamDone) => void;
}

/**
 * POST /ai/chat/stream and consume the `text/event-stream` response.
 * Events (in order): meta → delta* → sources → done.
 * Throws ApiError on network failure or non-200 so callers can fall back
 * to the non-streaming POST /ai/chat.
 */
export async function apiChatStream(
  body: { session_id?: string | null; message: string; language: string },
  callbacks: ChatStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };
  const token = useAuthStore.getState().accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/ai/chat/stream`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        session_id: body.session_id ?? undefined,
        message: body.message,
        language: body.language,
      }),
      signal,
    });
  } catch {
    throw new ApiError(0, "Network error while opening the answer stream");
  }

  if (!res.ok || !res.body) {
    let detail: unknown = null;
    try {
      detail = await res.json();
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, extractMessage(detail, `Request failed (${res.status})`), detail);
  }

  const dispatch = (eventName: string | null, dataStr: string) => {
    if (!dataStr) return;
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(dataStr) as Record<string, unknown>;
    } catch {
      return; // ignore malformed frames
    }
    const name =
      eventName ?? (typeof data.event === "string" ? data.event : null);
    switch (name) {
      case "meta":
        callbacks.onMeta?.(data as unknown as ChatStreamMeta);
        break;
      case "delta":
        if (typeof data.text === "string") callbacks.onDelta?.(data.text);
        break;
      case "sources":
        callbacks.onSources?.(data as unknown as ChatStreamSources);
        break;
      case "done":
        callbacks.onDone?.(data as unknown as ChatStreamDone);
        break;
      default:
        break; // ignore keep-alive / unknown events
    }
  };

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const consume = (chunk: string) => {
    // normalize CRLF so both \n\n and \r\n\r\n frame separators work
    buffer = (buffer + chunk).replace(/\r\n/g, "\n");
    let sep = buffer.indexOf("\n\n");
    while (sep !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      let eventName: string | null = null;
      const dataLines: string[] = [];
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).replace(/^ /, ""));
        }
      }
      dispatch(eventName, dataLines.join("\n"));
      sep = buffer.indexOf("\n\n");
    }
  };

  try {
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      consume(decoder.decode(value, { stream: true }));
    }
    consume(decoder.decode()); // flush the decoder
    if (buffer.trim()) consume("\n\n"); // flush a trailing frame without separator
  } finally {
    reader.releaseLock();
  }
}
