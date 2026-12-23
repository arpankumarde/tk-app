import { useEffect } from "react";
import * as Device from "expo-device";
import { useAuth } from "@/context/AuthContext";
import { getInstallId, sessionSource } from "@/utils/attribution";
import { trackingHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export type StorefrontEntity =
  | "mock_test"
  | "live_test"
  | "course"
  | "digital_product"
  | "bundle"
  | "teacher_profile";

/** Fire-and-forget: a missed event never gets in the student's way. */
function send(path: "track" | "event", token: string | null, body: object) {
  if (__DEV__ || !getInstallId()) return;
  fetch(`${BASE_URL}/_api/analytics/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...trackingHeaders(),
    },
    body: JSON.stringify({ json: body }),
    credentials: "omit",
  }).catch(() => {});
}

/**
 * One storefront event for the teacher's Analytics page, the same the website
 * sends. The server ignores repeats within an hour.
 */
export function trackStorefrontEvent(
  event: "view" | "add_to_cart" | "share",
  entity: StorefrontEntity,
  id: number | null | undefined,
  token: string | null,
) {
  const sessionId = getInstallId();
  if (!sessionId || !id) return;
  send("track", token, {
    event,
    entity,
    id,
    sessionId,
    ...sessionSource(),
    device: Device.deviceType === Device.DeviceType.TABLET ? "tablet" : "mobile",
    // The campaign names the website's share buttons use, which Analytics labels.
    ...(event === "share"
      ? { campaign: entity === "teacher_profile" ? "expert_profile_share" : "public_page_share" }
      : {}),
  });
}

/** A tap on a buy, add to cart or free enrol button, also when signed out. */
export function trackBuyClick(
  entity: StorefrontEntity,
  id: number | null | undefined,
  action: "add" | "buy_now" | "enroll_free",
  token: string | null,
) {
  if (!id) return;
  send("event", token, {
    event: "add_to_cart_click",
    entityType: entity,
    entityId: id,
    props: { signedIn: !!token, action, from: "app" },
  });
}

/** Items picked while signed out that reached the account's cart, as the website reports it. */
export function trackGuestCartMerged(added: number, kept: number, token: string) {
  send("event", token, { event: "guest_cart_merged", props: { added, kept } });
}

/** Records one view once the screen knows which item it shows. */
export function useTrackView(entity: StorefrontEntity, id: number | null | undefined) {
  const { token, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    trackStorefrontEvent("view", entity, id, token);
  }, [entity, id, token, loading]);
}
