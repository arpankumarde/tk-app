import DetailHeader from "@/components/DetailHeader";
import LeaderboardBoard from "@/components/leaderboard/LeaderboardBoard";
import { useTestLeaderboard } from "@/components/leaderboard/useTestLeaderboard";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { RefreshControl, ScrollView, StatusBar, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// One test paper's leaderboard, the web's
// /student/tests/:enrolledTestId/leaderboard/:testItemId. Optional params:
// title (the paper's name) and scheduled=1 (the paper has not opened yet).
export default function TestItemLeaderboardScreen() {
  const params = useLocalSearchParams<{
    testItemId: string;
    title?: string;
    scheduled?: string;
  }>();
  const { colorScheme } = useColorScheme();
  const testItemId = Number(first(params.testItemId));
  const title = first(params.title);
  const scheduled = first(params.scheduled) === "1";

  const state = useTestLeaderboard(testItemId);
  const hasRank = !!state.data?.currentUserBestRank;
  const showActions = !scheduled && !!state.data && !state.locked;

  const openPortal = () =>
    router.push({ pathname: "/user/portal/[slug]", params: { slug: String(testItemId) } });
  const openResult = () =>
    router.push({
      pathname: "/user/portal/test/results",
      params: { testItemId: String(testItemId) },
    });

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top", "left", "right"]}>
      <StatusBar barStyle={colorScheme === "dark" ? "light-content" : "dark-content"} />
      <DetailHeader title="Leaderboard" />
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48 }}
        refreshControl={
          <RefreshControl refreshing={state.loading && !!state.data} onRefresh={state.reload} />
        }
      >
        {title ? (
          <View className="flex-row items-center mb-4">
            <View className="w-11 h-11 rounded-2xl bg-butter-tint dark:bg-butter-night items-center justify-center">
              <Feather name="award" size={20} color={colorScheme === "dark" ? "#EFCB6E" : "#8F4E0E"} />
            </View>
            <Text
              numberOfLines={2}
              className="ml-3 flex-1 text-lg font-extrabold text-ink dark:text-white"
            >
              {title}
            </Text>
          </View>
        ) : null}

        {showActions ? (
          <View className="flex-row mb-5" style={{ gap: 10 }}>
            {hasRank ? (
              <>
                <TouchableOpacity
                  onPress={openPortal}
                  className="flex-1 h-12 rounded-xl border border-line dark:border-night-line flex-row items-center justify-center"
                >
                  <Feather name="repeat" size={16} color="#3A9590" />
                  <Text className="ml-2 font-bold text-ink dark:text-white">Retake</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={openResult}
                  className="flex-1 h-12 rounded-xl bg-primary-deep flex-row items-center justify-center"
                >
                  <Feather name="eye" size={16} color="white" />
                  <Text className="ml-2 font-bold text-white">View result</Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                onPress={openPortal}
                className="flex-1 h-12 rounded-xl bg-primary-deep flex-row items-center justify-center"
              >
                <Feather name="play-circle" size={16} color="white" />
                <Text className="ml-2 font-bold text-white">Take the test</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        <LeaderboardBoard state={state} />
      </ScrollView>
    </SafeAreaView>
  );
}
