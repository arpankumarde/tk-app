import Feather from "@react-native-vector-icons/feather";
import type { ErrorBoundaryProps } from "expo-router";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Text, TouchableOpacity, View } from "react-native";

// Shown by Expo Router in place of a route that threw while rendering, so one
// broken screen no longer takes the whole app down.
export default function ScreenError({ error, retry }: ErrorBoundaryProps) {
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    console.error("[ScreenError]", error);
  }, [error]);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await retry();
    } finally {
      setRetrying(false);
    }
  };

  const goHome = () => {
    try {
      router.replace("/");
    } catch {
      void retry();
    }
  };

  return (
    <View className="flex-1 bg-paper dark:bg-night items-center justify-center px-8">
      <View className="w-16 h-16 rounded-full bg-primary-tint dark:bg-primary-night items-center justify-center mb-5">
        <Feather name="alert-triangle" size={28} color="#3A9590" />
      </View>
      <Text className="text-xl font-extrabold text-ink dark:text-white text-center mb-2">
        Something went wrong
      </Text>
      <Text className="text-sm font-bold text-ink-soft dark:text-night-soft text-center leading-5 mb-8">
        This screen could not be shown. Try again, or go back to the home
        screen. If it keeps happening, update the app from the
        {Platform.OS === "ios" ? " App Store" : " Play Store"}.
      </Text>
      <View className="w-full flex-row gap-3">
        <TouchableOpacity
          onPress={goHome}
          className="flex-1 h-12 rounded-lg items-center justify-center border border-line dark:border-night-line"
        >
          <Text className="text-ink dark:text-night-soft font-bold">
            Go home
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleRetry}
          disabled={retrying}
          className="flex-1 h-12 rounded-lg items-center justify-center bg-primary-deep"
        >
          <Text className="text-white font-extrabold">
            {retrying ? "Retrying..." : "Try again"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
