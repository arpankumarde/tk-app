import { useAuth } from "@/context/AuthContext";
import { useRouter } from "expo-router";
import { Alert } from "react-native";
import { SocialApiError } from "./api";

// Follow, like and review all need a student session. Signed out, the tap goes
// to login and comes back to `returnTo`.
export function useSocialAction(returnTo: string) {
  const { token, invalidateSession } = useAuth();
  const router = useRouter();

  const requireToken = (): string | null => {
    if (token) return token;
    router.push({ pathname: "/login", params: { returnTo } } as any);
    return null;
  };

  const fail = (error: unknown) => {
    if (error instanceof SocialApiError && error.authFailed) {
      invalidateSession();
      return;
    }
    Alert.alert(
      "Could not update",
      error instanceof Error ? error.message : "Please try again.",
    );
  };

  return { token, requireToken, fail };
}
