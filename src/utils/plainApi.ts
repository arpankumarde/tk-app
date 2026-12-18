import { LiveApiError, apiErrorMessage } from "@/utils/liveApi";
import { isAuthErrorBody } from "@/utils/authError";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

/**
 * POST for the few endpoints that take and return plain JSON with no superjson
 * `{ json }` wrapper: student/saved-questions and series-folders.
 * They refuse with an empty body, so only the status says why.
 */
export async function plainPost<T>(
  path: string,
  body: unknown,
  token?: string | null,
): Promise<T> {
  const response = await fetch(`${BASE_URL}/_api/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    credentials: "omit",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new LiveApiError(
      apiErrorMessage(data, `Request failed (${response.status})`),
      response.status,
      isAuthErrorBody(data),
    );
  }
  return data as T;
}
