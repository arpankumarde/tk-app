import { useAuth } from "@/context/AuthContext";
import { router } from "expo-router";
import { Alert } from "react-native";

// Teachers get the student's contact details with every live class, so the
// server refuses a trial, package or live course until both the email address
// and the mobile number are verified. Checked here first, against a fresh
// session, so the student is sent to verify instead of hitting that refusal.
export function useLiveBookingGate() {
  const { user, token, refreshSession } = useAuth();

  return async (returnTo: string): Promise<boolean> => {
    if (!token || !user) {
      router.push({ pathname: "/login", params: { returnTo } } as any);
      return false;
    }
    const fresh = (await refreshSession()) ?? user;
    const emailOk = !!fresh.email && fresh.emailVerified === true;
    const mobileOk = !!fresh.mobileNumber && fresh.mobileVerified === true;
    if (emailOk && mobileOk) return true;

    const missing =
      !emailOk && !mobileOk
        ? "your email address and mobile number"
        : emailOk
          ? "your mobile number"
          : "your email address";
    Alert.alert(
      "Verify your contact details",
      `Teachers get your contact details with every live class, so verify ${missing} before booking.`,
      [
        { text: "Not now", style: "cancel" },
        { text: "Verify now", onPress: () => router.push("/user/profile") },
      ],
    );
    return false;
  };
}
