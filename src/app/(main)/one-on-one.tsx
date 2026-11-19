import BottomTabs from "@/components/BottomTabs";
import LiveCourseCard from "@/components/LiveCourseCard";
import { themeColors } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import type { LiveCourseSummary, Tutor } from "@/types/live";
import { formatRupees, liveGet } from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// The live classes hub: tutors who take 1:1 trials, and live courses (the
// group classes that replaced standalone group lessons on the web).
const OneOnOne = () => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const { user } = useAuth();
  const [tutors, setTutors] = useState<Tutor[]>([]);
  const [courses, setCourses] = useState<LiveCourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const [t, l] = await Promise.allSettled([
      liveGet<{ teachers: Tutor[] }>("experts/list?limit=48"),
      liveGet<{ courses: LiveCourseSummary[] }>("live-courses/list?limit=6"),
    ]);
    if (t.status === "fulfilled") {
      setTutors(
        (t.value.teachers ?? []).filter(
          (x) => x.mentorshipEnabled && x.trialFrom != null,
        ),
      );
    }
    if (l.status === "fulfilled") setCourses(l.value.courses ?? []);
    setFailed(t.status === "rejected" && l.status === "rejected");
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
        backgroundColor={c.page}
      />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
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
        <View className="px-5 pt-6 pb-2">
          <Text className="text-[28px] leading-9 font-extrabold text-ink dark:text-white">
            Live classes
          </Text>
          <Text className="mt-2 text-[15px] leading-6 text-ink-soft dark:text-night-soft">
            Book a 1:1 trial class with a tutor, or join a live course with a
            group.
          </Text>
          {!!user && (
            <TouchableOpacity
              onPress={() => router.push("/user/live-teaching" as any)}
              className="mt-4 flex-row items-center self-start px-4 h-10 rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-raised"
            >
              <Feather name="video" size={16} color={c.ink} />
              <Text className="ml-2 font-bold text-ink dark:text-white">
                My live classes
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {loading ? (
          <View className="py-16 items-center">
            <ActivityIndicator color="#3A9590" />
          </View>
        ) : failed ? (
          <View className="mx-5 mt-4 p-5 rounded-xl bg-sand dark:bg-night-raised">
            <Text className="text-ink dark:text-white font-semibold">
              Live classes could not be loaded.
            </Text>
            <Text className="mt-1 text-ink-soft dark:text-night-soft">
              Check your connection and try again.
            </Text>
            <TouchableOpacity
              onPress={load}
              className="mt-4 self-start px-5 py-2.5 rounded-lg bg-primary-deep"
            >
              <Text className="font-bold text-white">Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text className="px-5 mt-6 mb-3 text-xl font-extrabold text-ink dark:text-white">
              1:1 tutors
            </Text>
            {tutors.length === 0 ? (
              <Text className="px-5 text-sm text-ink-soft dark:text-night-soft">
                No tutors are taking 1:1 classes right now.
              </Text>
            ) : (
              <View className="mx-5 rounded-xl bg-white dark:bg-night-raised border border-line dark:border-night-line overflow-hidden">
                {tutors.map((t, i) => (
                  <TouchableOpacity
                    key={t.id}
                    onPress={() => router.push(`/tutor/${t.slug}` as any)}
                    activeOpacity={0.7}
                    className={`flex-row items-center px-4 py-4 ${
                      i > 0 ? "border-t border-line dark:border-night-line" : ""
                    }`}
                  >
                    <Image
                      source={{
                        uri:
                          t.avatarUrl ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(t.displayName)}&background=1F5C63&color=fff`,
                      }}
                      className="w-12 h-12 rounded-full bg-sand"
                    />
                    <View className="flex-1 ml-3">
                      <View className="flex-row items-center">
                        <Text
                          numberOfLines={1}
                          className="shrink text-base font-bold text-ink dark:text-white"
                        >
                          {t.displayName}
                        </Text>
                        {t.isVerified && (
                          <MaterialIcons
                            name="verified"
                            size={15}
                            color="#1E6B4F"
                            style={{ marginLeft: 4 }}
                          />
                        )}
                      </View>
                      {!!t.tagline && (
                        <Text
                          numberOfLines={1}
                          className="mt-0.5 text-sm text-ink-soft dark:text-night-soft"
                        >
                          {t.tagline}
                        </Text>
                      )}
                      {t.trialFrom != null && (
                        <Text className="mt-1 text-sm font-bold text-mint dark:text-mint-light">
                          Trial from {formatRupees(t.trialFrom)}
                        </Text>
                      )}
                    </View>
                    <Feather name="chevron-right" size={18} color={c.inkSoft} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View className="px-5 mt-9 mb-3 flex-row items-center justify-between">
              <Text className="text-xl font-extrabold text-ink dark:text-white">
                Live courses
              </Text>
              {courses.length > 0 && (
                <TouchableOpacity onPress={() => router.push("/live-courses" as any)}>
                  <Text className="font-bold text-primary-deep dark:text-primary-light">
                    View all
                  </Text>
                </TouchableOpacity>
              )}
            </View>
            {courses.length === 0 ? (
              <Text className="px-5 text-sm text-ink-soft dark:text-night-soft">
                No live courses are open right now.
              </Text>
            ) : (
              <View className="px-5 gap-4">
                {courses.map((course) => (
                  <LiveCourseCard key={course.id} course={course} />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <BottomTabs />
    </SafeAreaView>
  );
};

export default OneOnOne;
