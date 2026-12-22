import DetailHeader from "@/components/DetailHeader";
import { useAuth } from "@/context/AuthContext";
import { isAuthError } from "@/utils/authError";
import Feather from "@react-native-vector-icons/feather";
import { router, type Href } from "expo-router";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

const WHAT_HAPPENS = [
  "Your account will be deactivated immediately.",
  "You will be logged out of all devices.",
  "All your personal data will be scheduled for permanent deletion.",
];

function errorText(payload: any): string {
  if (payload && typeof payload.error === "string") return payload.error;
  if (Array.isArray(payload?.error)) {
    return payload.error
      .map((e: { message?: string }) => e?.message ?? String(e))
      .join("\n");
  }
  return "Failed to close account. Please try again.";
}

// The server requires a reason of this length (account/close-request).
const REASON_MIN = 10;
const REASON_MAX = 1000;

export default function CloseAccountScreen() {
  const { user, token, logout, invalidateSession } = useAuth();
  const { colorScheme } = useColorScheme();
  const [reason, setReason] = useState("");
  const [closing, setClosing] = useState(false);
  const reasonReady = reason.trim().length >= REASON_MIN;

  if (!user) return null;

  const closeAccount = async () => {
    setClosing(true);
    try {
      const trimmed = reason.trim();
      const res = await fetch(`${BASE_URL}/_api/account/close-request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ json: { reason: trimmed } }),
        credentials: "omit",
      });
      let payload: any;
      try {
        const data = await res.json();
        payload = data?.json ?? data;
      } catch {
        payload = undefined;
      }
      if (isAuthError(res.status, payload)) {
        await invalidateSession();
        return;
      }
      if (!res.ok || payload?.success === false) {
        Alert.alert("Error", errorText(payload));
        return;
      }
      router.replace("/(main)" as Href);
      await logout();
      Alert.alert(
        "Account closed",
        typeof payload?.message === "string"
          ? payload.message
          : "Your account has been permanently deleted.",
      );
    } catch {
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setClosing(false);
    }
  };

  const confirm = () => {
    if (!reasonReady) {
      Alert.alert(
        "Add a reason first",
        `Please tell us why you are leaving, in at least ${REASON_MIN} characters.`,
      );
      return;
    }
    Alert.alert(
      "Close your account?",
      "Are you absolutely sure you want to close your account? This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Close my account", style: "destructive", onPress: closeAccount },
      ],
    );
  };

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <DetailHeader title="Close account" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
            Close your account
          </Text>
          <Text className="text-[15px] text-ink-soft dark:text-night-soft mb-6">
            We&apos;re sorry to see you go. If you close your account, you will
            lose access to all your purchased tests, courses, and platform data.
          </Text>

          <View className="bg-red-50 dark:bg-red-950/30 rounded-2xl border border-red-200 dark:border-red-900 p-5 mb-6">
            <Text className="font-extrabold text-red-800 dark:text-red-200 mb-3">
              Please note what happens next:
            </Text>
            {WHAT_HAPPENS.map((line) => (
              <View key={line} className="flex-row mb-2">
                <Feather
                  name="minus"
                  size={14}
                  color={colorScheme === "dark" ? "#FECACA" : "#991B1B"}
                  style={{ marginTop: 3, marginRight: 8 }}
                />
                <Text className="flex-1 text-sm text-red-800 dark:text-red-200">
                  {line}
                </Text>
              </View>
            ))}
            <Text className="text-sm font-extrabold text-red-800 dark:text-red-200 mt-1">
              This action cannot be undone.
            </Text>
          </View>

          <View className="bg-white dark:bg-night rounded-2xl border border-line dark:border-night-line p-5 mb-6">
            <Text className="text-xs font-bold text-ink-soft dark:text-night-soft uppercase tracking-widest mb-1">
              Account
            </Text>
            <Text className="text-ink dark:text-white font-bold text-[15px]">
              {user.displayName}
            </Text>
            {user.email ? (
              <Text className="text-ink-soft dark:text-night-soft text-sm mt-0.5">
                {user.email}
              </Text>
            ) : user.mobileNumber ? (
              <Text className="text-ink-soft dark:text-night-soft text-sm mt-0.5">
                {user.mobileNumber}
              </Text>
            ) : null}
          </View>

          <Text className="text-sm font-bold text-ink-soft dark:text-night-soft mb-2">
            Reason for leaving
          </Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            editable={!closing}
            maxLength={REASON_MAX}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            placeholder="Please tell us why you are closing your account to help us improve."
            placeholderTextColor={colorScheme === "dark" ? "#8A91A5" : "#6B7285"}
            className="bg-sand dark:bg-night-raised rounded-xl px-4 py-3.5 min-h-[110px] text-ink dark:text-white text-base border border-line dark:border-night-line"
          />
          <Text className="text-xs font-bold text-ink-soft dark:text-night-soft mt-2 mb-8">
            {reasonReady
              ? " "
              : `Required. At least ${REASON_MIN} characters.`}
          </Text>

          <TouchableOpacity
            onPress={confirm}
            disabled={closing}
            accessibilityRole="button"
            className={`rounded-2xl py-4 items-center mb-3 ${
              closing || !reasonReady ? "bg-line dark:bg-night-raised" : "bg-red-700"
            }`}
          >
            {closing ? (
              <ActivityIndicator color="#3A9590" />
            ) : (
              <Text
                className={`font-extrabold text-base ${reasonReady ? "text-white" : "text-ink-soft dark:text-night-soft"}`}
              >
                Close my account
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.back()}
            disabled={closing}
            accessibilityRole="button"
            className="rounded-2xl py-4 items-center border border-line dark:border-night-line"
          >
            <Text className="text-ink dark:text-white font-bold text-base">
              Cancel
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
