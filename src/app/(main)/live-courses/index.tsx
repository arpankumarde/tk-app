import DetailHeader from "@/components/DetailHeader";
import LiveCourseCard from "@/components/LiveCourseCard";
import type { LiveCourseSummary } from "@/types/live";
import { liveGet } from "@/utils/liveApi";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function LiveCourses() {
  const [courses, setCourses] = useState<LiveCourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await liveGet<{ courses: LiveCourseSummary[] }>(
        "live-courses/list?limit=60",
      );
      setCourses(data.courses ?? []);
      setError(null);
    } catch (e: any) {
      setError(e?.message || "Could not load live courses.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <DetailHeader title="Live courses" />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3A9590" />
        </View>
      ) : (
        <FlatList
          data={courses}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
          ListHeaderComponent={
            <Text className="text-sm leading-5 text-ink-soft dark:text-night-soft">
              Group classes with a teacher on a fixed timetable. Join each class
              live from your live classes.
            </Text>
          }
          renderItem={({ item }) => <LiveCourseCard course={item} />}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16">
              <Text className="text-base font-bold text-ink dark:text-white text-center">
                {error || "No live courses are open right now."}
              </Text>
              {!!error && (
                <TouchableOpacity
                  onPress={load}
                  className="mt-4 px-5 h-11 rounded-lg items-center justify-center bg-primary-deep"
                >
                  <Text className="text-white font-bold">Try again</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
