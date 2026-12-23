import { useAuth } from "@/context/AuthContext";
import {
  callAppleApi,
  requestAppleCredential,
  setPendingAppleTicket,
  takePendingAppleTicket,
  useAppleTicketPending,
} from "@/utils/appleAuth";
import { apiErrorMessage } from "@/utils/liveApi";
import { SignInError, type TeacherAccount } from "@/utils/studentAccount";
import TeacherAccountModal from "./TeacherAccountNotice";
import * as AppleAuthentication from "expo-apple-authentication";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const GENERIC_ERROR = "Apple sign-in did not work. Please try again.";

type Props = {
  mode: "login" | "signup";
  disabled?: boolean;
  /** The student said they already have an account; signup goes to login. */
  onHaveAccount?: () => void;
};

async function connectPendingTicket(ticket: string, token: string) {
  try {
    const { ok, payload } = await callAppleApi("link", {
      body: { appleTicket: ticket },
      token,
    });
    if (ok) {
      Alert.alert(
        "Apple connected",
        "Next time you can sign in to this account with Apple.",
      );
    } else {
      Alert.alert(
        "Could not connect Apple",
        apiErrorMessage(payload, "You can connect it from your profile."),
      );
    }
  } catch {
    Alert.alert(
      "Could not connect Apple",
      "You are signed in. You can connect Apple from your profile.",
    );
  }
}

/**
 * Sign in with Apple, on iPhone only. When Apple's email matches no account
 * the server creates nothing and this asks first: Hide My Email would
 * otherwise put an existing student in a second, empty account.
 */
export default function AppleSignIn({ mode, disabled, onHaveAccount }: Props) {
  const { user, token, setAuth, refreshSession } = useAuth();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const pending = useAppleTicketPending();
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [teacherAccount, setTeacherAccount] = useState<TeacherAccount | null>(
    null,
  );

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    AppleAuthentication.isAvailableAsync()
      .then(setAvailable)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user || !token) return;
    const ticket = takePendingAppleTicket();
    if (ticket) connectPendingTicket(ticket, token);
  }, [user, token]);

  if (!available) return null;

  const finish = async (payload: any) => {
    await setAuth(payload.user, payload.token);
    await refreshSession();
  };

  const register = async (appleTicket: string) => {
    setBusy(true);
    try {
      const { ok, status, payload } = await callAppleApi("register", {
        body: { appleTicket },
      });
      if (ok && payload?.user && payload?.token) {
        await finish(payload);
        return;
      }
      // An existing account holds the email: keep the ticket, so signing in
      // another way still connects Apple.
      if (status === 409) setPendingAppleTicket(appleTicket);
      Alert.alert(
        "Could not create your account",
        apiErrorMessage(payload, GENERIC_ERROR),
      );
    } catch {
      Alert.alert("Could not create your account", GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const teacherAccountFrom = (appleTicket: string): TeacherAccount => ({
    name: null,
    createStudent: async () => {
      const { ok, payload } = await callAppleApi("register", {
        body: { appleTicket },
      });
      if (ok && payload?.user && payload?.token) {
        return { user: payload.user, token: payload.token };
      }
      throw new SignInError(apiErrorMessage(payload, GENERIC_ERROR));
    },
  });

  const askAboutAccount = (appleTicket: string, emailHidden: boolean) => {
    Alert.alert(
      "Do you already have a Testkart account?",
      `${
        emailHidden
          ? "Your email is hidden, so we can't check for you."
          : "We didn't find an account with this Apple email."
      } If you have used Testkart before, sign in the way you did then and we'll connect Apple to that account, with everything you bought.`,
      [
        {
          text: "Yes, I have an account",
          onPress: () => {
            setPendingAppleTicket(appleTicket);
            onHaveAccount?.();
          },
        },
        { text: "No, create one", onPress: () => register(appleTicket) },
        { text: "Cancel", style: "cancel" },
      ],
    );
  };

  const onPress = async () => {
    if (busy || disabled) return;
    setBusy(true);
    try {
      const credential = await requestAppleCredential();
      if (!credential) return;
      const { ok, payload } = await callAppleApi("native", {
        body: credential,
      });
      if (ok && payload?.user && payload?.token) {
        await finish(payload);
      } else if (ok && payload?.teacherAccount && payload.appleTicket) {
        setTeacherAccount(teacherAccountFrom(payload.appleTicket));
      } else if (ok && payload?.accountNeeded && payload.appleTicket) {
        askAboutAccount(payload.appleTicket, payload.emailHidden === true);
      } else {
        Alert.alert("Sign-in failed", apiErrorMessage(payload, GENERIC_ERROR));
      }
    } catch (err) {
      console.error("[AppleSignIn] sign-in error:", err);
      Alert.alert("Sign-in failed", GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  };

  if (pending) {
    return (
      <View className="mt-3 rounded-2xl border border-primary-line bg-primary-tint dark:bg-primary-night p-4">
        <Text className="text-sm leading-5 text-ink dark:text-white">
          Sign in the way you did before, and we&apos;ll connect Apple to that
          account.
        </Text>
        <TouchableOpacity
          onPress={() => setPendingAppleTicket(null)}
          accessibilityRole="button"
          className="self-start mt-2 py-1"
        >
          <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
            Don&apos;t connect Apple
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (busy) {
    return (
      <View className="mt-3 h-14 items-center justify-center rounded-2xl border border-line dark:border-night-line">
        <ActivityIndicator color="#3A9590" />
      </View>
    );
  }

  return (
    <View className="mt-3" style={disabled ? { opacity: 0.5 } : undefined}>
      <AppleAuthentication.AppleAuthenticationButton
        key={isDark ? "dark" : "light"}
        buttonType={
          mode === "signup"
            ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
            : AppleAuthentication.AppleAuthenticationButtonType.CONTINUE
        }
        buttonStyle={
          isDark
            ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
            : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
        }
        cornerRadius={16}
        style={{ width: "100%", height: 56 }}
        onPress={onPress}
      />
      <TeacherAccountModal
        account={teacherAccount}
        onClose={() => setTeacherAccount(null)}
      />
    </View>
  );
}
