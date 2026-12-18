import { useAuth } from "@/context/AuthContext";
import type { BundlePaymentData, EnrolledBundle } from "@/types/bundle";
import type { CashfreeSession } from "@/types/live";
import { isAuthError } from "@/utils/authError";
import { clientHeaders, trackingHeaders } from "@/utils/clientHeaders";
import { useCallback, useState } from "react";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export type BundlePurchaseResult =
  | { status: "free" }
  | { status: "paid"; paymentData: BundlePaymentData }
  | { status: "cashfree"; session: CashfreeSession }
  | { status: "alreadyEnrolled" }
  | { status: "error"; message: string };

export interface PromoPreview {
  valid: boolean;
  message: string;
  discountAmount: number;
  promoCodeId: number | null;
}

export interface BundleItemAccess {
  enrolled: boolean;
  /** Items the bundle grants that aren't unlocked yet (see notes on free bundles). */
  lockedCount: number;
}

const readError = (payload: any, fallback: string): string => {
  const err = payload?.error;
  if (Array.isArray(err))
    return err.map((e: any) => e?.message ?? String(e)).join(", ");
  if (typeof err === "string") return err;
  return payload?.details || payload?.message || fallback;
};

/**
 * Bundle checkout. Bundles never go through the cart — the backend has no
 * `bundleId` on cart items — so this is always a single-item direct checkout.
 *
 * The gateway is whichever admin Settings names. With PayU, payment works like
 * the cart's: the PayU form is posted from a WebView, a `testkart://` deep link
 * is intercepted when the callback sends one, and
 * `payment/payu/verify-and-complete` (via `CartContext.verifyPayment`) settles
 * the result by txnid otherwise. With Cashfree, `purchase` returns a session for
 * `CashfreeCheckout`. Two ways in:
 *  - no promo code: `POST /_api/bundles/purchase` returns the PayU field set
 *    we post ourselves, or a Cashfree session.
 *  - promo code applied, or an access plan other than the main one picked:
 *    `GET /_api/payment/payu/bundle-redirect`, the only endpoint that redeems a
 *    promo code against a bundle or takes a `planId` (`purchase` sells the
 *    main plan only). It answers
 *    with an HTML page that opens PayU or Cashfree, so it is loaded in the
 *    WebView; Cashfree ends at `/_api/payment/cashfree/return?order_id=`.
 */
export const useBundleCheckout = () => {
  const { token, invalidateSession } = useAuth();
  const [purchasing, setPurchasing] = useState(false);
  const [validatingPromo, setValidatingPromo] = useState(false);

  /** `useTcoins` pays part of a paid bundle with Tcoins. Never sent with a promo code. */
  const purchase = useCallback(
    async (
      bundleId: number,
      useTcoins = false,
    ): Promise<BundlePurchaseResult> => {
      if (!token)
        return { status: "error", message: "Please log in to continue" };

      try {
        setPurchasing(true);
        const response = await fetch(`${BASE_URL}/_api/bundles/purchase`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...trackingHeaders(),
          },
          credentials: "omit",
          body: JSON.stringify({
            json: useTcoins ? { bundleId, useTcoins } : { bundleId },
          }),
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
            message: readError(payload, "Failed to start this purchase"),
          };
        }

        if (payload?.isFree) return { status: "free" };

        // The server picks the gateway (admin Settings); Cashfree comes back as a session.
        if (payload?.cashfree?.paymentSessionId) {
          return { status: "cashfree", session: payload.cashfree as CashfreeSession };
        }

        const paymentData = payload?.paymentData;
        if (!paymentData?.payuUrl || !paymentData?.hash) {
          return {
            status: "error",
            message: "Payment could not be initiated. Please try again.",
          };
        }

        return {
          status: "paid",
          paymentData: paymentData as BundlePaymentData,
        };
      } catch (error) {
        console.error("Error starting bundle purchase:", error);
        return { status: "error", message: "Something went wrong" };
      } finally {
        setPurchasing(false);
      }
    },
    [token, invalidateSession],
  );

  /** Previews a promo discount. Redemption happens server-side at checkout. */
  const validatePromo = useCallback(
    async (
      bundleId: number,
      price: number,
      code: string,
    ): Promise<PromoPreview> => {
      if (!token)
        return {
          valid: false,
          message: "Please log in to use a promo code",
          discountAmount: 0,
          promoCodeId: null,
        };

      try {
        setValidatingPromo(true);
        const response = await fetch(`${BASE_URL}/_api/promo-codes/validate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            json: {
              code,
              items: [{ id: bundleId, type: "bundle", price }],
              totalAmount: price,
            },
          }),
        });

        const data = await response.json().catch(() => null);
        const payload = data?.json || data;

        if (isAuthError(response.status, payload)) {
          await invalidateSession();
          return {
            valid: false,
            message: "Your session expired. Please log in again.",
            discountAmount: 0,
            promoCodeId: null,
          };
        }

        if (!response.ok || !payload?.valid) {
          return {
            valid: false,
            message:
              payload?.message || readError(payload, "Invalid promo code"),
            discountAmount: 0,
            promoCodeId: null,
          };
        }

        const discountAmount = payload.discountAmount ?? 0;
        return {
          valid: true,
          message:
            payload.message || `Promo applied! You saved ₹${discountAmount}`,
          discountAmount,
          promoCodeId: payload.promoCodeId ?? null,
        };
      } catch (error) {
        console.error("Error validating promo code:", error);
        return {
          valid: false,
          message: "Failed to apply promo code",
          discountAmount: 0,
          promoCodeId: null,
        };
      } finally {
        setValidatingPromo(false);
      }
    },
    [token, invalidateSession],
  );

  /**
   * WebView source for the server checkout page. `planId` null or left out buys
   * the main plan; `useTcoins` is ignored by the server when a promo code is set.
   */
  const buildRedirectSource = useCallback(
    (
      bundleId: number,
      promoCodeId?: number | null,
      opts?: { planId?: number | null; useTcoins?: boolean },
    ) => ({
      uri:
        `${BASE_URL}/_api/payment/payu/bundle-redirect?bundleId=${bundleId}` +
        (promoCodeId != null
          ? `&promoCodeId=${promoCodeId}`
          : opts?.useTcoins
            ? "&useTcoins=1"
            : "") +
        (opts?.planId != null ? `&planId=${opts.planId}` : ""),
      headers: token
        ? { Authorization: `Bearer ${token}`, ...clientHeaders() }
        : clientHeaders(),
    }),
    [token],
  );

  /**
   * A bundle enrollment is supposed to fan out into per-item enrollments. The
   * free-bundle branch of `purchase` is known to skip that fan-out, so after a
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

  /**
   * The newest unpaid order for this bundle, or null. The server checkout page
   * creates its order itself and never tells the app the id; `orders/list`
   * (newest first) names a bundle order after the bundle, which is all there
   * is to match on. Verifying an order only completes it when the gateway
   * confirms the money, so a wrong match changes nothing.
   */
  const findPendingOrder = useCallback(
    async (bundleTitle: string): Promise<number | null> => {
      if (!token) return null;

      try {
        const response = await fetch(`${BASE_URL}/_api/orders/list`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => null);
        const payload = data?.json || data;
        if (!response.ok || !Array.isArray(payload?.orders)) return null;
        const match = payload.orders.find(
          (order: any) =>
            order?.status === "pending" && order?.title === bundleTitle,
        );
        return match ? Number(match.id) : null;
      } catch (error) {
        console.error("Error finding the bundle order:", error);
        return null;
      }
    },
    [token],
  );

  return {
    purchasing,
    validatingPromo,
    purchase,
    validatePromo,
    buildRedirectSource,
    checkItemAccess,
    findPendingOrder,
  };
};

export default useBundleCheckout;
