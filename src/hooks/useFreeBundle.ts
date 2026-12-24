import { useAuth } from "@/context/AuthContext";
import type { EnrolledBundle } from "@/types/bundle";
import { isAuthError } from "@/utils/authError";
import { trackingHeaders } from "@/utils/clientHeaders";
import { useCallback, useState } from "react";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export type FreeBundleResult =
  | { status: "free" }
  | { status: "alreadyEnrolled" }
  | { status: "error"; message: string };

export interface BundleItemAccess {
  enrolled: boolean;
  /** Items the bundle grants that aren't unlocked yet. */
  lockedCount: number;
}

const readError = (payload: any, fallback: string): string => {
  const err = payload?.error;
  if (Array.isArray(err))
    return err.map((e: any) => e?.message ?? String(e)).join(", ");
  if (typeof err === "string") return err;
  return payload?.details || payload?.message || fallback;
};

/** Claims a free bundle (`bundles/purchase`). Paid bundles are bought from the cart. */
export const useFreeBundle = () => {
  const { token, invalidateSession } = useAuth();
  const [claiming, setClaiming] = useState(false);

  const claim = useCallback(
    async (bundleId: number): Promise<FreeBundleResult> => {
      if (!token)
        return { status: "error", message: "Please log in to continue" };

      try {
        setClaiming(true);
        const response = await fetch(`${BASE_URL}/_api/bundles/purchase`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...trackingHeaders(),
          },
          credentials: "omit",
          body: JSON.stringify({ json: { bundleId } }),
        });

        const data = await response.json().catch(() => null);
        const payload = data?.json || data;

        if (response.status === 409) return { status: "alreadyEnrolled" };

        if (isAuthError(response.status, payload)) {
          await invalidateSession();
          return {
            status: "error",
            message: "Your session expired. Please log in again.",
          };
        }

        if (!response.ok || payload?.error) {
          return {
            status: "error",
            message: readError(payload, "Please try again."),
          };
        }

        if (payload?.isFree) return { status: "free" };
        return {
          status: "error",
          message: "This bundle is no longer free. Reload the page to see its price.",
        };
      } catch (error) {
        console.error("Error claiming a free bundle:", error);
        return { status: "error", message: "Something went wrong" };
      } finally {
        setClaiming(false);
      }
    },
    [token, invalidateSession],
  );

  /**
   * A bundle enrollment is supposed to fan out into per-item enrollments. The
   * free-bundle branch of `bundles/purchase` is known to skip that fan-out, so after a
   * free claim we check whether the contained items actually unlocked.
   */
  const checkItemAccess = useCallback(
    async (bundleId: number): Promise<BundleItemAccess> => {
      if (!token) return { enrolled: false, lockedCount: 0 };

      try {
        const response = await fetch(
          `${BASE_URL}/_api/student/bundles/enrolled`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const data = await response.json().catch(() => null);
        const payload = data?.json || data;
        const enrolledBundles: EnrolledBundle[] =
          payload?.enrolledBundles || [];
        const bundle = enrolledBundles.find((b) => b.id === bundleId);

        if (!bundle) return { enrolled: false, lockedCount: 0 };

        const lockedTests = (bundle.mockTests || []).filter(
          (t) => t.isEnrolled === false,
        ).length;
        const lockedProducts = (bundle.digitalProducts || []).filter(
          (p) => p.isPurchased === false,
        ).length;

        return { enrolled: true, lockedCount: lockedTests + lockedProducts };
      } catch (error) {
        console.error("Error checking bundle item access:", error);
        return { enrolled: false, lockedCount: 0 };
      }
    },
    [token],
  );

  return { claim, claiming, checkItemAccess };
};

export default useFreeBundle;
