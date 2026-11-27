import { useAuth, type User } from "@/context/AuthContext";
import type { ExamFocusItem } from "@/types/exam";
import { isAuthError } from "@/utils/authError";
import { useCallback, useEffect, useState } from "react";
import { BASE_URL, errorMessage } from "./api";

type SessionUser = User & { examFocus?: ExamFocusItem[]; targetExams?: string[] | null };

// The saved exams ride on the session user (auth/session returns examFocus).
// The stored user can predate a save made on the web, so the session is re-read
// once when a screen using this mounts.
export function useExamFocus() {
  const { user, token, setAuth, refreshSession, invalidateSession } = useAuth();
  const focus = (user as SessionUser | null)?.examFocus ?? [];
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (token) refreshSession();
  }, [token, refreshSession]);

  const save = useCallback(
    async (examIds: number[]): Promise<{ ok: true } | { ok: false; message: string }> => {
      if (!token || !user) return { ok: false, message: "Please log in again." };
      setSaving(true);
      try {
        const res = await fetch(`${BASE_URL}/_api/exam-focus/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ json: { examIds } }),
        });
        let payload: any;
        try {
          const data = await res.json();
          payload = data?.json ?? data;
        } catch {
          payload = undefined;
        }
        if (isAuthError(res.status, payload)) {
          await invalidateSession();
          return { ok: false, message: "Your session has ended. Please log in again." };
        }
        if (!res.ok || !payload?.examFocus) {
          return { ok: false, message: errorMessage(payload, "Could not save your exams. Please try again.") };
        }
        const examFocus: ExamFocusItem[] = payload.examFocus;
        await setAuth(
          {
            ...(user as SessionUser),
            examFocus,
            targetExams: examFocus.map((e) => e.examName),
          } as User,
          token,
        );
        return { ok: true };
      } catch {
        return { ok: false, message: "Could not save your exams. Check your connection and try again." };
      } finally {
        setSaving(false);
      }
    },
    [token, user, setAuth, invalidateSession],
  );

  return { focus, signedIn: !!token, save, saving };
}
