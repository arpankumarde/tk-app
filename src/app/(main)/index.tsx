import BottomTabs from "@/components/BottomTabs";
import BundleCard from "@/components/BundleCard";
import HomeContentCard from "@/components/HomeContentCard";
import HomeRail from "@/components/HomeRail";
import LiveSpotlightCard, { type LiveSpotlightItem } from "@/components/LiveSpotlightCard";
import StoreHeader from "@/components/StoreHeader";
import StudentVoices from "@/components/StudentVoices";
import TeacherRailCard from "@/components/TeacherRailCard";
import { themeColors } from "@/constants/theme";
import { useNow } from "@/hooks/useNow";
import { liveGet } from "@/utils/liveApi";
import type { BundleListItem } from "@/types/bundle";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

const App = () => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const [topMockTests, setTopMockTests] = useState<any[]>([]);
  const [popularCourses, setPopularCourses] = useState<any[]>([]);
  const [popularNotes, setPopularNotes] = useState<any[]>([]);
  const [popularTeachers, setPopularTeachers] = useState<any[]>([]);
  const [bundles, setBundles] = useState<BundleListItem[]>([]);
  const [liveTeacherIds, setLiveTeacherIds] = useState<Set<number>>(new Set());
  const [liveTests, setLiveTests] = useState<LiveSpotlightItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(60000);
  const [error, setError] = useState<string | null>(null);

  const fetchHomeData = useCallback(async (quiet = false) => {
    try {
      if (!quiet) setLoading(true);
      setError(null);
      const response = await fetch(`${BASE_URL}/_api/homepage/data`);
      if (!response.ok) throw new Error("Failed to fetch data");
      const data = await response.json();

      const payload = data.json || data;

      setTopMockTests(payload.topMockTests || []);
      setPopularCourses(payload.popularCourses || []);
      setPopularNotes(payload.popularNotes || []);
      setPopularTeachers(payload.popularTeachers || []);
      setLiveTests(payload.liveTestSpotlight || []);
    } catch (err: any) {
      console.error("Home fetch error:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Bundles aren't part of /homepage/data, so they load on their own and never
  // block (or fail) the rest of the home screen.
  const fetchBundles = useCallback(async () => {
    try {
      const response = await fetch(
        `${BASE_URL}/_api/bundles/list?limit=6&sort=popular`,
      );
      if (!response.ok) return;
      const data = await response.json();
      const payload = data.json || data;
      setBundles(payload.bundles || []);
    } catch (err) {
      console.error("Bundles fetch error:", err);
    }
  }, []);

  // Who takes 1:1 classes or runs a live course, for the "Teaches live" tag on
  // teacher cards. Neither list is part of /homepage/data, and a failure only
  // hides the tag.
  const fetchLiveTeachers = useCallback(async () => {
    const [tutors, courses] = await Promise.allSettled([
      liveGet<{ teachers: { id: number; mentorshipEnabled?: boolean; trialFrom?: number | null }[] }>(
        "experts/list?limit=48",
      ),
      liveGet<{ courses: { teacher?: { id: number } | null }[] }>("live-courses/list?limit=60"),
    ]);
    const ids = new Set<number>();
    if (tutors.status === "fulfilled") {
      for (const t of tutors.value.teachers ?? []) {
        if (t.mentorshipEnabled && t.trialFrom != null) ids.add(t.id);
      }
    }
    if (courses.status === "fulfilled") {
      for (const c of courses.value.courses ?? []) {
        if (c.teacher?.id != null) ids.add(c.teacher.id);
      }
    }
    setLiveTeacherIds(ids);
  }, []);

  useEffect(() => {
    fetchHomeData();
    fetchBundles();
    fetchLiveTeachers();
  }, [fetchHomeData, fetchBundles, fetchLiveTeachers]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([fetchHomeData(true), fetchBundles(), fetchLiveTeachers()]);
    setRefreshing(false);
  }, [fetchHomeData, fetchBundles, fetchLiveTeachers]);

  const openLiveTests = liveTests.filter((t) => new Date(t.endTime).getTime() > now);
  const voiceSources = topMockTests
    .filter((t) => (t.reviewsCount ?? 0) > 0)
    .slice(0, 4)
    .map((t) => ({ id: t.id, slug: t.slug, title: t.title }));

  const hasContent =
    topMockTests.length > 0 ||
    popularCourses.length > 0 ||
    popularNotes.length > 0 ||
    popularTeachers.length > 0 ||
    bundles.length > 0;

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StoreHeader />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        className="bg-paper dark:bg-night"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#3A9590"]} tintColor="#3A9590" />
        }
      >

        {loading ? (
          <View className="py-20 items-center justify-center">
            <ActivityIndicator size="large" color={c.ink} />
            <Text className="mt-4 text-ink-soft dark:text-night-soft font-medium">
              Loading content...
            </Text>
          </View>
        ) : error ? (
          <View className="px-6 py-10 items-center">
            <Text className="text-ink dark:text-white font-semibold mb-1 text-center">
              Home could not be loaded.
            </Text>
            <Text className="text-ink-soft dark:text-night-soft mb-4 text-center">
              Check your connection and try again.
            </Text>
            <TouchableOpacity
              onPress={() => fetchHomeData()}
              className="bg-ink dark:bg-paper px-8 py-3 rounded-lg"
            >
              <Text className="text-white dark:text-ink font-bold">Try again</Text>
            </TouchableOpacity>
          </View>
        ) : !hasContent ? (
          <View className="px-6 py-20 items-center">
            <Text className="text-ink-soft dark:text-night-soft font-medium text-center">
              Nothing to show right now. Check back soon.
            </Text>
          </View>
        ) : (
          <>
            <View className="h-5" />

            <HomeRail
              title="Top mock tests"
              kind="test"
              viewAllHref="/tests"
              data={topMockTests}
              keyExtractor={(item) => `test-${item.id}`}
              renderItem={(item) => <HomeContentCard kind="test" item={item} />}
            />

            <HomeRail
              title="Live tests"
              kind="live"
              viewAllHref="/live"
              data={openLiveTests}
              keyExtractor={(item) => `live-${item.id}`}
              renderItem={(item) => <LiveSpotlightCard item={item} now={now} />}
            />

            <HomeRail
              title="Save more with bundles"
              kind="bundle"
              viewAllHref="/bundles"
              data={bundles}
              keyExtractor={(item) => `bundle-${item.id}`}
              renderItem={(item) => <BundleCard bundle={item} variant="rail" />}
            />

            <HomeRail
              title="Popular courses"
              kind="course"
              viewAllHref="/courses"
              data={popularCourses}
              keyExtractor={(item) => `course-${item.id}`}
              renderItem={(item) => (
                <HomeContentCard kind="course" item={item} />
              )}
            />

            <StudentVoices sources={voiceSources} />

            <HomeRail
              title="Popular notes"
              kind="note"
              viewAllHref="/shop"
              data={popularNotes}
              keyExtractor={(item) => `note-${item.id}`}
              renderItem={(item) => <HomeContentCard kind="note" item={item} />}
            />

            <HomeRail
              title="Popular teachers"
              kind="teacher"
              data={popularTeachers}
              keyExtractor={(item) => `teacher-${item.id}`}
              renderItem={(item) => <TeacherRailCard teacher={item} teachesLive={liveTeacherIds.has(item.id)} />}
            />
          </>
        )}
        <View className="h-10" />
      </ScrollView>
      <BottomTabs />
    </SafeAreaView>
  );
};

export default App;
