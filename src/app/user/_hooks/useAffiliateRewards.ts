import type { AffiliateRewards } from "@/types/affiliate";
import { liveGet } from "@/utils/liveApi";
import { useCallback, useEffect, useState } from "react";

export function useAffiliateRewards(token: string | null) {
  const [rewards, setRewards] = useState<AffiliateRewards | null>(null);
  const [error, setError] = useState(false);

  const refetch = useCallback(() => {
    if (!token) return Promise.resolve();
    return liveGet<AffiliateRewards>("student/affiliate/rewards", token)
      .then((next) => {
        setRewards(next);
        setError(false);
      })
      .catch(() => setError(true));
  }, [token]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return { rewards, error, refetch };
}
