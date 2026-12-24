import * as SecureStore from "expo-secure-store";
import { trackGuestCartMerged } from "@/utils/analytics";
import { trackingHeaders } from "@/utils/clientHeaders";

/*
 * A signed-out student's cart, the same as the website's (helpers/guestCart in
 * the Floot project). It lives on this device, is priced by POST cart/guest and
 * moves into the account's cart after sign-in.
 */

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const KEY = "guest_cart";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** The server's limit per request. */
const MAX_ITEMS = 20;

export type GuestCartKind = "test" | "course" | "digitalProduct" | "bundle";

export type GuestCartRef = {
  kind: GuestCartKind;
  id: number;
  /** null or left out = the main plan. */
  accessPlanId?: number | null;
};

type GuestCartItem = GuestCartRef & { addedAt: number };

export type GuestCartMerge = {
  added: number;
  /** Items the account cannot take (already owned, no longer on sale), with the server's reason. */
  refused: { kind: GuestCartKind; id: number; reason: string }[];
  /** Items whose request failed. They stay on the device. */
  kept: number;
};

const KINDS: readonly string[] = ["test", "course", "digitalProduct", "bundle"];

export const sameCartItem = (
  a: { kind: string; id: number },
  b: { kind: string; id: number },
) => a.kind === b.kind && a.id === b.id;

let current: GuestCartItem[] | undefined;

export function readGuestCart(): GuestCartItem[] {
  if (current === undefined) {
    try {
      const list = JSON.parse(SecureStore.getItem(KEY) ?? "[]");
      current = Array.isArray(list)
        ? list.filter(
            (i) =>
              KINDS.includes(i?.kind) &&
              Number.isInteger(i.id) &&
              typeof i.addedAt === "number",
          )
        : [];
    } catch {
      current = [];
    }
  }
  return current.filter((i) => Date.now() - i.addedAt < MAX_AGE_MS);
}

export function writeGuestCart(items: GuestCartItem[]) {
  current = items;
  // A failed write only means the cart is gone once the app is closed.
  if (items.length === 0) {
    SecureStore.deleteItemAsync(KEY).catch(() => {});
    return;
  }
  try {
    SecureStore.setItem(KEY, JSON.stringify(items));
  } catch {}
}

/**
 * The cart with one more item. An item already there stays in place and changes
 * its plan only when one is given. Throws when the cart is full.
 */
export function withGuestCartItem(
  items: GuestCartItem[],
  ref: GuestCartRef,
): GuestCartItem[] {
  if (items.some((i) => sameCartItem(i, ref))) {
    if (ref.accessPlanId === undefined) return items;
    return items.map((i) =>
      sameCartItem(i, ref) ? { ...i, accessPlanId: ref.accessPlanId } : i,
    );
  }
  if (items.length >= MAX_ITEMS) {
    throw new Error(
      `Your cart can hold ${MAX_ITEMS} items. Remove one to add another.`,
    );
  }
  return [...items, { ...ref, addedAt: Date.now() }];
}

export function removeGuestCartItems(gone: { kind: string; id: number }[]) {
  writeGuestCart(
    readGuestCart().filter((i) => !gone.some((g) => sameCartItem(g, i))),
  );
}

/** `POST cart/guest`: the items (newest first) with their prices, offers and the chosen coupon. */
export async function priceGuestCart(
  items: GuestCartRef[],
  coupon: { promoCodeId?: number; code?: string },
): Promise<any> {
  const refs = [...items].reverse().map(({ kind, id, accessPlanId }) => ({
    kind,
    id,
    accessPlanId: accessPlanId ?? null,
  }));
  const response = await fetch(`${BASE_URL}/_api/cart/guest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    body: JSON.stringify({ json: { items: refs, ...coupon } }),
  });
  const data = await response.json().catch(() => null);
  const payload = data?.json || data;
  if (!response.ok || !payload?.quote) {
    throw new Error(
      typeof payload?.error === "string"
        ? payload.error
        : "Could not load your cart. Please try again.",
    );
  }
  return payload;
}

const ID_KEY: Record<GuestCartKind, string> = {
  test: "mockTestId",
  course: "courseId",
  digitalProduct: "digitalProductId",
  bundle: "bundleId",
};

/** Resolves to null once added, or to the server's reason for refusing. Throws when the request itself failed. */
async function addToAccount(
  item: GuestCartRef,
  token: string,
): Promise<string | null> {
  const response = await fetch(`${BASE_URL}/_api/cart/add`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...trackingHeaders(),
    },
    credentials: "omit",
    body: JSON.stringify({
      json: {
        [ID_KEY[item.kind]]: item.id,
        ...(item.accessPlanId === undefined
          ? {}
          : { accessPlanId: item.accessPlanId }),
      },
    }),
  });
  const data = await response.json();
  const payload = data?.json || data;
  if (response.ok && !payload?.error) return null;
  if (response.status >= 500 || [401, 408, 429].includes(response.status)) {
    throw new Error("Failed to add item to cart.");
  }
  const reason =
    typeof payload?.error === "string"
      ? payload.error
      : "It could not be added.";
  // The plan was withdrawn after it was picked: take the main plan instead.
  if (item.accessPlanId && /access plan/i.test(reason)) {
    return addToAccount({ ...item, accessPlanId: null }, token);
  }
  return reason;
}

async function merge(token: string): Promise<GuestCartMerge> {
  const items = readGuestCart();
  const result: GuestCartMerge = { added: 0, refused: [], kept: 0 };
  const settled: GuestCartItem[] = [];
  for (const item of items) {
    try {
      const reason = await addToAccount(item, token);
      if (reason === null) result.added += 1;
      else result.refused.push({ kind: item.kind, id: item.id, reason });
      settled.push(item);
    } catch {
      result.kept += 1;
    }
  }
  if (settled.length > 0) removeGuestCartItems(settled);
  if (result.added > 0) trackGuestCartMerged(result.added, items.length, token);
  return result;
}

let running: Promise<GuestCartMerge> | null = null;

/** Moves this device's cart into the signed-in student's cart. Calls made while it runs share the run. */
export function mergeGuestCart(token: string): Promise<GuestCartMerge> {
  running ??= merge(token).finally(() => {
    running = null;
  });
  return running;
}
