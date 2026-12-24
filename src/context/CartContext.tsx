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
import {
  mergeGuestCart,
  priceGuestCart,
  readGuestCart,
  removeGuestCartItems,
  sameCartItem,
  withGuestCartItem,
  writeGuestCart,
  type GuestCartRef,
} from "@/utils/guestCart";
import { checkoutChanges, type ShownCart } from "@/utils/guestCheckout";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export interface CartItem {
  /** The cart row. Negative in a signed-out cart, which has no rows. */
  id: number;
  resourceId: number;
  type: "test" | "course" | "digitalProduct" | "bundle";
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
  /** How many items a bundle holds; null for anything else. */
  itemCount: number | null;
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

/** The offers a checkout is started with, when they are newer than the cart on screen. */
export interface CheckoutOffers {
  promoCodeId: number | null;
  autoPromoCodeIds: number[];
}

interface CartContextType {
  /** The account's cart, or the one kept on this device while signed out. */
  cart: CartData;
  loading: boolean;
  /** The last read failed or left items on the device, so the cart may be missing some. */
  loadFailed: boolean;
  /** What changed in the cart without the student asking for it. */
  notice: string | null;
  showNotice: (text: string) => void;
  clearNotice: () => void;
  /** Adds an item to the signed-out cart; call refreshCart afterwards. */
  addGuestItem: (
    ref: GuestCartRef,
  ) => Promise<{ success: boolean; message: string }>;
  /**
   * After signing in from the cart: moves the device's items into the account
   * and prices them for it. Resolves to null, with `notice` set, when that is
   * not what the student was shown; payment must not start then.
   */
  adoptGuestCart: (shown: ShownCart) => Promise<CheckoutOffers | null>;
  /** True from the sign-in sheet opening until that checkout is done; the cart is left alone meanwhile. */
  setCheckoutActive: (active: boolean) => void;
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
  appliedPromoCodeId: number | null;
  /** `cartItemKey` values of the items the applied promo code covers. */
  eligibleItemKeys: string[];
  /** `useTcoins` pays part of the order with Tcoins; Tcoins replace every coupon, teacher offers included. */
  initiatePayment: (useTcoins?: boolean, offers?: CheckoutOffers) => Promise<any>;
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

const toCartItem = (item: any): CartItem => {
  const originalPrice = Number(item.price ?? 0);
  const discountPrice = item.discountPrice == null ? null : Number(item.discountPrice);
  const finalPrice =
    discountPrice !== null && discountPrice < originalPrice ? discountPrice : originalPrice;
  return {
    id: item.cartItemId,
    resourceId: item.courseId || item.mockTestId || item.digitalProductId || item.bundleId,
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
    itemCount: item.itemCount == null ? null : Number(item.itemCount),
  };
};

const toCartItems = (payload: any): CartItem[] =>
  (payload?.items || []).map(toCartItem);

const quoteTotals = (items: CartItem[], quote: any) =>
  computeTotals(
    items,
    Number(quote?.chosen?.discountAmount) || 0,
    toOffers(quote?.autoOffers),
    Number(quote?.teacherDiscount) || 0,
  );

/** Why priced items left the signed-out cart. Same wording as the web's helpers/useCartQuery. */
const droppedMessage = (gone: { inBundle?: string }[]): string => {
  const bundled = gone.filter((g) => g.inBundle);
  if (bundled.length === gone.length) {
    return bundled.length === 1
      ? `An item in your cart is part of the bundle "${bundled[0].inBundle}", so it was taken out.`
      : `${bundled.length} items in your cart are part of a bundle you added, so they were taken out.`;
  }
  return gone.length === 1
    ? "An item in your cart is no longer on sale, so it was removed."
    : `${gone.length} items in your cart can no longer be bought, so they were removed.`;
};

const quoteEligible = (quote: any): string[] =>
  Array.isArray(quote?.chosen?.eligibleItems)
    ? quote.chosen.eligibleItems.map((i: any) => `${i.kind}:${i.id}`)
    : [];

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { token, user, loading: authLoading, invalidateSession } = useAuth();
  const isStudent = user?.role === "student";
  const [cart, setCart] = useState<CartData>(EMPTY_CART);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkoutActive, setCheckoutActive] = useState(false);
  const readAfterCheckout = useRef(false);
  // Only the newest read may fill the cart: one started before a sign-in would
  // otherwise overwrite the account's cart.
  const readSeq = useRef(0);
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [appliedPromoCodeId, setAppliedPromoCodeId] = useState<number | null>(
    null,
  );
  const [eligibleItemKeys, setEligibleItemKeys] = useState<string[]>([]);
  const [coupons, setCoupons] = useState<PickableCoupon[]>([]);
  // Read by fetchCart, which must not change identity when the promo does.
  const promoRef = useRef<{ id: number; code: string } | null>(null);

  const setPromo = useCallback(
    (promo: { code: string; id: number; eligible: string[] } | null) => {
      promoRef.current = promo;
      setAppliedPromoCode(promo?.code ?? null);
      setAppliedPromoCodeId(promo?.id ?? null);
      setEligibleItemKeys(promo?.eligible ?? []);
    },
    [],
  );

  /** `POST cart/quote`: the cart as checkout will charge it, the chosen coupon on top of the teacher offers. */
  const fetchQuote = useCallback(
    async (ref: { promoCodeId?: number; code?: string }) => {
      if (!token) return (await priceGuestCart(readGuestCart(), ref)).quote;
      const response = await fetch(`${BASE_URL}/_api/cart/quote`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ json: { ...ref, bundles: true } }),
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

  /** The signed-in cart's rows, or null when the session has ended. */
  const fetchAccountCart = useCallback(async () => {
    const response = await fetch(`${BASE_URL}/_api/cart/items?bundles=1`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json().catch(() => null);
    const payload = data?.json || data;

    // Expired token can surface as a non-401 "Not authenticated" body.
    if (isAuthError(response.status, payload)) {
      await invalidateSession();
      return null;
    }
    if (!response.ok) throw new Error("Failed to fetch cart");
    return payload;
  }, [token, invalidateSession]);

  /**
   * Shows priced items. The quote lists the coupons to pick from and prices an
   * applied code again, since the cart may have changed under it. Resolves to
   * whether the applied code still holds.
   */
  const showCart = useCallback(
    (items: CartItem[], quote: any): boolean => {
      const promo = promoRef.current;
      setLoadFailed(false);
      setCoupons(Array.isArray(quote?.coupons) ? quote.coupons : []);
      const kept = !!promo && quote?.chosen?.promoCodeId === promo.id;
      if (kept) setEligibleItemKeys(quoteEligible(quote));
      else if (promo) setPromo(null);
      setCart(quoteTotals(items, kept ? quote : { ...quote, chosen: null }));
      return kept;
    },
    [setPromo],
  );

  const fetchCart = useCallback(
    async (silent = false) => {
      if (authLoading) return;
      const seq = ++readSeq.current;
      const isNewest = () => seq === readSeq.current;

      try {
        if (!silent) setLoading(true);

        const changes: string[] = [];
        let leftOnDevice = 0;
        if (token && isStudent && readGuestCart().length > 0) {
          const { refused, kept } = await mergeGuestCart(token);
          leftOnDevice = kept;
          changes.push(...new Set(refused.map((r) => r.reason)));
        }

        const promo = promoRef.current;
        const coupon = promo ? { promoCodeId: promo.id } : {};
        let items: CartItem[] = [];
        let quote: any = null;
        if (token) {
          const payload = await fetchAccountCart();
          if (!payload || !isNewest()) return;
          items = toCartItems(payload);
          if (items.length > 0) {
            try {
              quote = await fetchQuote(coupon);
            } catch (error) {
              console.error("Error pricing the cart:", error);
              quote = {
                autoOffers: payload.autoCoupons,
                chosenError: "It could not be checked. Please apply it again.",
              };
              quote.teacherDiscount = toOffers(quote.autoOffers).reduce(
                (sum, o) => sum + o.discountAmount,
                0,
              );
            }
          }
        } else {
          const stored = readGuestCart();
          if (stored.length > 0) {
            const payload = await priceGuestCart(stored, coupon);
            if (!isNewest()) return;
            items = toCartItems(payload);
            quote = payload.quote;
            const gone = (payload.unavailable ?? []).filter((u: any) =>
              stored.some((i) => sameCartItem(u, i)),
            );
            if (gone.length > 0) {
              removeGuestCartItems(gone);
              changes.push(droppedMessage(gone));
            }
          }
        }
        if (!isNewest()) return;

        if (leftOnDevice > 0 && items.length === 0) {
          // Nothing to price yet, so the code waits for the retry.
          setCart(EMPTY_CART);
          setLoadFailed(true);
          return;
        }
        const promoKept = showCart(items, quote);
        if (leftOnDevice > 0) setLoadFailed(true);
        if (promo && !promoKept && items.length > 0) {
          changes.push(
            `${promo.code} was removed. ${quote?.chosenError ?? "It no longer applies to this cart."}`,
          );
        }
        if (changes.length > 0) setNotice(changes.join(" "));
      } catch (error) {
        console.error("Error fetching cart:", error);
        if (isNewest()) setLoadFailed(true);
      } finally {
        if (isNewest()) setLoading(false);
      }
    },
    [authLoading, token, isStudent, fetchAccountCart, fetchQuote, showCart],
  );

  const addGuestItem = useCallback(async (ref: GuestCartRef) => {
    try {
      const before = readGuestCart();
      const next = withGuestCartItem(before, ref);
      if (next === before) {
        return { success: true, message: "Item is already in your cart." };
      }
      // Priced before it is kept, so an item that cannot be bought never gets in.
      const { unavailable } = await priceGuestCart(next, {});
      const refused = (unavailable ?? []).find((u: any) => sameCartItem(u, ref));
      if (refused) {
        return {
          success: false,
          message: refused.inBundle
            ? `This item is part of the bundle "${refused.inBundle}" in your cart.`
            : "This item is not on sale right now.",
        };
      }
      writeGuestCart(withGuestCartItem(readGuestCart(), ref));
      return { success: true, message: "Added to cart" };
    } catch (error) {
      return {
        success: false,
        message:
          error instanceof Error && error.message && !(error instanceof TypeError)
            ? error.message
            : "Something went wrong. Check your connection and try again.",
      };
    }
  }, []);

  const adoptGuestCart = useCallback(
    async (shown: ShownCart): Promise<CheckoutOffers | null> => {
      if (!token) throw new Error("Please log in to continue.");
      const seq = ++readSeq.current;

      const { refused, kept } = await mergeGuestCart(token);
      if (kept > 0) {
        throw new Error(
          "Your cart could not be moved to your account. Check your connection and try again.",
        );
      }
      const payload = await fetchAccountCart();
      if (!payload) throw new Error("Your session expired. Please log in again.");
      const items = toCartItems(payload);
      const quote =
        items.length > 0
          ? await fetchQuote(
              shown.coupon ? { promoCodeId: shown.coupon.promoCodeId } : {},
            )
          : null;
      if (seq === readSeq.current) {
        showCart(items, quote);
        setLoading(false);
      }

      const changed = checkoutChanges(shown, { items, quote, refused });
      if (changed) {
        setNotice(changed);
        return null;
      }
      return {
        promoCodeId: shown.coupon?.promoCodeId ?? null,
        autoPromoCodeIds: toOffers(quote.autoOffers).map((o) => o.promoCodeId),
      };
    },
    [token, fetchAccountCart, fetchQuote, showCart],
  );

  const showNotice = useCallback((text: string) => setNotice(text), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const removeItem = useCallback(
    async (itemId: number) => {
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

      if (!token) {
        const item = cart.items.find((i) => i.id === itemId);
        if (item) removeGuestCartItems([{ kind: item.type, id: item.resourceId }]);
        await fetchCart(true);
        return;
      }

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
      try {
        // Codes are stored in capitals and matched exactly; a pasted one may not be.
        const quote = await fetchQuote(
          "code" in ref ? { code: ref.code.trim().toUpperCase() } : ref,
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
    [fetchQuote, setPromo],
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
  // `bundles` says this app shows bundles in the cart; the server leaves them
  // out of the payment without it.
  const offerFields = useCallback(
    (useTcoins: boolean, offers?: CheckoutOffers) => {
      if (useTcoins) return { bundles: true, useTcoins: true };
      const body: Record<string, any> = { bundles: true };
      const promoCodeId = offers ? offers.promoCodeId : appliedPromoCodeId;
      const autoPromoCodeIds =
        offers?.autoPromoCodeIds ?? cart.teacherOffers.map((o) => o.promoCodeId);
      if (promoCodeId != null) body.promoCodeId = promoCodeId;
      if (autoPromoCodeIds.length > 0) body.autoPromoCodeIds = autoPromoCodeIds;
      return body;
    },
    [appliedPromoCodeId, cart.teacherOffers],
  );

  const initiatePayment = useCallback(async (useTcoins = false, offers?: CheckoutOffers) => {
    if (!token) return { success: false, error: "Not authenticated" };

    try {
      const body: Record<string, any> = {
        deepLinkUrl: "testkart://payment/callback",
        ...offerFields(useTcoins, offers),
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
    if (checkoutActive) {
      readAfterCheckout.current = true;
      return;
    }
    const silent = readAfterCheckout.current;
    readAfterCheckout.current = false;
    void fetchCart(silent);
  }, [fetchCart, checkoutActive]);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        loadFailed,
        notice,
        showNotice,
        clearNotice,
        addGuestItem,
        adoptGuestCart,
        setCheckoutActive,
        itemCount: cart.itemCount,
        refreshCart: fetchCart,
        removeItem,
        applyPromoCode,
        applyCoupon,
        coupons,
        clearPromo,
        appliedPromoCode,
        appliedPromoCodeId,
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
