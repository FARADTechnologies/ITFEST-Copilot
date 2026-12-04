import type { FieldErr } from "./types";

export interface ApiResult<T> {
  ok: boolean;
  offline: boolean;
  status: number;
  data: T | null;
  errors: FieldErr[];
}

/** Same-origin calls to the FastAPI backend; the planner logic lives there, not here. */
export async function api<T>(path: string, body?: unknown): Promise<ApiResult<T>> {
  const options: RequestInit =
    body === undefined
      ? {}
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  let response: Response;
  try {
    response = await fetch(path, options);
  } catch {
    return { ok: false, offline: true, status: 0, data: null, errors: [] };
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (response.status === 422 && data && Array.isArray((data as { errors?: unknown }).errors)) {
    return { ok: false, offline: false, status: 422, data: null, errors: (data as { errors: FieldErr[] }).errors };
  }
  if (!response.ok) {
    return {
      ok: false,
      offline: false,
      status: response.status,
      data: null,
      errors: [{ field: "body", message: `The planner returned HTTP ${response.status}.` }],
    };
  }
  return { ok: true, offline: false, status: response.status, data: data as T, errors: [] };
}
