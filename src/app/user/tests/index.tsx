import BottomTabs from "@/components/BottomTabs";
import DetailHeader from "@/components/DetailHeader";
import { useAuth } from "@/context/AuthContext";
import { formatScore } from "@/utils/scoreFormatter";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import EnrolledTestCard from "../_components/EnrolledTestCard";
import { EnrolledTest } from "../types";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const PAGE_LIMIT = 50;
const MAX_PAGES = 10;

type EnrolledTestsApiPayload = {
  enrolledTests?: EnrolledTest[];
  tests?: EnrolledTest[];
  total?: number;
};

type TestsView = "all" | "completed";

type CompletedItem = {
  id: number;
  title: string;
  bestScore?: number | null;
  attemptsCount: number;
  packageTitle: string;
};

// Every enrolled test package, or with view=completed (the account screen's
// "Tests completed" link) only the single tests the student has finished.
// All pages are loaded up front so the completed list is whole.
export default function EnrolledTestsScreen() {
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();
  const params = useLocalSearchParams<{ view?: string }>();

  const [view, setView] = useState<TestsView>(params.view === "completed" ? "completed" : "all");
  const [tests, setTests] = useState<EnrolledTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const fetchTests = useCallback(async () => {
    if (!token) return;
    try {
      const all: EnrolledTest[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const response = await fetch(
          `${BASE_URL}/_api/student/enrolled-tests?page=${page}&limit=${PAGE_LIMIT}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!response.ok) throw new Error("Failed to fetch enrolled tests");
        const data = await response.json();
        const payload = (data.json || data) as EnrolledTestsApiPayload;
        const pageTests =
          payload.enrolledTests ||
          payload.tests ||
          (Array.isArray(payload) ? (payload as EnrolledTest[]) : []);
        all.push(...pageTests);
        const total = payload.total ?? 0;
        if (pageTests.length < PAGE_LIMIT || (total > 0 && all.length >= total)) break;
      }
      setTests(all);
      setError(false);
    } catch (e) {
      console.error("Error fetching enrolled tests:", e);
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    fetchTests();
  }, [fetchTests]);

  const completed = useMemo<CompletedItem[]>(
    () =>
      tests.flatMap((t) =>
        (t.testItems ?? [])
          .filter((item) => item.isCompleted)
          .map((item) => ({
            id: item.id,
            title: item.title,
            bestScore: item.bestScore,
            attemptsCount: item.attemptsCount || 0,
            packageTitle: t.title,
          })),
      ),
    [tests],
  );

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top", "left", "right"]}>
      <StatusBar barStyle={colorScheme === "dark" ? "light-content" : "dark-content"} />
      <DetailHeader title="My tests" />

      <View className="px-5 pt-4 pb-1">
        <View className="flex-row rounded-full bg-sand dark:bg-night-raised p-1">
          {(
            [
              { key: "all", label: "Packages", count: tests.length },
              { key: "completed", label: "Completed", count: completed.length },
            ] as const
          ).map((tab) => {
            const active = view === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setView(tab.key)}
                className={`flex-1 h-10 rounded-full flex-row items-center justify-center ${active ? "bg-white dark:bg-night" : ""}`}
              >
                <Text
                  className={`text-sm font-semibold ${active ? "text-ink dark:text-white" : "text-ink-soft dark:text-night-soft"}`}
                >
                  {tab.label}
                </Text>
                {!loading && (
                  <View
                    className={`ml-2 min-w-[22px] px-1.5 h-5 rounded-full items-center justify-center ${active ? "bg-primary-tint dark:bg-primary-night" : "bg-line dark:bg-night-line"}`}
                  >
                    <Text
                      className={`text-xs font-bold ${active ? "text-primary-deep dark:text-primary-light" : "text-ink-soft dark:text-night-soft"}`}
                    >
                      {tab.count}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 110 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchTests();
            }}
          />
        }
      >
        <TouchableOpacity
          onPress={() => router.push("/user/saved-questions" as any)}
          activeOpacity={0.8}
          accessibilityRole="button"
          className="mb-4 flex-row items-center rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-raised px-4 py-3"
        >
          <View className="w-10 h-10 rounded-xl bg-mint-tint dark:bg-mint-night items-center justify-center">
            <Feather name="bookmark" size={18} color={colorScheme === "dark" ? "#8FD3B6" : "#1E6B4F"} />
          </View>
          <View className="ml-3 flex-1">
            <Text className="text-[15px] font-semibold text-ink dark:text-white">Saved questions</Text>
            <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">
              Questions you saved during tests, with answers
            </Text>
          </View>
          <Feather name="chevron-right" size={20} color="#7C8396" />
        </TouchableOpacity>

        {loading ? (
          <View className="py-20 items-center justify-center">
            <ActivityIndicator color="#3A9590" size="large" />
          </View>
        ) : error && tests.length === 0 ? (
          <EmptyState
            icon="wifi-off"
            title="Could not load your tests"
            text="Check your connection and pull down to try again."
          />
        ) : view === "all" ? (
          tests.length > 0 ? (
            tests.map((test) => <EnrolledTestCard key={test.id} test={test} />)
          ) : (
            <EmptyState
              icon="file-text"
              title="No enrolled tests yet"
              text="Test packages you enroll in will appear here."
              action="Browse tests"
              onAction={() => router.push("/tests" as any)}
            />
          )
        ) : completed.length > 0 ? (
          completed.map((item) => <CompletedRow key={item.id} item={item} />)
        ) : (
          <EmptyState
            icon="check-circle"
            title="No completed tests yet"
            text="Tests you finish will appear here with your best score."
            action="See my test packages"
            onAction={() => setView("all")}
          />
        )}
      </ScrollView>

      <BottomTabs />
    </SafeAreaView>
  );
}

function CompletedRow({ item }: { item: CompletedItem }) {
  const score = formatScore(item.bestScore);
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() =>
        router.push({
          pathname: "/user/portal/test/results",
          params: { testItemId: String(item.id) },
        })
      }
      className="mb-3 flex-row items-center rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
    >
      <View className="w-14 h-14 rounded-2xl bg-mint-tint dark:bg-mint-night items-center justify-center">
        <Text className="text-base font-semibold text-mint dark:text-mint-light" numberOfLines={1}>
          {score === "N/A" ? "-" : score}
        </Text>
        <Text className="text-[10px] font-bold text-mint dark:text-mint-light">Best</Text>
      </View>
      <View className="ml-3 flex-1">
        <Text className="text-[15px] font-semibold text-ink dark:text-white" numberOfLines={2}>
          {item.title}
        </Text>
        <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft" numberOfLines={1}>
          {item.packageTitle}
        </Text>
        <View className="mt-1 flex-row items-center">
          <Feather name="repeat" size={11} color="#7C8396" />
          <Text className="ml-1 text-xs text-ink-soft dark:text-night-soft">
            {item.attemptsCount} attempt{item.attemptsCount === 1 ? "" : "s"}
          </Text>
        </View>
      </View>
      <Feather name="chevron-right" size={20} color="#7C8396" />
    </TouchableOpacity>
  );
}

function EmptyState({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: "file-text" | "check-circle" | "wifi-off";
  title: string;
  text: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View className="items-center rounded-3xl bg-sand dark:bg-night-raised px-6 py-10">
      <View className="w-14 h-14 rounded-2xl bg-white dark:bg-night items-center justify-center">
        <Feather name={icon} size={24} color="#3A9590" />
      </View>
      <Text className="mt-4 text-base font-semibold text-ink dark:text-white">{title}</Text>
      <Text className="mt-1 text-sm text-center text-ink-soft dark:text-night-soft">{text}</Text>
      {!!action && (
        <TouchableOpacity
          onPress={onAction}
          className="mt-5 px-5 h-11 rounded-full items-center justify-center bg-primary-deep"
        >
          <Text className="font-bold text-white">{action}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
