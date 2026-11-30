import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  NO_ACCESS,
  normalizePlan,
  selectedPlan,
  type AccessPlan,
  type AccessPlanKind,
  type AccessState,
} from "@/types/accessPlans";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

/**
 * An item's access plans (`access-plans/item`) and the student's access to it,
 * plus the plan picked on this screen. `planId` is what a buy button sends:
 * undefined while the item has one plan (the server then sells the main plan),
 * else the picked plan's id (null = the main plan). On a server without access
 * plans the call fails and the item reads as one No expiry plan.
 */
export function useItemAccessPlans(kind: AccessPlanKind, id: number | null | undefined) {
  const { token } = useAuth();
  const [plans, setPlans] = useState<AccessPlan[]>([]);
  const [access, setAccess] = useState<AccessState>(NO_ACCESS);
  const [loaded, setLoaded] = useState(false);
  const [chosenId, setChosenId] = useState<number | null | undefined>(undefined);

  /** Resolves to the fresh access state, or null when it could not be read. */
  const load = useCallback(async (): Promise<AccessState | null> => {
    if (!id || id <= 0) return null;
    try {
      const query = `contentType=${kind}&contentId=${id}`;
      const res = await fetch(`${BASE_URL}/_api/access-plans/item?${query}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json().catch(() => null);
      const payload = data?.json || data;
      if (!res.ok || !payload || payload.error) return null;
      setPlans(Array.isArray(payload.plans) ? payload.plans.map(normalizePlan) : []);
      const a = payload.access;
      const next: AccessState = a
        ? {
            owned: !!a.owned,
            active: !!a.active,
            expiresAt: a.expiresAt ? String(a.expiresAt) : null,
            lifetime: !!a.lifetime,
          }
        : NO_ACCESS;
      setAccess(next);
      return next;
    } catch {
      // Older server or offline: the item sells as before.
      return null;
    } finally {
      setLoaded(true);
    }
  }, [kind, id, token]);

  useEffect(() => {
    load();
  }, [load]);

  const plan = selectedPlan(plans, chosenId);
  const multiple = plans.length > 1;

  return {
    plans,
    access,
    loaded,
    /** The plan the price and buy buttons use; null when the item has no plans. */
    plan,
    chosenId,
    choose: (planId: number | null) => setChosenId(planId),
    multiple,
    planId: multiple ? (plan?.id ?? null) : undefined,
    /** Time-limited access that is still running. */
    renewable: access.active && !access.lifetime && !!access.expiresAt,
    /** Access that ran out. */
    ended: access.owned && !access.active && !!access.expiresAt,
    refresh: load,
  };
}

export type ItemAccessPlans = ReturnType<typeof useItemAccessPlans>;
