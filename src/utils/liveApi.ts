import { isAuthError } from "@/utils/authError";
import { trackingHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export class LiveApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly authFailed: boolean,
  ) {
    super(message);
    this.name = "LiveApiError";
  }
}

// The live class and checkout endpoints report the useful reason in `details`
// (purchases) or `error` (everything else), a string or an array of { message }.
export const apiErrorMessage = (payload: any, fallback: string): string => {
  if (!payload) return fallback;
  if (typeof payload.details === "string" && payload.details) {
    return payload.details;
  }
  if (typeof payload.error === "string" && payload.error) return payload.error;
  if (Array.isArray(payload.error) && payload.error[0]?.message) {
    return payload.error[0].message;
  }
  return fallback;
};

async function request<T>(
  path: string,
  init: { method: "GET" | "POST"; token?: string | null; body?: unknown },
): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  if (init.method === "POST") {
    headers["Content-Type"] = "application/json";
    Object.assign(headers, trackingHeaders());
  }

  const res = await fetch(`${BASE_URL}/_api/${path}`, {
    method: init.method,
    headers,
    body:
      init.method === "POST" ? JSON.stringify({ json: init.body ?? {} }) : undefined,
    credentials: "omit",
  });

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const payload = data?.json ?? data;

  if (!res.ok) {
    throw new LiveApiError(
      apiErrorMessage(payload, `Request failed (${res.status})`),
      res.status,
      isAuthError(res.status, payload),
    );
  }
  return payload as T;
}

export const liveGet = <T>(path: string, token?: string | null) =>
  request<T>(path, { method: "GET", token });

export const livePost = <T>(path: string, body: unknown, token: string) =>
  request<T>(path, { method: "POST", token, body });

// Teachers who take 1:1 classes or run a live course, for the "Teaches live" tag.
// Neither list is part of search or /homepage/data, and a failure only hides the tag.
export const loadLiveTeacherIds = async () => {
  const [tutors, courses] = await Promise.allSettled([
    liveGet<{ teachers: { id: number; mentorshipEnabled?: boolean; trialFrom?: number | null }[] }>(
      "experts/list?limit=48",
    ),
    liveGet<{ courses: { teacher?: { id: number } | null }[] }>("live-courses/list?limit=60"),
  ]);
  const ids = new Set<number>();
  if (tutors.status === "fulfilled") {
    for (const t of tutors.value.teachers ?? []) {
      if (t.mentorshipEnabled && t.trialFrom != null) ids.add(t.id);
    }
  }
  if (courses.status === "fulfilled") {
    for (const c of courses.value.courses ?? []) {
      if (c.teacher?.id != null) ids.add(c.teacher.id);
    }
  }
  return ids;
};

export const formatRupees = (amount: number) =>
  `₹${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;

export const classLengthName = (minutes: number) =>
  minutes <= 30 ? "Short class" : "Full class";

// Times are shown in the device's own zone, which for these students is IST.
export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

export const formatDayTime = (iso: string) =>
  `${formatDay(iso)}, ${formatTime(iso)}`;
