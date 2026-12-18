import { APP_CLIENT_HEADERS } from "@/constants/appClient";
import * as SecureStore from "expo-secure-store";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const KEY = "affiliate_visit";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

type Visit = { token: string; savedAt: number };

// undefined until the store has been read.
let current: Visit | null | undefined;

function readVisit(): Visit | null {
  if (current === undefined) {
    try {
      const raw = SecureStore.getItem(KEY);
      const saved = raw ? (JSON.parse(raw) as Partial<Visit>) : null;
      current =
        typeof saved?.token === "string" && typeof saved.savedAt === "number"
          ? { token: saved.token, savedAt: saved.savedAt }
          : null;
    } catch {
      current = null;
    }
  }
  return current && Date.now() - current.savedAt < MAX_AGE_MS ? current : null;
}

async function saveVisit(token: string | null) {
  current = token ? { token, savedAt: Date.now() } : null;
  try {
    if (current) await SecureStore.setItemAsync(KEY, JSON.stringify(current));
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Still counted for purchases made before the app is closed.
  }
}

/**
 * The website keeps the last opened affiliate link in a cookie for 30 days.
 * This is the app's copy, sent with every checkout through clientHeaders(). The
 * server checks it the same way (helpers/affiliateOrderVisit in the Floot
 * project), so a stale or own-link token only means no reward.
 */
export function affiliateVisitHeaders(): Record<string, string> {
  const visit = readVisit();
  return visit ? { "X-Affiliate-Visit": visit.token } : {};
}

export class AffiliateLinkGoneError extends Error {}

/** Registers an opened affiliate link and returns the product's website path. */
export async function openAffiliateLink(
  code: string,
  authToken: string | null,
): Promise<string> {
  const res = await fetch(
    `${BASE_URL}/_api/affiliate/visit?ref=${encodeURIComponent(code)}`,
    {
      headers: {
        ...APP_CLIENT_HEADERS,
        ...affiliateVisitHeaders(),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      credentials: "omit",
    },
  );
  if (res.status === 404) throw new AffiliateLinkGoneError();
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  const data = await res.json();
  const payload = data?.json ?? data;
  if (typeof payload?.path !== "string") throw new Error("Unexpected answer");
  // null: the student's own link. Left out: the server could not check, so keep what is stored.
  if (payload.token !== undefined) await saveVisit(payload.token);
  return payload.path;
}
