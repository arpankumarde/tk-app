import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { useAuth } from "./AuthContext";
import { isAuthError, isAuthErrorBody } from "@/utils/authError";
import { trackingHeaders } from "@/utils/clientHeaders";
import { apiErrorMessage } from "@/utils/liveApi";
import type { CashfreeSession } from "@/types/live";
import { normalizePlan, type AccessPlan } from "@/types/accessPlans";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export interface CartItem {
  id: number;
  resourceId: number;
  type: "test" | "course" | "digitalProduct";
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  teacherName: string;
  price: number;
  originalPrice: number;
  discount: number;
  /** The access plan this line buys (null = the item's main plan); price is that plan's. */
  accessPlanId: number | null;
  /** null = No expiry. */
  accessMonths: number | null;
  /** Every plan the item offers, shortest first; empty when it has only its main plan. */
  plans: AccessPlan[];
  /** The current end of time-limited access the student already has; paying extends it. */
  renewsUntil: string | null;
}

/** An automatic teacher offer. Checkout applies it by itself unless Tcoins are used. */
export interface TeacherOffer {
  promoCodeId: number;
  code: string;
  discountAmount: number;
}

/** A Testkart coupon the student can pick (cart/quote `coupons`), priced against this cart. */
export interface PickableCoupon {
  promoCodeId: number;
  code: string;
  source: "spin" | "platform";
  discountType: "percentage" | "fixed";
  discountValue: number;
  minOrderValue: number | null;
  maxDiscountAmount: number | null;
  expiresAt: string | null;
  /** What it would take off, or null when it cannot apply (see reason). */
  estimate: number | null;
  reason: string | null;
}

export interface CartData {
  items: CartItem[];
  subtotal: number;
  /** Sale prices against list prices. */
  itemDiscount: number;
  /** The automatic teacher offers, as the server charges them. */
  teacherDiscount: number;
  teacherOffers: TeacherOffer[];
  promoDiscount: number;
  discount: number;
  total: number;
  itemCount: number;
}

interface CartContextType {
  cart: CartData;
  loading: boolean;
  itemCount: number;
  refreshCart: (silent?: boolean) => Promise<void>;
  removeItem: (itemId: number) => Promise<void>;
  applyPromoCode: (
    code: string,
  ) => Promise<{ success: boolean; message: string }>;
  applyCoupon: (
    promoCodeId: number,
  ) => Promise<{ success: boolean; message: string }>;
  coupons: PickableCoupon[];
  clearPromo: () => void;
  appliedPromoCode: string | null;
  /** `cartItemKey` values of the items the applied promo code covers. */
  eligibleItemKeys: string[];
  /** `useTcoins` pays part of the order with Tcoins; Tcoins replace every coupon, teacher offers included. */
  initiatePayment: (useTcoins?: boolean) => Promise<any>;
  verifyPayment: (params: any) => Promise<any>;
  walletPurchase: (useTcoins?: boolean) => Promise<{
    success: boolean;
    orderId?: number;
    walletBalanceAfter?: number;
    amountDeducted?: number;
    error?: string;
  }>;
}

const roundPaise = (amount: number) => Math.round(amount * 100) / 100;

export const cartItemKey = (item: Pick<CartItem, "type" | "resourceId">) =>
  `${item.type}:${item.resourceId}`;

const toOffers = (raw: unknown): TeacherOffer[] =>
  Array.isArray(raw)
    ? raw
        .filter((o) => o && Number(o.promoCodeId) > 0)
        .map((o) => ({
          promoCodeId: Number(o.promoCodeId),
          code: String(o.code ?? ""),
          discountAmount: Number(o.discountAmount) || 0,
        }))
    : [];

const computeTotals = (
  items: CartItem[],
  promoDiscount = 0,
  teacherOffers: TeacherOffer[] = [],
  teacherDiscount = teacherOffers.reduce((sum, o) => sum + o.discountAmount, 0),
): CartData => {
  const subtotal = roundPaise(
    items.reduce((sum, item) => sum + item.originalPrice, 0),
  );
  const itemDiscount = roundPaise(
    subtotal - items.reduce((sum, item) => sum + item.price, 0),
  );
  const discount = roundPaise(itemDiscount + teacherDiscount + promoDiscount);
  return {
    items,
    subtotal,
    itemDiscount,
    teacherDiscount: roundPaise(teacherDiscount),
    teacherOffers,
    promoDiscount,
    discount,
    total: Math.max(0, roundPaise(subtotal - discount)),
    itemCount: items.length,
  };
};

const EMPTY_CART = computeTotals([]);

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { token, invalidateSession } = useAuth();
  const [cart, setCart] = useState<CartData>(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [appliedPromoCodeId, setAppliedPromoCodeId] = useState<number | null>(
    null,
  );
  const [eligibleItemKeys, setEligibleItemKeys] = useState<string[]>([]);
  const [coupons, setCoupons] = useState<PickableCoupon[]>([]);
  // Read by fetchCart, which must not change identity when the promo does.
  const promoIdRef = useRef<number | null>(null);

  const setPromo = useCallback(
    (promo: { code: string; id: number; eligible: string[] } | null) => {
      promoIdRef.current = promo?.id ?? null;
      setAppliedPromoCode(promo?.code ?? null);
      setAppliedPromoCodeId(promo?.id ?? null);
      setEligibleItemKeys(promo?.eligible ?? []);
    },
    [],
  );

  /** `POST cart/quote`: the cart as checkout will charge it, the chosen coupon on top of the teacher offers. */
  const fetchQuote = useCallback(
    async (ref: { promoCodeId?: number; code?: string }) => {
      const response = await fetch(`${BASE_URL}/_api/cart/quote`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ json: ref }),
      });
      const data = await response.json().catch(() => null);
      const payload = data?.json || data;
      if (!response.ok || !payload || payload.error) {
        throw new Error(
          typeof payload?.error === "string"
            ? payload.error
            : "Could not price your cart. Please try again.",
        );
      }
      return payload;
    },
    [token],
  );

  const quoteTotals = (items: CartItem[], quote: any) =>
    computeTotals(
      items,
      Number(quote?.chosen?.discountAmount) || 0,
      toOffers(quote?.autoOffers),
      Number(quote?.teacherDiscount) || 0,
    );

  const quoteEligible = (quote: any): string[] =>
    Array.isArray(quote?.chosen?.eligibleItems)
      ? quote.chosen.eligibleItems.map((i: any) => `${i.kind}:${i.id}`)
      : [];

  const fetchCart = useCallback(
    async (silent = false) => {
      if (!token) {
        setCart(EMPTY_CART);
        setPromo(null);
        setCoupons([]);
        return;
      }

      try {
        if (!silent) setLoading(true);
        const response = await fetch(`${BASE_URL}/_api/cart/items`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json().catch(() => null);
        const payload = data?.json || data;

        // Expired token can surface as a non-401 "Not authenticated" body.
        if (isAuthError(response.status, payload)) {
          await invalidateSession();
          return;
        }

        if (!response.ok) throw new Error("Failed to fetch cart");

        const items: CartItem[] = (payload?.items || []).map((item: any) => {
          const originalPrice = Number(item.price ?? 0);
          const discountPrice = item.discountPrice == null ? null : Number(item.discountPrice);
          const finalPrice =
            discountPrice !== null && discountPrice < originalPrice ? discountPrice : originalPrice;
          return {
            id: item.cartItemId,
            resourceId:
              item.courseId || item.mockTestId || item.digitalProductId,
            type: item.type,
            title: item.title || "",
            slug: item.slug || "",
            thumbnailUrl: item.thumbnailImageUrl || item.thumbnailUrl || null,
            teacherName: item.teacherName || item.creatorName || "",
            price: finalPrice,
            originalPrice,
            discount: originalPrice - finalPrice,
            accessPlanId: item.accessPlanId == null ? null : Number(item.accessPlanId),
            accessMonths: item.accessMonths == null ? null : Number(item.accessMonths),
            plans: Array.isArray(item.plans) ? item.plans.map(normalizePlan) : [],
            renewsUntil: item.renewsUntil ? String(item.renewsUntil) : null,
          };
        });

        if (items.length === 0) {
          if (promoIdRef.current != null) setPromo(null);
          setCoupons([]);
          setCart(EMPTY_CART);
          return;
        }

        // The quote lists the coupons to pick from, and prices an applied code
        // again, since the cart may have changed under it.
        const promoId = promoIdRef.current;
        try {
          const quote = await fetchQuote(promoId != null ? { promoCodeId: promoId } : {});
          setCoupons(Array.isArray(quote.coupons) ? quote.coupons : []);
          if (promoId != null && quote.chosen?.promoCodeId === promoId) {
            setEligibleItemKeys(quoteEligible(quote));
            setCart(quoteTotals(items, quote));
            return;
          }
          if (promoId != null) setPromo(null);
          setCart(quoteTotals(items, { ...quote, chosen: null }));
          return;
        } catch (error) {
          console.error("Error pricing the cart:", error);
        }
        if (promoId != null) setPromo(null);
        setCart(computeTotals(items, 0, toOffers(payload?.autoCoupons)));
      } catch (error) {
        console.error("Error fetching cart:", error);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token, invalidateSession, fetchQuote, setPromo],
  );

  const removeItem = useCallback(
    async (itemId: number) => {
      if (!token) return;

      // The code was priced against the old item list, so it goes with the item.
      // Both are put back if the removal fails.
      const previous = {
        cart,
        promo:
          appliedPromoCode && appliedPromoCodeId != null
            ? { code: appliedPromoCode, id: appliedPromoCodeId, eligible: eligibleItemKeys }
            : null,
      };
      setPromo(null);
      setCart((prev) =>
        computeTotals(prev.items.filter((i) => i.id !== itemId)),
      );

      try {
        const response = await fetch(`${BASE_URL}/_api/cart/remove`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ json: { cartItemId: itemId } }),
        });

        if (!response.ok) throw new Error("Failed to remove item");

        await fetchCart(true);
      } catch (error) {
        console.error("Error removing cart item:", error);
        setPromo(previous.promo);
        setCart(previous.cart);
        await fetchCart(true);
      }
    },
    [
      token,
      fetchCart,
      cart,
      appliedPromoCode,
      appliedPromoCodeId,
      eligibleItemKeys,
      setPromo,
    ],
  );

  const applyRef = useCallback(
    async (ref: { code: string } | { promoCodeId: number }) => {
      if (!token) return { success: false, message: "Not authenticated" };

      try {
        const quote = await fetchQuote(
          "code" in ref ? { code: ref.code.trim() } : ref,
        );
        const chosen = quote.chosen;
        if (!chosen) {
          return {
            success: false,
            message: quote.chosenError || "This code cannot be used on this cart",
          };
        }

        setPromo({
          code: String(chosen.code).toUpperCase(),
          id: chosen.promoCodeId,
          eligible: quoteEligible(quote),
        });
        setCart((prev) => quoteTotals(prev.items, quote));

        const saving = `₹${(Number(chosen.discountAmount) || 0).toFixed(2)}`;
        const onTopOfOffer =
          toOffers(quote.autoOffers).length > 0 &&
          (chosen.replacesAutoOnItems?.length ?? 0) === 0;
        return {
          success: true,
          message: onTopOfOffer
            ? `Code applied. You save ${saving} more on top of the teacher offer.`
            : `Code applied. You save ${saving}.`,
        };
      } catch (error) {
        console.error("Error applying promo code:", error);
        return {
          success: false,
          message:
            error instanceof Error && error.message
              ? error.message
              : "Failed to apply promo code",
        };
      }
    },
    [token, fetchQuote, setPromo],
  );

  const applyPromoCode = useCallback(
    (code: string) => applyRef({ code }),
    [applyRef],
  );

  const applyCoupon = useCallback(
    (promoCodeId: number) => applyRef({ promoCodeId }),
    [applyRef],
  );

  const clearPromo = useCallback(() => {
    setPromo(null);
    void fetchCart(true);
  }, [setPromo, fetchCart]);

  // The server picks and prices the teacher offers itself; the ids only let it
  // stop when an offer changed since the cart was shown.
  const offerFields = useCallback(
    (useTcoins: boolean) => {
      const body: Record<string, any> = {};
      if (useTcoins) body.useTcoins = true;
      else if (appliedPromoCodeId != null) body.promoCodeId = appliedPromoCodeId;
      if (!useTcoins && cart.teacherOffers.length > 0) {
        body.autoPromoCodeIds = cart.teacherOffers.map((o) => o.promoCodeId);
      }
      return body;
    },
    [appliedPromoCodeId, cart.teacherOffers],
  );

  const initiatePayment = useCallback(async (useTcoins = false) => {
    if (!token) return { success: false, error: "Not authenticated" };

    try {
      const body: Record<string, any> = {
        deepLinkUrl: "testkart://payment/callback",
        ...offerFields(useTcoins),
      };

      const reqBody = { json: body };
      const response = await fetch(`${BASE_URL}/_api/payment/payu/initiate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...trackingHeaders(),
        },
        credentials: "omit",
        body: JSON.stringify(reqBody),
      });

      const data = await response.json().catch(() => null);
      const payload = data?.json || data;

      // This endpoint answers 403 for accounts that may not buy, so only the
      // body marker means the session is dead.
      if (isAuthErrorBody(payload)) {
        await invalidateSession();
        return {
          success: false,
          error: "Your session expired. Please log in again.",
        };
      }

      if (!response.ok || !payload || payload.error) {
        // A changed teacher offer: show the new prices before the student pays.
        void fetchCart(true);
        return {
          success: false,
          error: apiErrorMessage(payload, "Failed to initiate payment"),
        };
      }

      // Nothing left to pay (a full-discount coupon): the order is already complete.
      if (payload.gateway === "free") {
        return {
          success: true,
          gateway: "free" as const,
          orderId: payload.orderId as number,
        };
      }

      // The server picks the gateway (admin Settings); Cashfree comes back as a session.
      if (payload.gateway === "cashfree" && payload.cashfree) {
        return {
          success: true,
          gateway: "cashfree" as const,
          cashfree: payload.cashfree as CashfreeSession,
        };
      }

      return {
        success: true,
        gateway: "payu" as const,
        key: payload.key as string,
        txnid: payload.txnid as string,
        amount: payload.amount as string,
        productinfo: payload.productinfo as string,
        firstname: payload.firstname as string,
        email: payload.email as string,
        phone: payload.phone as string,
        surl: payload.surl as string,
        furl: payload.furl as string,
        hash: payload.hash as string,
        payuUrl: payload.payuUrl as string,
        udf1: payload.udf1 as string | undefined,
      };
    } catch (error) {
      console.error("Error initiating payment:", error);
      return { success: false, error: "Something went wrong" };
    }
  }, [token, offerFields, fetchCart, invalidateSession]);

  const verifyPayment = useCallback(
    async (params: { txnid: string } | { orderId: number }) => {
      if (!token) return { success: false, error: "Not authenticated" };

      try {
        const reqBody = { json: params };
        const response = await fetch(
          `${BASE_URL}/_api/payment/payu/verify-and-complete`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(reqBody),
          },
        );

        const data = await response.json();
        const payload = data.json || data;

        return {
          success: payload.success ?? false,
          orderStatus: payload.orderStatus as
            | "completed"
            | "pending"
            | "failed"
            | undefined,
          orderId: payload.orderId as number | undefined,
          message: payload.message as string | undefined,
        };
      } catch (error) {
        console.error("Error verifying payment:", error);
        return { success: false, error: "Something went wrong" };
      }
    },
    [token],
  );

  const walletPurchase = useCallback(async (useTcoins = false) => {
    if (!token) return { success: false, error: "Not authenticated" };

    try {
      const response = await fetch(`${BASE_URL}/_api/student/wallet/purchase`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...trackingHeaders(),
        },
        credentials: "omit",
        body: JSON.stringify({ json: offerFields(useTcoins) }),
      });

      const data = await response.json();
      const payload = data.json || data;

      if (!response.ok || payload.error) {
        void fetchCart(true);
        const errMsg = Array.isArray(payload.error)
          ? payload.error.map((e: any) => e.message).join(", ")
          : payload.error || "Failed to complete wallet purchase";
        return { success: false, error: errMsg };
      }

      setPromo(null);
      await fetchCart(true);

      return {
        success: true,
        orderId: payload.orderId as number,
        walletBalanceAfter: payload.walletBalanceAfter as number,
        amountDeducted: payload.amountDeducted as number,
      };
    } catch (error) {
      console.error("Error during wallet purchase:", error);
      return { success: false, error: "Something went wrong" };
    }
  }, [token, offerFields, fetchCart, setPromo]);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        itemCount: cart.itemCount,
        refreshCart: fetchCart,
        removeItem,
        applyPromoCode,
        applyCoupon,
        coupons,
        clearPromo,
        appliedPromoCode,
        eligibleItemKeys,
        initiatePayment,
        verifyPayment,
        walletPurchase,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCartContext = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCartContext must be used within a CartProvider");
  }
  return context;
};
