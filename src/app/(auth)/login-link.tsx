import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { trackingHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

type Step =
  | { kind: "checking" }
  | { kind: "ready"; displayName: string }
  | { kind: "signing" }
  | { kind: "problem"; message: string };

const post = async (path: string, body: object) => {
  const res = await fetch(`${BASE_URL}/_api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...trackingHeaders() },
    body: JSON.stringify({ json: body }),
    credentials: "omit",
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, payload: data?.json || data };
};

/**
 * Opened from a Testkart sign-in link (testkart.in/login-link#<token>, rewritten
 * to ?token= by +native-intent). Shows whose account it is, then signs in with
 * the session token auth/login-link/redeem returns. Links for teacher accounts
 * are refused, since this app is for students.
 */
export default function LoginLinkScreen() {
  const { token: linkToken } = useLocalSearchParams<{ token?: string }>();
  const { setAuth, logout, user } = useAuth();
  const [step, setStep] = useState<Step>({ kind: "checking" });

  useEffect(() => {
    if (!linkToken) {
      setStep({ kind: "problem", message: "This sign-in link is incomplete. Open it again from the message you received." });
      return;
    }
    let active = true;
    post("auth/login-link/inspect", { token: linkToken })
      .then(({ ok, payload }) => {
        if (!active) return;
        if (!ok || !payload) {
          setStep({ kind: "problem", message: "Could not check this link. Try again in a moment." });
        } else if (!payload.valid) {
          setStep({ kind: "problem", message: payload.message || "This sign-in link can no longer be used." });
        } else if (payload.role !== "student") {
          setStep({ kind: "problem", message: "This link is for a teacher account. Open it on testkart.in instead." });
        } else {
          setStep({ kind: "ready", displayName: payload.displayName });
        }
      })
      .catch(() => active && setStep({ kind: "problem", message: "Could not check this link. Check your connection." }));
    return () => {
      active = false;
    };
  }, [linkToken]);

  const signIn = async () => {
    setStep({ kind: "signing" });
    try {
      const { ok, payload } = await post("auth/login-link/redeem", { token: linkToken });
      if (!ok || !payload?.token) {
        setStep({
          kind: "problem",
          message:
            typeof payload?.error === "string"
              ? payload.error
              : "Could not sign you in. Ask Testkart support for a new link.",
        });
        return;
      }
      const res = await fetch(`${BASE_URL}/_api/auth/session`, {
        headers: { Authorization: `Bearer ${payload.token}` },
        credentials: "omit",
      });
      const data = await res.json().catch(() => null);
      const session = data?.json || data;
      if (!res.ok || !session?.user) throw new Error("No session");
      if (user) await logout();
      await setAuth(session.user, payload.token);
      router.replace("/user");
    } catch {
      setStep({ kind: "problem", message: "Could not finish signing in. Try the link again." });
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night">
      <View className="flex-1 items-center justify-center px-8">
        <View className="w-16 h-16 rounded-2xl bg-primary-tint dark:bg-primary-night items-center justify-center mb-6">
          <Feather
            name={step.kind === "problem" ? "alert-circle" : "log-in"}
            size={28}
            color="#1F5C63"
          />
        </View>

        {step.kind === "checking" || step.kind === "signing" ? (
          <>
            <ActivityIndicator size="large" color="#3A9590" />
            <Text className="mt-4 text-base font-bold text-ink-soft dark:text-night-soft">
              {step.kind === "checking" ? "Checking your link..." : "Signing you in..."}
            </Text>
          </>
        ) : step.kind === "ready" ? (
          <>
            <Text className="text-2xl font-extrabold text-ink dark:text-white text-center">
              Sign in as {step.displayName}?
            </Text>
            <Text className="mt-2 text-base font-bold text-ink-soft dark:text-night-soft text-center">
              {user ? "You will be signed out of the account you are using now." : "This link signs you in without a code."}
            </Text>
            <TouchableOpacity
              onPress={signIn}
              activeOpacity={0.85}
              className="mt-8 w-full bg-primary-deep rounded-2xl py-4 items-center"
            >
              <Text className="text-white font-extrabold text-base">Sign in</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text className="text-xl font-extrabold text-ink dark:text-white text-center">
              Link not usable
            </Text>
            <Text className="mt-2 text-base font-bold text-ink-soft dark:text-night-soft text-center">
              {step.message}
            </Text>
            <TouchableOpacity
              onPress={() => router.replace("/login")}
              activeOpacity={0.85}
              className="mt-8 w-full bg-primary-deep rounded-2xl py-4 items-center"
            >
              <Text className="text-white font-extrabold text-base">Sign in another way</Text>
            </TouchableOpacity>
          </>
        )}

        <TouchableOpacity onPress={() => router.replace("/")} className="mt-4 py-2">
          <Text className="text-base font-bold text-primary-deep dark:text-primary-light">
            Go to home
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
