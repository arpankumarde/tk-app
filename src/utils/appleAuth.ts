import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { useSyncExternalStore } from "react";
import { trackingHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export type AppleCredential = {
  identityToken: string;
  nonce: string;
  authorizationCode: string | null;
  fullName: string | null;
};

/** Opens Apple's sheet. Null when the student closes it. */
export async function requestAppleCredential(): Promise<AppleCredential | null> {
  // Apple gets the hash and the server the raw value, so a leaked token is
  // useless without it.
  const nonce = `${Crypto.randomUUID()}${Crypto.randomUUID()}`;
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    nonce,
  );
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) {
      throw new Error("Apple returned no identity token");
    }
    const name = [
      credential.fullName?.givenName,
      credential.fullName?.familyName,
    ]
      .filter(Boolean)
      .join(" ");
    return {
      identityToken: credential.identityToken,
      nonce,
      authorizationCode: credential.authorizationCode,
      fullName: name || null,
    };
  } catch (err) {
    if ((err as { code?: string })?.code === "ERR_REQUEST_CANCELED") return null;
    throw err;
  }
}

export async function callAppleApi(
  path: "native" | "register" | "link" | "status",
  { body, token }: { body?: object; token?: string | null } = {},
): Promise<{ ok: boolean; status: number; payload: any }> {
  const res = await fetch(`${BASE_URL}/_api/auth/apple/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...trackingHeaders(),
    },
    body: body ? JSON.stringify({ json: body }) : undefined,
    credentials: "omit",
  });
  let payload: any;
  try {
    const data = await res.json();
    payload = data?.json ?? data;
  } catch {
    payload = undefined;
  }
  return { ok: res.ok, status: res.status, payload };
}

// The ticket of a student who said they already have an account. It outlives
// the login screen, since they may move between login and signup before they
// are in. The server lets it expire after 30 minutes.
let pendingTicket: string | null = null;
const listeners = new Set<() => void>();

export function setPendingAppleTicket(ticket: string | null) {
  pendingTicket = ticket;
  listeners.forEach((listener) => listener());
}

export function takePendingAppleTicket(): string | null {
  const ticket = pendingTicket;
  if (ticket) setPendingAppleTicket(null);
  return ticket;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useAppleTicketPending = () =>
  useSyncExternalStore(
    subscribe,
    () => pendingTicket !== null,
    () => false,
  );
