export const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export const errorMessage = (payload: any, fallback: string): string => {
  const err = payload?.error;
  if (typeof err === "string" && err) return err;
  if (Array.isArray(err) && err[0]?.message) return String(err[0].message);
  return fallback;
};

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}/_api/${path}`);
  let payload: any;
  try {
    const data = await res.json();
    payload = data?.json ?? data;
  } catch {
    payload = undefined;
  }
  if (!res.ok) throw new Error(errorMessage(payload, "Could not load this page. Please try again."));
  return payload as T;
}
