import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import { useAuth } from "@/context/AuthContext";
import { trackingHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export function useGoogleAuth() {
  const { setAuth } = useAuth();

  const redirectUri = AuthSession.makeRedirectUri({
    scheme: "testkart",
    path: "callback",
  });

  const signInWithGoogle = async () => {
    try {
      const authorizeUrl = `${BASE_URL}/_api/auth/oauth_authorize?provider=google&role=student&redirectTo=${encodeURIComponent(redirectUri)}`;
      const authorizeRes = await fetch(authorizeUrl, {
        headers: trackingHeaders(),
        credentials: "omit",
      });
      if (!authorizeRes.ok) {
        throw new Error(`Sign-in could not start (${authorizeRes.status})`);
      }
      const authorizeBody = await authorizeRes.json();
      const { redirectUrl } = authorizeBody?.json ?? authorizeBody ?? {};

      if (!redirectUrl) {
        throw new Error("No redirect URL from server");
      }

      const result = await WebBrowser.openAuthSessionAsync(
        redirectUrl,
        redirectUri,
      );

      if (result.type !== "success") return;

      const url = new URL(result.url);
      const token = url.searchParams.get("token");

      if (!token) {
        throw new Error("No token received in redirect");
      }

      const sessionRes = await fetch(`${BASE_URL}/_api/auth/session`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        credentials: "omit",
      });
      if (!sessionRes.ok) {
        throw new Error(`Session could not be loaded (${sessionRes.status})`);
      }
      const sessionBody = await sessionRes.json();
      const { user } = sessionBody?.json ?? sessionBody ?? {};

      if (!user) throw new Error("Failed to get user session");

      await setAuth(user, token);
    } catch (err) {
      console.error("[useGoogleAuth] Google sign-in error:", err);
      throw err;
    }
  };

  return { signInWithGoogle };
}
