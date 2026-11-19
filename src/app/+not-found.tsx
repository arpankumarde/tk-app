import Feather from "@react-native-vector-icons/feather";
import { router, Stack } from "expo-router";
import { Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Opened for links the app has no screen for: an old or mistyped testkart.in
// link, or a page that exists only on the website.
export default function NotFound() {
  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night">
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-1 items-center justify-center px-8">
        <View className="w-16 h-16 rounded-full bg-primary-tint dark:bg-primary-night items-center justify-center mb-5">
          <Feather name="compass" size={28} color="#3A9590" />
        </View>
        <Text className="text-xl font-extrabold text-ink dark:text-white text-center mb-2">
          Page not found
        </Text>
        <Text className="text-sm font-bold text-ink-soft dark:text-night-soft text-center leading-5 mb-8">
          This link does not open anything in the app. It may be old, or the
          page may only be on the Testkart website.
        </Text>
        <View className="w-full flex-row gap-3">
          <TouchableOpacity
            onPress={() => router.replace("/search")}
            className="flex-1 h-12 rounded-lg items-center justify-center border border-line dark:border-night-line"
          >
            <Text className="text-ink dark:text-night-soft font-bold">
              Search
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.replace("/")}
            className="flex-1 h-12 rounded-lg items-center justify-center bg-primary-deep"
          >
            <Text className="text-white font-extrabold">Go home</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
