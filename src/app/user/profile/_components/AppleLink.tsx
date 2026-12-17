import { useAuth } from "@/context/AuthContext";
import { callAppleApi, requestAppleCredential } from "@/utils/appleAuth";
import { isAuthErrorBody } from "@/utils/authError";
import { apiErrorMessage } from "@/utils/liveApi";
import Ionicons from "@react-native-vector-icons/ionicons";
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

// iPhone only. Connecting keeps the account's email as it is.
export default function AppleLink() {
  const { user, token, invalidateSession } = useAuth();
  const { colorScheme } = useColorScheme();
  const [connected, setConnected] = useState<boolean | null>(null);
  const [linking, setLinking] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "ios" || !token) return;
    let active = true;
    const load = async () => {
      try {
        if (!(await AppleAuthentication.isAvailableAsync())) return;
        const { ok, payload } = await callAppleApi("status", { token });
        if (active && ok) setConnected(payload?.connected === true);
      } catch {
        // The row stays hidden while the status is unknown.
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [token]);

  if (!user || user.role !== "student" || connected === null) return null;

  const onPress = async () => {
    setLinking(true);
    try {
      const credential = await requestAppleCredential();
      if (!credential) return;
      const { ok, payload } = await callAppleApi("link", {
        body: credential,
        token,
      });
      if (ok) {
        setConnected(true);
        Alert.alert(
          "Apple connected",
          "Next time you can sign in to this account with Apple.",
        );
      } else if (isAuthErrorBody(payload)) {
        await invalidateSession();
      } else {
        Alert.alert(
          "Could not connect Apple",
          apiErrorMessage(payload, "Please try again."),
        );
      }
    } catch (err) {
      console.error("[AppleLink] link error:", err);
      Alert.alert("Could not connect Apple", "Please try again.");
    } finally {
      setLinking(false);
    }
  };

  return (
    <View className="flex-row items-center p-5 border-b border-line dark:border-night-line">
      <View className="w-10 h-10 rounded-xl bg-sand dark:bg-night-raised items-center justify-center mr-4">
        <Ionicons
          name="logo-apple"
          size={18}
          color={colorScheme === "dark" ? "#EEF0F5" : "#21283B"}
        />
      </View>
      <View className="flex-1">
        <Text className="text-xs font-bold text-ink-soft dark:text-night-soft uppercase tracking-widest mb-0.5">
          Apple
        </Text>
        <Text className="text-xs text-ink-soft dark:text-night-soft">
          {connected
            ? "Connected. You can sign in to this account with Apple."
            : "Sign in to this account with Apple. Your email here stays the same."}
        </Text>
        {!connected && (
          <TouchableOpacity
            onPress={onPress}
            disabled={linking}
            accessibilityRole="button"
            className={`self-start px-3 py-1.5 rounded-lg mt-2 flex-row items-center ${
              linking ? "bg-line dark:bg-night-raised" : "bg-primary-deep"
            }`}
          >
            {linking ? (
              <ActivityIndicator size="small" color="#3A9590" />
            ) : (
              <Text className="text-white font-bold text-xs">
                Connect Apple
              </Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
