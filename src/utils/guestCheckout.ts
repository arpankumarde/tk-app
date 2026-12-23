import type { CartItem } from "@/context/CartContext";
import { formatAccessDate } from "@/types/accessPlans";
import { sameCartItem, type GuestCartMerge } from "@/utils/guestCart";

/** What the student was looking at when they pressed pay while signed out. */
export type ShownCart = {
  items: CartItem[];
  total: number;
  coupon: { promoCodeId: number; code: string } | null;
};

const refOf = (item: CartItem) => ({ kind: item.type, id: item.resourceId });

/**
 * Signing in can change an order: the account may own an item, have its own
 * cart, or have used the coupon. Returns what changed, or null when the student
 * can pay exactly what they were shown. Mirrors helpers/guestCheckout in the
 * Floot project, so keep the wording in step.
 */
export function checkoutChanges(
  shown: ShownCart,
  account: { items: CartItem[]; quote: any; refused: GuestCartMerge["refused"] },
): string | null {
  const changes: string[] = [];

  for (const refusal of account.refused) {
    const item = shown.items.find((i) => sameCartItem(refOf(i), refusal));
    changes.push(
      `${item ? `"${item.title}"` : "An item"} was taken out. ${refusal.reason}`,
    );
  }

  const extra = account.items.filter(
    (i) => !shown.items.some((s) => sameCartItem(refOf(s), refOf(i))),
  );
  if (extra.length > 0) {
    changes.push(
      extra.length === 1
        ? `"${extra[0].title}" was already in your account's cart.`
        : `${extra.length} more items were already in your account's cart.`,
    );
  }

  for (const item of account.items) {
    if (item.renewsUntil && new Date(item.renewsUntil) > new Date()) {
      changes.push(
        `You already have "${item.title}" until ${formatAccessDate(item.renewsUntil)}. Paying again adds to that time.`,
      );
    }
  }

  if (account.items.length > 0) {
    const { chosen, chosenError, payable } = account.quote;
    if (shown.coupon && chosen?.promoCodeId !== shown.coupon.promoCodeId) {
      changes.push(
        `${shown.coupon.code} was removed. ${chosenError ?? "It does not apply to this order."}`,
      );
    }
    if (Math.abs(Number(payable) - shown.total) >= 0.01) {
      changes.push(`Your total is now ₹${Number(payable).toFixed(2)}.`);
    }
  }

  if (changes.length === 0) {
    return account.items.length === 0 ? "Your cart is empty." : null;
  }
  return changes.join(" ");
}
