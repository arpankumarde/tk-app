import BottomTabs from "@/components/BottomTabs";
import DetailHeader from "@/components/DetailHeader";
import { TestsApiError, testsGet } from "@/components/leaderboard/api";
import { useAuth } from "@/context/AuthContext";
import type { LeaderboardSeries } from "@/types/tests-extra";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// The web's /student/tests/leaderboards: every series the student may see the
// rankings of (enrolled, or attempted one of its papers). ?series=<id> picks one.
export default function LeaderboardsScreen() {
  const { token, invalidateSession } = useAuth();
  const { colorScheme } = useColorScheme();
  const params = useLocalSearchParams<{ series?: string }>();

  const [series, setSeries] = useState<LeaderboardSeries[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(
    params.series ? Number(params.series) : null,
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const payload = await testsGet<{ series: LeaderboardSeries[] }>(
        "student/leaderboards",
        token,
      );
      setSeries(payload.series ?? []);
      setError(false);
    } catch (e) {
      if (e instanceof TestsApiError && e.authFailed) {
        await invalidateSession();
        return;
      }
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, invalidateSession]);

  useEffect(() => {
    load();
  }, [load]);

  const selected = series.find((s) => s.id === selectedId) ?? series[0];

  const openSeries = (s: LeaderboardSeries) =>
    s.access === "enrolled"
      ? router.push({ pathname: "/user/tests/[slug]", params: { slug: s.slug } })
      : router.push(`/tests/${s.slug}` as any);

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top", "left", "right"]}>
      <StatusBar barStyle={colorScheme === "dark" ? "light-content" : "dark-content"} />
      <DetailHeader title="Leaderboards" />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 110 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
      >
        {loading ? (
          <View className="py-20 items-center">
            <ActivityIndicator size="large" color="#3A9590" />
          </View>
        ) : error && series.length === 0 ? (
          <Empty
            icon="wifi-off"
            title="Could not load your leaderboards"
            text="Check your connection and pull down to try again."
          />
        ) : !selected ? (
          <Empty
            icon="award"
            title="No leaderboards yet"
            text="Take a test and its leaderboard shows up here."
            action="Browse tests"
            onAction={() => router.push("/tests" as any)}
          />
        ) : (
          <>
            {series.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
                className="mb-5"
              >
                {series.map((s) => {
                  const active = s.id === selected.id;
                  return (
                    <TouchableOpacity
                      key={s.id}
                      onPress={() => setSelectedId(s.id)}
                      className={`max-w-[240px] px-4 py-2.5 rounded-2xl border ${
                        active
                          ? "bg-primary-deep border-primary-deep"
                          : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                      }`}
                    >
                      <Text
                        numberOfLines={1}
                        className={`text-sm font-bold ${active ? "text-white" : "text-ink dark:text-white"}`}
                      >
                        {s.title}
                      </Text>
                      {s.examName ? (
                        <Text
                          numberOfLines={1}
                          className={`text-[11px] mt-0.5 ${active ? "text-white" : "text-ink-soft dark:text-night-soft"}`}
                        >
                          {s.examName}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            <View className="px-5">
              <View className="flex-row items-center justify-between mb-3">
                <Text
                  numberOfLines={2}
                  className="flex-1 pr-3 text-lg font-extrabold text-ink dark:text-white"
                >
                  {selected.title}
                </Text>
                <TouchableOpacity onPress={() => openSeries(selected)} hitSlop={8}>
                  <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
                    Open series
                  </Text>
                </TouchableOpacity>
              </View>

              {selected.items.length === 0 ? (
                <Empty
                  icon="file-text"
                  title="No tests in this series yet"
                  text="Rankings appear once its tests are out."
                />
              ) : (
                selected.items.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.8}
                    onPress={() =>
                      router.push({
                        pathname: "/user/tests/leaderboard/[testItemId]",
                        params: { testItemId: String(item.id), title: item.title },
                      })
                    }
                    className="mb-3 flex-row items-center rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
                  >
                    <View className="w-11 h-11 rounded-2xl bg-butter-tint dark:bg-butter-night items-center justify-center">
                      <Feather
                        name="award"
                        size={18}
                        color={colorScheme === "dark" ? "#EFCB6E" : "#8F4E0E"}
                      />
                    </View>
                    <Text
                      numberOfLines={2}
                      className="ml-3 flex-1 text-[15px] font-semibold text-ink dark:text-white"
                    >
                      {item.title}
                    </Text>
                    <Feather name="chevron-right" size={20} color="#7C8396" />
                  </TouchableOpacity>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>

      <BottomTabs />
    </SafeAreaView>
  );
}

function Empty({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: "award" | "wifi-off" | "file-text";
  title: string;
  text: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View className="mx-5 items-center rounded-3xl bg-sand dark:bg-night-raised px-6 py-10">
      <View className="w-14 h-14 rounded-2xl bg-white dark:bg-night items-center justify-center">
        <Feather name={icon} size={24} color="#3A9590" />
      </View>
      <Text className="mt-4 text-base font-semibold text-ink dark:text-white">{title}</Text>
      <Text className="mt-1 text-sm text-center text-ink-soft dark:text-night-soft">{text}</Text>
      {action ? (
        <TouchableOpacity
          onPress={onAction}
          className="mt-5 px-5 h-11 rounded-full items-center justify-center bg-primary-deep"
        >
          <Text className="font-bold text-white">{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
