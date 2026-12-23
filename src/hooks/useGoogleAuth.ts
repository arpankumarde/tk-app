import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import { Platform } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { trackingHeaders } from "@/utils/clientHeaders";
import {
  SignInError,
  TEACHER_ACCOUNT_MESSAGE,
  TeacherAccountError,
  teacherAccountFrom,
} from "@/utils/studentAccount";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export function useGoogleAuth() {
  const { setAuth } = useAuth();

  const redirectUri = AuthSession.makeRedirectUri({
    scheme: "testkart",
    path: "callback",
  });

  const signInWithGoogle = async () => {
    try {
      // student_app tells the server this build can show the teacher notice.
      const redirectTo = `${redirectUri}${redirectUri.includes("?") ? "&" : "?"}student_app=1`;
      const authorizeUrl = `${BASE_URL}/_api/auth/oauth_authorize?provider=google&role=student&redirectTo=${encodeURIComponent(redirectTo)}`;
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
      const choiceToken = url.searchParams.get("choice_token");
      if (choiceToken) {
        // iOS drops a modal opened while Google's sheet is still closing.
        if (Platform.OS === "ios") {
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
        throw new TeacherAccountError(
          teacherAccountFrom(choiceToken, url.searchParams.get("teacher_name")),
        );
      }
      const refusal = url.searchParams.get("message");
      if (url.searchParams.get("error") && refusal) {
        throw new SignInError(refusal);
      }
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

      if (user.role === "teacher") {
        throw new SignInError(TEACHER_ACCOUNT_MESSAGE);
      }

      await setAuth(user, token);
    } catch (err) {
      if (
        !(err instanceof TeacherAccountError) &&
        !(err instanceof SignInError)
      ) {
        console.error("[useGoogleAuth] Google sign-in error:", err);
      }
      throw err;
    }
  };

  return { signInWithGoogle };
}
