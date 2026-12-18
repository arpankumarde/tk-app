import { useState } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useCartContext } from "@/context/CartContext";
import { usePurchaseDetailsGate } from "@/context/PurchaseDetailsContext";
import { buildPayuForm, type PayuFormData } from "@/utils/payuForm";
import { trackingHeaders } from "@/utils/clientHeaders";
import { formatAmount } from "@/utils/money";
import type { CashfreeSession } from "@/types/live";
import type { CashfreeOutcome } from "@/components/CashfreeCheckout";
import type { Order } from "../types";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

const errorOf = (payload: any, fallback: string) =>
  typeof payload?.error === "string"
    ? payload.error
    : Array.isArray(payload?.error)
      ? payload.error.map((e: { message: string }) => e.message).join("\n")
      : fallback;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Live class orders are paid through their own pages, never retried from here. */
const RETRYABLE_ITEMS = new Set(["test", "course", "product", "digitalProduct", "bundle"]);

export const canRetryOrder = (order: Order) =>
  ["pending", "failed", "cancelled"].includes(order.status) &&
  order.paymentFailure?.reason !== "payment_captured" &&
  (order.retryInPlace === true ||
    (order.items.length > 0 &&
      order.items.every((item) => RETRYABLE_ITEMS.has(item.itemType))));

/**
 * The web order page's Retry Payment. A failed order the server can charge again
 * in place goes straight to the gateway admin Settings names (PayU's form or a
 * Cashfree session) under a new txnid (orders/retry-payment); when
 * its price has changed the student confirms the new amount first. Any other
 * order starts again from the cart, or from the bundle page for a bundle.
 */
export function useRetryPayment(order: Order | null, onSettled: () => void) {
  const { token } = useAuth();
  const { refreshCart } = useCartContext();
  const ensurePurchaseDetails = usePurchaseDetailsGate();
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [payuSource, setPayuSource] = useState<{ html: string } | null>(null);
  const [cashfreeSession, setCashfreeSession] = useState<CashfreeSession | null>(null);

  const post = async (path: string, body: object) => {
    const res = await fetch(`${BASE_URL}/_api/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...trackingHeaders(),
      },
      credentials: "omit",
      body: JSON.stringify({ json: body }),
    });
    const data = await res.json().catch(() => null);
    const payload = data?.json || data;
    return { ok: res.ok && !payload?.error, payload };
  };

  const retryInPlace = async (confirmedAmount?: number) => {
    if (!order) return;
    const { ok, payload } = await post("orders/retry-payment", {
      orderId: order.id,
      ...(confirmedAmount != null ? { confirmedAmount } : {}),
    });
    if (!ok) {
      Alert.alert("Could not restart payment", errorOf(payload, "Please try again."));
      onSettled();
      return;
    }
    if (payload.kind === "amountChanged") {
      const notes = Array.isArray(payload.notes) && payload.notes.length > 0
        ? `\n\n${payload.notes.join("\n")}`
        : "";
      Alert.alert(
        "The price has changed",
        `This order now costs ${formatAmount(payload.newAmount)} instead of ${formatAmount(payload.previousAmount)}.${notes}`,
        [
          { text: "Not now", style: "cancel" },
          {
            text: `Pay ${formatAmount(payload.newAmount)}`,
            onPress: () => void run(() => retryInPlace(payload.newAmount)),
          },
        ],
      );
      return;
    }
    // The server picks the gateway (admin Settings), so either can come back.
    if (payload.kind === "cashfree" && payload.cashfree) {
      setCashfreeSession(payload.cashfree as CashfreeSession);
      return;
    }
    setPayuSource({ html: buildPayuForm(payload.payu as PayuFormData) });
  };

  const restartFromCart = async () => {
    if (!order) return;
    const bundle = order.items.find((item) => item.itemType === "bundle");
    if (bundle) {
      router.push((bundle.bundleSlug ? `/bundles/${bundle.bundleSlug}` : "/bundles") as any);
      return;
    }
    let added = 0;
    const problems: string[] = [];
    for (const item of order.items) {
      const body = item.mockTestId
        ? { mockTestId: item.mockTestId }
        : item.courseId
          ? { courseId: item.courseId }
          : item.digitalProductId
            ? { digitalProductId: item.digitalProductId }
            : null;
      if (!body) continue;
      // Re-add the plan the order was for; servers that do not send it get the main plan.
      const plan = item.accessPlanId !== undefined ? { accessPlanId: item.accessPlanId } : {};
      const { ok, payload } = await post("cart/add", { ...body, ...plan });
      // An item already in the cart is fine to pay for from there.
      if (ok || /already/i.test(errorOf(payload, ""))) added += 1;
      else problems.push(`${item.title}: ${errorOf(payload, "could not be added")}`);
    }
    await refreshCart(true);
    if (problems.length > 0) Alert.alert("Some items were not added", problems.join("\n"));
    if (added > 0) router.push("/user/cart");
    else if (problems.length === 0) Alert.alert("Unavailable", "These items can no longer be purchased.");
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      console.error("Retry payment failed:", error);
      Alert.alert("Could not restart payment", "Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const retry = async () => {
    if (!order || busy) return;
    if (!(await ensurePurchaseDetails())) return;
    await run(order.retryInPlace ? () => retryInPlace() : restartFromCart);
  };

  /** PayU handed back or the sheet was closed: ask the server how the order ended. */
  const onPayuDone = async () => {
    setPayuSource(null);
    if (!order) return;
    setVerifying(true);
    let status: string | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { payload } = await post("payment/payu/verify-and-complete", {
        orderId: order.id,
      }).catch(() => ({ payload: null }));
      status = payload?.orderStatus;
      if (status && status !== "pending") break;
      await sleep(3000);
    }
    setVerifying(false);
    onSettled();
    if (status === "completed") {
      Alert.alert("Payment successful", "Your purchase is ready in your account.");
    } else if (status === "failed") {
      Alert.alert("Payment failed", "Your payment did not go through. You can try again.");
    }
  };

  /** CashfreeCheckout verified the order itself; report and refresh the order. */
  const onCashfreeDone = (outcome: CashfreeOutcome) => {
    setCashfreeSession(null);
    onSettled();
    if (outcome.status === "completed") {
      Alert.alert("Payment successful", "Your purchase is ready in your account.");
    } else {
      Alert.alert(outcome.status === "pending" ? "Payment pending" : "Payment failed", outcome.message);
    }
  };

  return { retry, busy, verifying, payuSource, onPayuDone, cashfreeSession, onCashfreeDone, token };
}
