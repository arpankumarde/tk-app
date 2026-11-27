import { isAuthError } from "@/utils/authError";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export class TestsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly authFailed: boolean,
  ) {
    super(message);
    this.name = "TestsApiError";
  }
}

const messageOf = (payload: any, fallback: string): string => {
  if (typeof payload?.error === "string" && payload.error) return payload.error;
  if (Array.isArray(payload?.error) && payload.error[0]?.message) {
    return payload.error[0].message;
  }
  return fallback;
};

// The leaderboard answers 403 for a series the student may not see, which is
// not a dead session, so only 401 and the "Not authenticated" markers count.
export async function testsGet<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${BASE_URL}/_api/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const payload = data?.json ?? data;
  if (!res.ok) {
    const authFailed =
      res.status === 401 || (res.status !== 403 && isAuthError(res.status, payload));
    throw new TestsApiError(
      messageOf(payload, `Request failed (${res.status})`),
      res.status,
      authFailed,
    );
  }
  return payload as T;
}
