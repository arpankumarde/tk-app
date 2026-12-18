import Blob from "@/components/Blob";
import BottomTabs from "@/components/BottomTabs";
import LiveCourseCard from "@/components/LiveCourseCard";
import TutorCard, { subjectLabel } from "@/components/TutorCard";
import TutorFilterSheet, {
  countTutorFilters,
  matchesTutorFilters,
  NO_TUTOR_FILTERS,
} from "@/components/TutorFilterSheet";
import { themeColors, tintColors, type TintName } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import type { LiveCourseSummary, Tutor } from "@/types/live";
import { liveGet } from "@/utils/liveApi";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { router } from "expo-router";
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

const STEPS: { icon: FeatherIconName; tint: TintName; title: string; body: string }[] = [
  { icon: "user-check", tint: "rose", title: "Pick a tutor", body: "By subject, language and price" },
  { icon: "calendar", tint: "butter", title: "Choose a time", body: "25 or 50 min, any day in 3 weeks" },
  { icon: "video", tint: "mint", title: "Join in the app", body: "Video, chat and whiteboard" },
];

const topSubjects = (tutors: Tutor[]) => {
  const counts = new Map<string, number>();
  for (const t of tutors) {
    for (const s of new Set((t.expertiseAreas ?? []).map(subjectLabel))) {
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([s]) => s);
};

type TutorPage = {
  teachers: Tutor[];
  totalPages?: number;
  languageOptions?: { label: string }[];
};

// 48 is the most the server returns at once. Filters run on the whole list, so
// the other pages are read too.
const loadTutors = async (): Promise<TutorPage> => {
  const first = await liveGet<TutorPage>("experts/list?limit=48");
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, (first.totalPages ?? 1) - 1) }, (_, i) =>
      liveGet<TutorPage>(`experts/list?limit=48&page=${i + 2}`),
    ),
  );
  const byId = new Map(
    [first, ...rest].flatMap((p) => p.teachers ?? []).map((t) => [t.id, t]),
  );
  return { ...first, teachers: [...byId.values()] };
};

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
  const [subject, setSubject] = useState<string | null>(null);
  const subjects = topSubjects(tutors);
  const [languages, setLanguages] = useState<string[]>([]);
  const [filters, setFilters] = useState(NO_TUTOR_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterCount = countTutorFilters(filters);
  const subjectTutors = subject
    ? tutors.filter((t) => (t.expertiseAreas ?? []).map(subjectLabel).includes(subject))
    : tutors;
  const shownTutors = subjectTutors.filter((t) => matchesTutorFilters(t, filters));
  const peach = tintColors("peach", colorScheme);

  const load = useCallback(async () => {
    const [t, l] = await Promise.allSettled([
      loadTutors(),
      liveGet<{ courses: LiveCourseSummary[] }>("live-courses/list?limit=6"),
    ]);
    if (t.status === "fulfilled") {
      setLanguages((t.value.languageOptions ?? []).map((l) => l.label));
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
        <View className="mx-5 mt-4 rounded-3xl overflow-hidden" style={{ backgroundColor: peach.bg }}>
          {(["butter", "lavender", "mint"] as const).map((t, i) => (
            <View
              key={t}
              style={{ position: "absolute", top: [-26, 54, 112][i], right: [-20, 70, -8][i] }}
            >
              <Blob size={[96, 52, 64][i]} variant={i + 1} color={tintColors(t, colorScheme).blob} />
            </View>
          ))}
          <View style={{ position: "absolute", top: 34, right: 26 }}>
            <Blob size={58} variant={0} color={peach.blob}>
              <Feather name="video" size={22} color={peach.fg} />
            </Blob>
          </View>
          <View className="p-5 pr-28">
            <Text className="text-[13px] font-extrabold" style={{ color: peach.fg }}>
              Live classes
            </Text>
            <Text className="mt-1 text-[26px] leading-8 font-extrabold text-ink dark:text-white">
              Learn face to face with a tutor
            </Text>
            <Text className="mt-2 text-sm leading-5 text-ink-soft dark:text-night-soft">
              Start with a low-cost trial. Book 1:1 classes or join a live batch.
            </Text>
          </View>
          {!!user && (
            <View className="px-5 pb-5 -mt-1">
              <TouchableOpacity
                onPress={() => router.push("/user/live-teaching" as any)}
                activeOpacity={0.85}
                className="flex-row items-center self-start px-4 h-10 rounded-full bg-white dark:bg-night-raised border border-line dark:border-night-line"
              >
                <Feather name="calendar" size={15} color={c.ink} />
                <Text className="ml-2 font-bold text-ink dark:text-white">My live classes</Text>
                <Feather name="chevron-right" size={15} color={c.inkSoft} style={{ marginLeft: 2 }} />
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View className="mx-5 mt-4 flex-row" style={{ gap: 8 }}>
          {STEPS.map((step, i) => {
            const t = tintColors(step.tint, colorScheme);
            return (
              <View
                key={step.title}
                className="flex-1 rounded-2xl p-3 bg-white dark:bg-night-raised border border-line dark:border-night-line"
              >
                <View className="flex-row items-center justify-between">
                  <View className="w-8 h-8 rounded-full items-center justify-center" style={{ backgroundColor: t.bg }}>
                    <Feather name={step.icon} size={15} color={t.fg} />
                  </View>
                  <Text className="text-xs font-extrabold text-ink-soft dark:text-night-soft">{i + 1}</Text>
                </View>
                <Text className="mt-2 text-[13px] font-extrabold text-ink dark:text-white">{step.title}</Text>
                <Text className="mt-0.5 text-[11px] leading-[15px] text-ink-soft dark:text-night-soft">
                  {step.body}
                </Text>
              </View>
            );
          })}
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
            <View className="px-5 mt-8 flex-row items-baseline justify-between">
              <Text className="text-xl font-extrabold text-ink dark:text-white">1:1 tutors</Text>
              {tutors.length > 0 ? (
                <Text className="text-sm text-ink-soft dark:text-night-soft">
                  {shownTutors.length} {shownTutors.length === 1 ? "tutor" : "tutors"}
                </Text>
              ) : null}
            </View>
            {subjects.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
                className="mt-3"
              >
                {[null, ...subjects].map((s) => {
                  const active = subject === s;
                  return (
                    <TouchableOpacity
                      key={s ?? "all"}
                      onPress={() => setSubject(s)}
                      activeOpacity={0.85}
                      className={`h-9 px-4 rounded-full items-center justify-center border ${
                        active
                          ? "bg-primary-deep border-primary-deep"
                          : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                      }`}
                    >
                      <Text className={`text-sm font-bold ${active ? "text-white" : "text-ink dark:text-white"}`}>
                        {s ?? "All subjects"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}
            {tutors.length > 0 ? (
              <TouchableOpacity
                onPress={() => setFilterOpen(true)}
                activeOpacity={0.85}
                accessibilityRole="button"
                className="mx-5 mt-3 flex-row items-center self-start h-10 px-4 rounded-full border border-line dark:border-night-line bg-white dark:bg-night-raised"
              >
                <Feather name="sliders" size={15} color="#3A9590" />
                <Text className="ml-2 text-sm font-bold text-primary-deep dark:text-primary-light">
                  {filterCount > 0 ? `Filters (${filterCount})` : "Filters"}
                </Text>
              </TouchableOpacity>
            ) : null}
            {tutors.length === 0 ? (
              <Text className="px-5 mt-3 text-sm text-ink-soft dark:text-night-soft">
                No tutors are taking 1:1 classes right now.
              </Text>
            ) : shownTutors.length === 0 ? (
              <View className="mx-5 mt-4 p-5 rounded-xl bg-sand dark:bg-night-raised">
                <Text className="font-semibold text-ink dark:text-white">
                  No tutors match these filters
                </Text>
                <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">
                  Try removing a filter or widening your price range.
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setSubject(null);
                    setFilters(NO_TUTOR_FILTERS);
                  }}
                  className="mt-4 self-start px-5 py-2.5 rounded-lg bg-primary-deep"
                >
                  <Text className="font-bold text-white">Clear filters</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View className="px-5 mt-4" style={{ gap: 12 }}>
                {shownTutors.map((t) => (
                  <TutorCard key={t.id} tutor={t} />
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
              <View className="px-5" style={{ gap: 12 }}>
                {courses.map((course) => (
                  <LiveCourseCard key={course.id} course={course} />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <BottomTabs />
      {filterOpen ? (
        <TutorFilterSheet
          tutors={subjectTutors}
          languages={languages}
          initial={filters}
          onApply={(next) => {
            setFilters(next);
            setFilterOpen(false);
          }}
          onClose={() => setFilterOpen(false)}
        />
      ) : null}
    </SafeAreaView>
  );
};

export default OneOnOne;
