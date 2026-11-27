import { useAuth } from "@/context/AuthContext";
import { isAuthError } from "@/utils/authError";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export type GoogleLinkResult =
  | { status: "linked" }
  | { status: "cancelled" }
  | { status: "error"; message: string };

const GENERIC_FAILURE =
  "Google could not be connected. If that Google email is already used by another Testkart account, sign in with it instead or contact support.";

// The server reports some failures through a page that hands the app a
// base64url JSON message ({ error: { message } }) instead of the deep link.
function bridgeMessage(url: URL): string | null {
  const raw = url.searchParams.get("payload");
  if (!raw) return null;
  try {
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(decodeURIComponent(escape(atob(b64))));
    return typeof json?.error?.message === "string" ? json.error.message : null;
  } catch {
    return null;
  }
}

// Connects Google to the signed-in account: oauth_authorize with
// link_account=true and the Bearer header stores this user on the OAuth state,
// so the callback adds the Google email instead of signing in.
export function useGoogleLink() {
  const { user, token, refreshSession, invalidateSession } = useAuth();
  const [linking, setLinking] = useState(false);

  const redirectUri = AuthSession.makeRedirectUri({
    scheme: "testkart",
    path: "callback",
  });

  const confirmLinked = async (): Promise<boolean> => {
    const fresh = await refreshSession();
    return !!fresh?.email;
  };

  const linkGoogle = async (): Promise<GoogleLinkResult> => {
    if (!token || linking) return { status: "cancelled" };
    const hadEmail = !!user?.email;
    setLinking(true);
    try {
      const params = new URLSearchParams({
        provider: "google",
        role: "student",
        link_account: "true",
        redirectTo: redirectUri,
      });
      const res = await fetch(
        `${BASE_URL}/_api/auth/oauth_authorize?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          credentials: "omit",
        },
      );
      let payload: any;
      try {
        const data = await res.json();
        payload = data?.json ?? data;
      } catch {
        payload = undefined;
      }
      if (isAuthError(res.status, payload)) {
        await invalidateSession();
        return { status: "cancelled" };
      }
      const redirectUrl: string | undefined = payload?.redirectUrl;
      if (!res.ok || !redirectUrl) {
        return {
          status: "error",
          message:
            typeof payload?.error === "string"
              ? payload.error
              : "Could not start Google sign-in. Please try again.",
        };
      }

      const result = await WebBrowser.openAuthSessionAsync(
        redirectUrl,
        redirectUri,
      );

      if (result.type === "success") {
        const url = new URL(result.url);
        const newToken = url.searchParams.get("token");
        if (newToken) {
          // The callback also opens a session for the linked account; this app
          // keeps its own, so that extra one is revoked.
          fetch(`${BASE_URL}/_api/auth/logout`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${newToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ json: {} }),
            credentials: "omit",
          }).catch(() => {});
          await confirmLinked();
          return { status: "linked" };
        }
        const message = url.searchParams.get("message") ?? bridgeMessage(url);
        return { status: "error", message: message ?? GENERIC_FAILURE };
      }

      if (!hadEmail && (await confirmLinked())) return { status: "linked" };
      return { status: "cancelled" };
    } catch (err) {
      console.error("[useGoogleLink] Google link error:", err);
      return {
        status: "error",
        message: "Something went wrong. Please try again.",
      };
    } finally {
      setLinking(false);
    }
  };

  return { linking, linkGoogle };
}
