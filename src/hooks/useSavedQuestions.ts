import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { plainPost } from "@/utils/plainApi";

const PATH = "student/saved-questions";

export const setQuestionSaved = (
  token: string,
  id: number,
  saved: boolean,
) => plainPost(PATH, { action: "set", id, saved }, token);

/** The ids of the questions this student has saved, for the Save Question button. */
export const useSavedQuestions = () => {
  const { token } = useAuth();
  const [ids, setIds] = useState<Set<number> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [failedId, setFailedId] = useState<number | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    plainPost<{ ids: number[] }>(PATH, { action: "ids" }, token)
      .then((data) => {
        setIds(new Set(data.ids));
        setLoadFailed(false);
      })
      .catch(() => setLoadFailed(true));
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (id: number) => {
    if (!token || !ids || pendingId !== null) return;
    const saved = !ids.has(id);
    setPendingId(id);
    setFailedId(null);
    try {
      await setQuestionSaved(token, id, saved);
      setIds((prev) => {
        const next = new Set(prev);
        if (saved) next.add(id);
        else next.delete(id);
        return next;
      });
    } catch {
      setFailedId(id);
    } finally {
      setPendingId(null);
    }
  };

  return { ids, loadFailed, pendingId, failedId, load, toggle };
};
