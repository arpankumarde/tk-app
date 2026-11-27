import { livePost } from "@/utils/liveApi";

/**
 * Server-rendered checkout pages (bundle with a promo code, pay links) open
 * whichever gateway admin Settings names. With Cashfree they end at the site's
 * /_api/payment/cashfree/return?order_id=..., which settles the order and
 * redirects to a web page. A WebView that loads such a page watches for it.
 */
export const CASHFREE_RETURN_PATH = "/_api/payment/cashfree/return";

/** The order id when a WebView is about to load Cashfree's return, else null. */
export function cashfreeReturnOrderId(url: string | undefined | null): number | null {
  if (!url || !url.includes(CASHFREE_RETURN_PATH)) return null;
  const match = /[?&]order_id=(\d+)/.exec(url);
  return match ? Number(match[1]) : null;
}

export type CashfreeOrderStatus = {
  orderStatus: "completed" | "pending" | "failed" | "cancelled" | "refunded" | null;
  message: string;
};

/** Asks the server (which asks Cashfree) how the student's own order ended. */
export const verifyCashfreeOrder = (orderId: number, token: string) =>
  livePost<CashfreeOrderStatus>("payment/cashfree/verify", { orderId }, token);
