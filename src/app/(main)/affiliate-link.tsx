import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { redirectSystemPath } from "@/app/+native-intent";
import { useAuth } from "@/context/AuthContext";
import { AffiliateLinkGoneError, openAffiliateLink } from "@/utils/affiliateVisit";

type Problem = { code: string; gone: boolean };

/**
 * Opened from an affiliate link (testkart.in/_api/affiliate/visit?ref=<code>,
 * rewritten to ?code= by +native-intent). Registers the visit, so a purchase in
 * the app counts for whoever shared the link, then opens the product.
 */
export default function AffiliateLinkScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const code = params.code ?? "";
  const { token, loading } = useAuth();
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    if (loading || !code || problem) return;
    let active = true;
    openAffiliateLink(code, token)
      .then((path) => {
        if (active) router.replace(redirectSystemPath({ path, initial: false }) as any);
      })
      .catch((error) => {
        if (active) setProblem({ code, gone: error instanceof AffiliateLinkGoneError });
      });
    return () => {
      active = false;
    };
  }, [code, loading, problem, token]);

  const gone = !code || !!problem?.gone;

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night">
      <View className="flex-1 items-center justify-center px-8">
        {code && !problem ? (
          <>
            <ActivityIndicator size="large" color="#3A9590" />
            <Text className="mt-4 text-base font-bold text-ink-soft dark:text-night-soft">
              Opening your link...
            </Text>
          </>
        ) : (
          <>
            <View className="w-16 h-16 rounded-2xl bg-primary-tint dark:bg-primary-night items-center justify-center mb-6">
              <Feather name="alert-circle" size={28} color="#3A9590" />
            </View>
            <Text className="text-xl font-extrabold text-ink dark:text-white text-center">
              {gone ? "Link not available" : "Could not open the link"}
            </Text>
            <Text className="mt-2 text-base font-bold text-ink-soft dark:text-night-soft text-center">
              {gone
                ? "This link is incomplete, or the product is no longer sold on Testkart."
                : "Check your connection and try again."}
            </Text>
            <TouchableOpacity
              onPress={() => (gone ? router.replace("/search") : setProblem(null))}
              accessibilityRole="button"
              activeOpacity={0.85}
              className="mt-8 w-full bg-primary-deep rounded-2xl py-4 items-center"
            >
              <Text className="text-white font-extrabold text-base">
                {gone ? "Search Testkart" : "Try again"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.replace("/")}
              accessibilityRole="button"
              className="mt-4 py-2"
            >
              <Text className="text-base font-bold text-primary-deep dark:text-primary-light">
                Go to home
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
