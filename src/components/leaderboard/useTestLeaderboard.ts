import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type { LeaderboardResponse } from "@/types/tests-extra";
import { TestsApiError, testsGet } from "./api";

export type LeaderboardState = {
  data: LeaderboardResponse | null;
  loading: boolean;
  // Set when the server refuses this paper's rankings to the student.
  locked: string | null;
  error: string | null;
  reload: () => void;
};

export function useTestLeaderboard(testItemId: number): LeaderboardState {
  const { token, invalidateSession } = useAuth();
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token || !testItemId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setLocked(null);
    try {
      const payload = await testsGet<LeaderboardResponse>(
        `tests/leaderboard?testItemId=${testItemId}`,
        token,
      );
      setData({
        leaderboard: payload.leaderboard ?? [],
        currentUserBestRank: payload.currentUserBestRank ?? null,
      });
    } catch (e) {
      if (e instanceof TestsApiError && e.authFailed) {
        await invalidateSession();
        return;
      }
      if (e instanceof TestsApiError && e.status === 403) {
        setLocked(e.message);
      } else {
        setError("Check your connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  }, [token, testItemId, invalidateSession]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, locked, error, reload: load };
}
