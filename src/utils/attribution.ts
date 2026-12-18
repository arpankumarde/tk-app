import { Platform } from "react-native";
import * as Application from "expo-application";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

/**
 * Where this install came from, in the shape the website keeps for a browser:
 * a random visitor id, the first touch (90 days) and the last tagged link
 * (30 days). The server reads both in helpers/readVisitorContext of the Floot
 * project and drops anything out of date or malformed.
 */
type Touch = { s?: string; m?: string; c?: string; t: number };
type Touches = { f?: Touch; l?: Touch };

const INSTALL_ID_KEY = "tk_install_id";
const TOUCH_KEY = "tk_touch";
const REFERRER_READ_KEY = "tk_install_referrer_read";
const FIRST_TOUCH_SECONDS = 60 * 60 * 24 * 90;
const TAG = /^[a-z0-9_.-]{1,60}$/;

const isNative = Platform.OS === "android" || Platform.OS === "ios";
const nowSeconds = () => Math.floor(Date.now() / 1000);

let installId: string | null = null;
let touches: Touches | null = null;
// The link that opened the app this time, for storefront events.
let sessionTouch: Touch | null = null;

/** Null while the device's secure storage cannot be read, so the id is never replaced by mistake. */
export function getInstallId(): string | null {
  if (!isNative) return null;
  if (installId) return installId;
  try {
    let id = SecureStore.getItem(INSTALL_ID_KEY);
    if (!id) {
      id = Crypto.randomUUID();
      SecureStore.setItem(INSTALL_ID_KEY, id);
    }
    installId = id;
    return id;
  } catch {
    return null;
  }
}

function readTouches(): Touches {
  if (touches) return touches;
  try {
    const parsed = JSON.parse(SecureStore.getItem(TOUCH_KEY) ?? "{}");
    touches = parsed && typeof parsed === "object" ? (parsed as Touches) : {};
  } catch {
    touches = {};
  }
  return touches;
}

function saveTouches(next: Touches) {
  touches = next;
  try {
    SecureStore.setItem(TOUCH_KEY, JSON.stringify(next));
  } catch {
    // Kept in memory for this run.
  }
}

const tag = (value: string | null): string | undefined => {
  const cleaned = value?.trim().toLowerCase().slice(0, 60);
  return cleaned && TAG.test(cleaned) ? cleaned : undefined;
};

/** The campaign tags in a query string, or null when it carries none. */
function parseTouch(query: string, at: number): Touch | null {
  const params = new URLSearchParams(query);
  let source = tag(params.get("utm_source"));
  let medium = tag(params.get("utm_medium"));
  // Google Play sends this for an install that came from no link at all.
  if (source === "google-play" && medium === "organic") return null;
  if (!source && params.get("gclid")) {
    source = "google";
    medium = medium ?? "cpc";
  }
  if (!source) return null;
  return { s: source, m: medium, c: tag(params.get("utm_campaign")), t: at };
}

/** Remembers the tags of a link that opened the app. Links without tags change nothing. */
export function recordLinkTouch(search: string) {
  if (!isNative || !search) return;
  try {
    const touch = parseTouch(search, nowSeconds());
    if (!touch) return;
    sessionTouch = touch;
    const stored = readTouches();
    saveTouches({ f: stored.f ?? touch, l: touch });
  } catch {
    // Attribution never blocks opening a link.
  }
}

/**
 * Runs on every start: sets the first touch, and once per install reads the
 * campaign behind a Google Play install. iOS has no such referrer.
 */
export async function initAttribution() {
  if (!isNative) return;
  const now = nowSeconds();
  const first = readTouches().f;
  if (!first || now - first.t > FIRST_TOUCH_SECONDS) {
    saveTouches({ ...readTouches(), f: { t: now } });
  }
  if (Platform.OS !== "android") return;

  try {
    if (SecureStore.getItem(REFERRER_READ_KEY)) return;
    const [referrer, installedAt] = await Promise.all([
      Application.getInstallReferrerAsync(),
      Application.getInstallationTimeAsync(),
    ]);
    // Dated by the install, so an app update does not credit an old campaign.
    const at = Math.min(nowSeconds(), Math.floor(installedAt.getTime() / 1000));
    const touch = parseTouch(referrer, at);
    if (touch) {
      const stored = readTouches();
      saveTouches({ f: touch, l: stored.l ?? touch });
    }
    SecureStore.setItem(REFERRER_READ_KEY, "1");
  } catch {
    // No Play Store on this device, or it is busy: the next start tries again.
  }
}

/**
 * The traffic source as the cookie the server reads. Only for requests with
 * `credentials: "omit"`; otherwise the native cookie jar replaces the header.
 */
export function touchHeader(): Record<string, string> {
  if (!isNative) return {};
  const stored = readTouches();
  if (!stored.f && !stored.l) return {};
  return { Cookie: `${TOUCH_KEY}=${encodeURIComponent(JSON.stringify(stored))}` };
}

export function sessionSource() {
  return {
    utmSource: sessionTouch?.s ?? null,
    utmMedium: sessionTouch?.m ?? null,
    utmCampaign: sessionTouch?.c ?? null,
  };
}
