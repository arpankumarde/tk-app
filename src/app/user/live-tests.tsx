import BottomTabs from "@/components/BottomTabs";
import DetailHeader from "@/components/DetailHeader";
import { TestsApiError, testsGet } from "@/components/leaderboard/api";
import Placeholder from "@/constants/placeholder";
import { useAuth } from "@/context/AuthContext";
import { useNow } from "@/hooks/useNow";
import type { EnrolledLiveTest } from "@/types/tests-extra";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Phase = "upcoming" | "live" | "ended";

const phaseOf = (t: EnrolledLiveTest, now: number): Phase => {
  const end = new Date(t.endTime).getTime();
  const start = t.startTime ? new Date(t.startTime).getTime() : null;
  if (t.status === "ended" || end < now) return "ended";
  if (t.status === "live" || (start !== null && start <= now)) return "live";
  return "upcoming";
};

const formatWhen = (iso: string, withTime: boolean) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : { year: "numeric" }),
  });

// The web's /student/live: the live tests the student has joined, live and
// upcoming first, then past ones with the result or the leaderboard.
export default function MyLiveTestsScreen() {
  const { token, invalidateSession } = useAuth();
  const { colorScheme } = useColorScheme();
  const now = useNow(30000);

  const [tests, setTests] = useState<EnrolledLiveTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [openingId, setOpeningId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const payload = await testsGet<{ enrolledLiveTests: EnrolledLiveTest[] }>(
        "student/enrolled-live-tests",
        token,
      );
      setTests(payload.enrolledLiveTests ?? []);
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

  // The list has no test item id, so the result screen's id comes from the details.
  const openResult = async (test: EnrolledLiveTest) => {
    if (!token) return;
    setOpeningId(test.id);
    try {
      const details = await testsGet<{ mockTestDetails?: { firstTestItemId?: number } }>(
        `live-tests/details?slug=${encodeURIComponent(test.slug)}`,
        token,
      );
      const testItemId = details.mockTestDetails?.firstTestItemId;
      if (!testItemId) throw new Error("missing test item");
      router.push({
        pathname: "/user/live-portal/results",
        params: { testItemId: String(testItemId) },
      });
    } catch (e) {
      if (e instanceof TestsApiError && e.authFailed) {
        await invalidateSession();
        return;
      }
      Alert.alert("Could not open your result", "Check your connection and try again.");
    } finally {
      setOpeningId(null);
    }
  };

  const active = tests.filter((t) => phaseOf(t, now) !== "ended");
  const past = tests.filter((t) => phaseOf(t, now) === "ended");

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top", "left", "right"]}>
      <StatusBar barStyle={colorScheme === "dark" ? "light-content" : "dark-content"} />
      <DetailHeader title="My live tests" />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 110 }}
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
        ) : error && tests.length === 0 ? (
          <Empty
            icon="wifi-off"
            title="Could not load your live tests"
            text="Check your connection and pull down to try again."
          />
        ) : tests.length === 0 ? (
          <Empty
            icon="radio"
            title="No live tests yet"
            text="Live tests you join show up here."
            action="Browse live tests"
            onAction={() => router.push("/live" as any)}
          />
        ) : (
          <>
            {active.length > 0 ? (
              <>
                <SectionTitle>Live and upcoming</SectionTitle>
                {active.map((t) => (
                  <LiveTestRow
                    key={t.id}
                    test={t}
                    phase={phaseOf(t, now)}
                    opening={openingId === t.id}
                    onResult={() => openResult(t)}
                  />
                ))}
              </>
            ) : null}

            <SectionTitle>Past tests</SectionTitle>
            {past.length === 0 ? (
              <Empty
                icon="radio"
                title="No past tests yet"
                text="Your rank and score show up here after a live test ends."
              />
            ) : (
              past.map((t) => (
                <LiveTestRow
                  key={t.id}
                  test={t}
                  phase="ended"
                  opening={openingId === t.id}
                  onResult={() => openResult(t)}
                />
              ))
            )}
          </>
        )}
      </ScrollView>

      <BottomTabs />
    </SafeAreaView>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text className="mt-2 mb-3 text-lg font-extrabold text-ink dark:text-white">{children}</Text>
  );
}

const CHIP: Record<string, { label: string; box: string; text: string }> = {
  live: { label: "Live now", box: "bg-peach-tint dark:bg-peach-night", text: "text-peach dark:text-peach-light" },
  upcoming: { label: "Upcoming", box: "bg-sky-tint dark:bg-sky-night", text: "text-sky dark:text-sky-light" },
  attempted: { label: "Attempted", box: "bg-mint-tint dark:bg-mint-night", text: "text-mint dark:text-mint-light" },
  missed: { label: "Missed", box: "bg-sand dark:bg-night", text: "text-ink-soft dark:text-night-soft" },
};

function LiveTestRow({
  test,
  phase,
  opening,
  onResult,
}: {
  test: EnrolledLiveTest;
  phase: Phase;
  opening: boolean;
  onResult: () => void;
}) {
  const chip =
    CHIP[phase === "ended" ? (test.hasAttempted ? "attempted" : "missed") : phase];

  const when =
    phase === "ended"
      ? `Ended ${formatWhen(test.endTime, false)}`
      : phase === "live"
        ? `Ends ${formatWhen(test.endTime, true)}`
        : test.startTime
          ? `Starts ${formatWhen(test.startTime, true)}`
          : "Start time to be announced";

  const openDetails = () => router.push(`/live/${test.slug}` as any);

  const action =
    phase === "ended"
      ? test.hasAttempted
        ? { label: "View my result", onPress: onResult, solid: true }
        : { label: "View leaderboard", onPress: openDetails, solid: false }
      : phase === "live" && !test.hasAttempted
        ? {
            label: "Join now",
            onPress: () => router.push(`/user/live-portal/${test.slug}` as any),
            solid: true,
          }
        : { label: "View details", onPress: openDetails, solid: true };

  return (
    <View className="mb-3 rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4">
      <TouchableOpacity activeOpacity={0.8} onPress={openDetails} className="flex-row">
        <View className="w-24 aspect-video rounded-xl overflow-hidden bg-sand dark:bg-night">
          <Image
            source={{ uri: test.thumbnailUrl || Placeholder.LIVE }}
            className="w-full h-full"
            resizeMode="cover"
          />
        </View>
        <View className="ml-3 flex-1">
          <View className="flex-row">
            <View className={`px-2 py-0.5 rounded-md ${chip.box}`}>
              <Text className={`text-[11px] font-extrabold ${chip.text}`}>{chip.label}</Text>
            </View>
          </View>
          <Text
            numberOfLines={2}
            className="mt-1 text-[15px] font-semibold text-ink dark:text-white"
          >
            {test.title}
          </Text>
          <Text numberOfLines={1} className="text-xs text-ink-soft dark:text-night-soft">
            by {test.teacherName}
          </Text>
        </View>
      </TouchableOpacity>

      <View className="mt-3 flex-row items-center">
        <Feather name="calendar" size={14} color="#3A9590" />
        <Text className="ml-1.5 flex-1 text-xs font-semibold text-ink dark:text-night-soft">
          {when}
        </Text>
        <TouchableOpacity
          onPress={action.onPress}
          disabled={opening}
          className={`h-10 px-4 rounded-xl items-center justify-center ${
            action.solid
              ? "bg-primary-deep"
              : "border border-line dark:border-night-line"
          }`}
        >
          {opening ? (
            <ActivityIndicator size="small" color={action.solid ? "white" : "#3A9590"} />
          ) : (
            <Text
              className={`text-sm font-bold ${action.solid ? "text-white" : "text-ink dark:text-white"}`}
            >
              {action.label}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Empty({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: FeatherIconName;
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
