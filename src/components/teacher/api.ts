import type { FollowResult, LikeResult } from "@/types/organisation";
import { isAuthError } from "@/utils/authError";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export class SocialApiError extends Error {
  authFailed: boolean;
  constructor(message: string, authFailed: boolean) {
    super(message);
    this.authFailed = authFailed;
  }
}

const errorText = (payload: any): string | null => {
  if (!payload) return null;
  if (typeof payload.error === "string") return payload.error;
  if (Array.isArray(payload.error)) return payload.error[0]?.message ?? null;
  return null;
};

export async function socialRequest<T>(
  path: string,
  token: string | null,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/_api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify({ json: body }) }),
  });
  const data = await res.json().catch(() => null);
  const payload = data?.json ?? data;
  if (!res.ok) {
    // A 403 here is a role refusal ("Only students can ..."), not a dead session.
    const authFailed = !!token && res.status !== 403 && isAuthError(res.status, payload);
    throw new SocialApiError(errorText(payload) || "Something went wrong. Please try again.", authFailed);
  }
  return payload as T;
}

export const followTeacher = (token: string, teacherId: number, follow: boolean) =>
  socialRequest<FollowResult>("teachers/follow", token, { teacherId, follow });

export const likePost = (token: string, postId: number) =>
  socialRequest<LikeResult>("teachers/posts/like", token, { postId });
