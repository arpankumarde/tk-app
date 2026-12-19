import Feather from "@react-native-vector-icons/feather";
import * as ScreenOrientation from "expo-screen-orientation";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Image,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import DetailHeader from "@/components/DetailHeader";
import DocumentViewer from "@/components/DocumentViewer";
import LessonPdfPages from "@/components/LessonPdfPages";
import RichText from "@/components/RichText";
import { themeColors, tintColors } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { usePreventScreenCapture } from "@/hooks/usePreventScreenCapture";
import { isAuthError } from "@/utils/authError";
import { readCourseResume, saveLastLesson } from "@/utils/courseResume";
import CourseOutline from "./_components/CourseOutline";
import {
  type CourseDetail,
  type CourseLesson,
  type CourseProgress,
  type CourseSection,
  formatMinutes,
  lessonKind,
  parseQuizQuestions,
  pickResumeLesson,
  sumMinutes,
} from "./_components/courseTypes";
import LessonPdfDownload from "./_components/LessonPdfDownload";
import LessonQuiz from "./_components/LessonQuiz";
import LessonVideo from "./_components/LessonVideo";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

const errorText = (payload: any, fallback: string) =>
  typeof payload?.error === "string"
    ? payload.error
    : Array.isArray(payload?.error)
      ? payload.error[0]?.message || fallback
      : fallback;

const isVideoFile = (url: string) =>
  url.toLowerCase().endsWith(".mp4") || url.includes("/course_videos/");

type LoadError = { message: string; ended: boolean };

const CoursePlayerScreen = () => {
  usePreventScreenCapture("course-player");
  const { id } = useLocalSearchParams();
  const courseId = Number(Array.isArray(id) ? id[0] : id);
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const lavender = tintColors("lavender", colorScheme);
  const mint = tintColors("mint", colorScheme);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { token, invalidateSession } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<LoadError | null>(null);
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [sections, setSections] = useState<CourseSection[]>([]);
  const [progress, setProgress] = useState<CourseProgress | null>(null);
  const [lastLessonId, setLastLessonId] = useState<number | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<CourseLesson | null>(
    null,
  );
  const [markingComplete, setMarkingComplete] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [forcedLandscape, setForcedLandscape] = useState(false);
  const drawerAnim = useRef(new Animated.Value(0)).current;
  const drawerWidth = Math.min(width * 0.86, 420);

  const allLessons = useMemo(
    () => sections.flatMap((s) => s.lessons),
    [sections],
  );
  const completed = useMemo(
    () => new Set(progress?.completedLessonIds ?? []),
    [progress],
  );
  const doneCount = allLessons.filter((l) => completed.has(l.id)).length;
  const percent = Math.min(
    100,
    Math.round(progress?.completionPercentage ?? 0),
  );
  const finished =
    allLessons.length > 0 &&
    (percent >= 100 || doneCount === allLessons.length);
  const resumeLesson = useMemo(
    () => pickResumeLesson(allLessons, completed, lastLessonId),
    [allLessons, completed, lastLessonId],
  );
  const totalMinutes = sumMinutes(allLessons);

  const currentIndex = selectedLesson
    ? allLessons.findIndex((l) => l.id === selectedLesson.id)
    : -1;
  const currentSection = selectedLesson
    ? sections.find((s) => s.id === selectedLesson.sectionId)
    : undefined;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < allLessons.length - 1;
  const isVideo = selectedLesson?.contentType === "video";
  const landscape = isVideo && width > height;
  const currentDone = selectedLesson ? completed.has(selectedLesson.id) : false;

  useEffect(() => {
    if (!courseId || !token) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [lessonsRes, progressRes, resume] = await Promise.all([
          fetch(
            `${BASE_URL}/_api/student/course/lessons?courseId=${courseId}`,
            { headers },
          ),
          fetch(
            `${BASE_URL}/_api/student/course/progress?courseId=${courseId}`,
            { headers },
          ),
          readCourseResume(courseId),
        ]);
        const lessonsData = await lessonsRes.json().catch(() => null);
        const lessonsPayload = lessonsData?.json || lessonsData;
        if (!active) return;
        if (isAuthError(lessonsRes.status, lessonsPayload)) {
          await invalidateSession();
          return;
        }
        if (!lessonsRes.ok || !lessonsPayload?.course) {
          setError({
            message:
              lessonsRes.status === 403
                ? "Your access to this course has ended. Renew it from the course page to keep learning."
                : errorText(
                    lessonsPayload,
                    "Could not load this course. Check your connection and try again.",
                  ),
            ended: lessonsRes.status === 403,
          });
          return;
        }
        const progressData = progressRes.ok
          ? await progressRes.json().catch(() => null)
          : null;
        if (!active) return;
        setCourse(lessonsPayload.course);
        setSections(lessonsPayload.sections || []);
        setProgress(progressData?.json || progressData || null);
        setLastLessonId(resume.lessonId);
      } catch {
        if (active) {
          setError({
            message:
              "Could not load this course. Check your connection and try again.",
            ended: false,
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [courseId, token, invalidateSession]);

  useEffect(() => {
    if (forcedLandscape) {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    } else if (isVideo) {
      ScreenOrientation.unlockAsync();
    } else {
      ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP,
      );
    }
  }, [isVideo, forcedLandscape]);

  useEffect(
    () => () => {
      ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP,
      );
    },
    [],
  );

  const openLesson = useCallback(
    (lesson: CourseLesson) => {
      setForcedLandscape(false);
      setSelectedLesson(lesson);
      setLastLessonId(lesson.id);
      saveLastLesson(courseId, lesson.id);
    },
    [courseId],
  );

  const closeDrawer = useCallback(() => {
    Animated.timing(drawerAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setDrawerOpen(false));
  }, [drawerAnim]);

  const openDrawer = () => {
    setDrawerOpen(true);
    Animated.timing(drawerAnim, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();
  };

  const exitLandscape = useCallback(() => {
    setForcedLandscape(false);
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  }, []);

  const closeLesson = useCallback(() => {
    setSelectedLesson(null);
    setForcedLandscape(false);
    if (drawerOpen) closeDrawer();
  }, [closeDrawer, drawerOpen]);

  useEffect(() => {
    if (!selectedLesson) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (drawerOpen) closeDrawer();
      else if (landscape) exitLandscape();
      else closeLesson();
      return true;
    });
    return () => sub.remove();
  }, [
    selectedLesson,
    drawerOpen,
    landscape,
    closeDrawer,
    exitLandscape,
    closeLesson,
  ]);

  const setLessonDone = useCallback(
    async (lesson: CourseLesson, done: boolean) => {
      if (!token) return false;
      setMarkingComplete(true);
      try {
        const res = await fetch(
          `${BASE_URL}/_api/student/course/${done ? "mark-complete" : "mark-incomplete"}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ json: { lessonId: lesson.id } }),
          },
        );
        const data = await res.json().catch(() => null);
        const payload = data?.json || data;
        if (isAuthError(res.status, payload)) {
          await invalidateSession();
          return false;
        }
        if (!payload?.success) {
          Alert.alert(
            "Could not update the lesson",
            errorText(payload, "Check your connection and try again."),
          );
          return false;
        }
        setProgress((prev) => {
          const ids = new Set(prev?.completedLessonIds ?? []);
          if (done) ids.add(lesson.id);
          else ids.delete(lesson.id);
          return {
            enrollmentId: prev?.enrollmentId ?? 0,
            completedLessonIds: [...ids],
            completionPercentage: Number(
              payload.completionPercentage ?? prev?.completionPercentage ?? 0,
            ),
          };
        });
        return true;
      } catch {
        Alert.alert(
          "Could not update the lesson",
          "Check your connection and try again.",
        );
        return false;
      } finally {
        setMarkingComplete(false);
      }
    },
    [token, invalidateSession],
  );

  const completeAndContinue = async () => {
    if (!selectedLesson) return;
    if (currentDone) {
      setLessonDone(selectedLesson, false);
      return;
    }
    const ok = await setLessonDone(selectedLesson, true);
    if (ok && hasNext) openLesson(allLessons[currentIndex + 1]);
  };

  const onVideoEnded = useCallback(() => {
    if (selectedLesson && !completed.has(selectedLesson.id)) {
      setLessonDone(selectedLesson, true);
    }
  }, [selectedLesson, completed, setLessonDone]);

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </SafeAreaView>
    );
  }

  if (error || !course) {
    return (
      <SafeAreaView
        edges={["top", "left", "right"]}
        className="flex-1 bg-paper dark:bg-night"
      >
        <DetailHeader title="Course" />
        <View className="flex-1 items-center justify-center px-8">
          <View className="w-14 h-14 rounded-2xl items-center justify-center bg-sand dark:bg-night-raised">
            <Feather
              name={error?.ended ? "lock" : "wifi-off"}
              size={24}
              color={c.inkSoft}
            />
          </View>
          <Text className="mt-4 text-lg font-bold text-ink dark:text-white text-center">
            {error?.ended ? "Access ended" : "Course not loaded"}
          </Text>
          <Text className="mt-1 text-sm leading-5 text-ink-soft dark:text-night-soft text-center">
            {error?.message || "Something went wrong. Try again."}
          </Text>
          <TouchableOpacity
            onPress={() => router.back()}
            className="mt-6 px-6 py-3 bg-primary-deep rounded-xl"
          >
            <Text className="text-white font-bold">Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const thumb = [course.thumbnailImageUrl, course.thumbnailUrl].find(
    (u): u is string => !!u && !isVideoFile(u),
  );
  const ctaLabel = finished
    ? "Watch again"
    : doneCount > 0 || lastLessonId != null
      ? "Continue"
      : "Start course";
  const ctaLesson = finished ? allLessons[0] : resumeLesson;
  const ctaIndex = ctaLesson
    ? allLessons.findIndex((l) => l.id === ctaLesson.id)
    : -1;

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <Stack.Screen options={{ gestureEnabled: !selectedLesson }} />
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <DetailHeader title="My course" />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 32,
        }}
      >
        <View className="rounded-3xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4">
          {thumb ? (
            <Image
              source={{ uri: thumb }}
              className="w-full aspect-video rounded-2xl bg-sand dark:bg-night"
              resizeMode="cover"
            />
          ) : null}
          <Text
            className={`${thumb ? "mt-4" : ""} text-xl font-extrabold leading-7 text-ink dark:text-white`}
          >
            {course.title}
          </Text>
          <View className="flex-row flex-wrap gap-2 mt-3">
            {[
              course.level
                ? course.level.charAt(0).toUpperCase() + course.level.slice(1)
                : null,
              `${allLessons.length} lessons`,
              totalMinutes ? formatMinutes(totalMinutes) : null,
              course.language,
            ]
              .filter((v): v is string => !!v)
              .map((chip) => (
                <View
                  key={chip}
                  className="px-2.5 py-1 rounded-lg"
                  style={{ backgroundColor: lavender.bg }}
                >
                  <Text
                    className="text-xs font-bold"
                    style={{ color: lavender.fg }}
                  >
                    {chip}
                  </Text>
                </View>
              ))}
          </View>

          <View className="mt-5">
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-sm font-semibold text-ink-soft dark:text-night-soft">
                {finished
                  ? "Course complete"
                  : `${doneCount} of ${allLessons.length} lessons done`}
              </Text>
              <Text
                className="text-sm font-extrabold"
                style={{ color: finished ? mint.fg : c.accentText }}
              >
                {percent}%
              </Text>
            </View>
            <View className="h-2 rounded-full bg-sand dark:bg-night overflow-hidden">
              <View
                className={`h-full rounded-full ${finished ? "" : "bg-primary-deep dark:bg-primary"}`}
                style={{
                  width: `${percent}%`,
                  backgroundColor: finished ? mint.fg : undefined,
                }}
              />
            </View>
          </View>

          {ctaLesson ? (
            <TouchableOpacity
              onPress={() => openLesson(ctaLesson)}
              activeOpacity={0.85}
              accessibilityRole="button"
              className="mt-5 flex-row items-center rounded-2xl bg-primary-deep px-4 py-3.5"
            >
              <View className="w-10 h-10 rounded-full bg-white items-center justify-center mr-3">
                <Feather
                  name={lessonKind(ctaLesson.contentType).icon}
                  size={18}
                  color="#1F5C63"
                  style={
                    ctaLesson.contentType === "video"
                      ? { marginLeft: 2 }
                      : undefined
                  }
                />
              </View>
              <View className="flex-1">
                <Text className="text-base font-extrabold text-white">
                  {ctaLabel}
                </Text>
                <Text
                  numberOfLines={1}
                  className="mt-0.5 text-xs font-semibold text-primary-tint"
                >
                  Lesson {ctaIndex + 1} · {ctaLesson.title}
                </Text>
              </View>
              <Feather name="arrow-right" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
        </View>

        <View className="flex-row items-baseline justify-between mt-7 mb-3">
          <Text className="text-lg font-extrabold text-ink dark:text-white">
            Course content
          </Text>
          <Text className="text-xs font-semibold text-ink-soft dark:text-night-soft">
            {sections.length} {sections.length === 1 ? "unit" : "units"}
          </Text>
        </View>

        {sections.length > 0 ? (
          <CourseOutline
            key={finished ? "done" : resumeLesson?.id}
            sections={sections}
            completed={completed}
            nextLessonId={finished ? null : resumeLesson?.id}
            onLessonPress={openLesson}
          />
        ) : (
          <View className="items-center rounded-2xl bg-sand dark:bg-night-raised px-6 py-10">
            <Feather name="inbox" size={24} color={c.inkSoft} />
            <Text className="mt-3 text-sm font-semibold text-ink-soft dark:text-night-soft text-center">
              Lessons for this course have not been added yet.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Rendered in the main window (not a Modal) so FLAG_SECURE covers it */}
      {/* The video keeps one place in this tree in both orientations, so rotating never reloads it */}
      {selectedLesson ? (
        <InsetSafeAreaView
          edges={landscape ? [] : ["top", "left", "right", "bottom"]}
          className={`absolute inset-0 ${landscape ? "bg-black" : "bg-paper dark:bg-night"}`}
        >
          <StatusBar
            hidden={landscape}
            barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
          />
          {landscape ? null : (
            <View className="flex-row items-center px-3 py-2 border-b border-line dark:border-night-line">
              <TouchableOpacity
                onPress={closeLesson}
                accessibilityRole="button"
                accessibilityLabel="Back to course"
                className="w-10 h-10 rounded-full items-center justify-center bg-sand dark:bg-night-raised"
              >
                <Feather name="chevron-left" size={22} color={c.ink} />
              </TouchableOpacity>
              <View className="flex-1 mx-3">
                <Text
                  numberOfLines={1}
                  className="text-sm font-bold text-ink dark:text-white"
                >
                  Lesson {currentIndex + 1} of {allLessons.length}
                </Text>
                {currentSection ? (
                  <Text
                    numberOfLines={1}
                    className="text-xs text-ink-soft dark:text-night-soft"
                  >
                    {currentSection.title}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity
                onPress={openDrawer}
                accessibilityRole="button"
                accessibilityLabel="All lessons"
                className="h-10 px-3 rounded-full flex-row items-center bg-sand dark:bg-night-raised"
              >
                <Feather name="list" size={16} color={c.ink} />
                <Text className="ml-1.5 text-xs font-bold text-ink dark:text-white">
                  Lessons
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {isVideo ? (
            <LessonVideo
              key={selectedLesson.id}
              courseId={courseId}
              lesson={selectedLesson}
              token={token || ""}
              fill={landscape}
              onEnded={onVideoEnded}
            />
          ) : null}

          {Platform.OS === "ios" && landscape && forcedLandscape ? (
            <TouchableOpacity
              onPress={exitLandscape}
              accessibilityRole="button"
              accessibilityLabel="Exit full screen"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="absolute top-3 w-10 h-10 rounded-full items-center justify-center bg-ink"
              style={{ left: Math.max(insets.left, 12), zIndex: 60 }}
            >
              <Feather name="minimize" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}

          {landscape ? null : selectedLesson.contentType === "pdf" ? (
            <>
              <LessonTitle
                lesson={selectedLesson}
                done={currentDone}
                compact
                action={
                  selectedLesson.allowDownload === true ? (
                    <LessonPdfDownload
                      key={selectedLesson.id}
                      courseId={courseId}
                      lessonId={selectedLesson.id}
                      title={selectedLesson.title}
                    />
                  ) : undefined
                }
              />
              {selectedLesson.contentUrl ? (
                <DocumentViewer
                  key={selectedLesson.contentUrl}
                  source={{ kind: "pdfUrl", url: selectedLesson.contentUrl }}
                />
              ) : (
                <LessonPdfPages
                  key={selectedLesson.id}
                  courseId={courseId}
                  lessonId={selectedLesson.id}
                  token={token}
                  onSignedOut={invalidateSession}
                />
              )}
            </>
          ) : (
            <ScrollView
              className="flex-1"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
            >
              <LessonTitle
                lesson={selectedLesson}
                done={currentDone}
                onFullScreen={
                  isVideo ? () => setForcedLandscape(true) : undefined
                }
              />
              <View className="px-4">
                {selectedLesson.contentType === "text" ? (
                  selectedLesson.textContent ? (
                    <RichText content={selectedLesson.textContent} />
                  ) : (
                    <EmptyLesson
                      icon="file-text"
                      text="This lesson has no text yet."
                    />
                  )
                ) : selectedLesson.contentType === "quiz" ? (
                  <LessonQuiz
                    key={selectedLesson.id}
                    questions={parseQuizQuestions(selectedLesson.textContent)}
                    onSubmitted={() => {
                      if (!currentDone) setLessonDone(selectedLesson, true);
                    }}
                  />
                ) : selectedLesson.description ? (
                  <RichText content={selectedLesson.description} />
                ) : null}
              </View>

              {isVideo ? (
                <View
                  className={`px-4 ${selectedLesson.description ? "mt-6" : "mt-1"}`}
                >
                  <Text className="mb-3 text-base font-extrabold text-ink dark:text-white">
                    Course content
                  </Text>
                  <CourseOutline
                    key={selectedLesson.id}
                    sections={sections}
                    completed={completed}
                    currentLessonId={selectedLesson.id}
                    onLessonPress={openLesson}
                  />
                </View>
              ) : null}
            </ScrollView>
          )}

          {landscape ? null : (
            <View className="flex-row items-center gap-2 px-3 py-2.5 border-t border-line dark:border-night-line bg-paper dark:bg-night">
              <TouchableOpacity
                onPress={() =>
                  hasPrev && openLesson(allLessons[currentIndex - 1])
                }
                disabled={!hasPrev}
                accessibilityRole="button"
                accessibilityLabel="Previous lesson"
                className="w-12 h-12 rounded-xl items-center justify-center border border-line dark:border-night-line"
              >
                <Feather
                  name="chevron-left"
                  size={22}
                  color={hasPrev ? c.ink : c.line}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={completeAndContinue}
                disabled={markingComplete}
                activeOpacity={0.85}
                accessibilityRole="button"
                className={`flex-1 h-12 rounded-xl flex-row items-center justify-center ${currentDone ? "" : "bg-primary-deep"}`}
                style={currentDone ? { backgroundColor: mint.bg } : undefined}
              >
                {markingComplete ? (
                  <ActivityIndicator
                    size="small"
                    color={currentDone ? mint.fg : "#FFFFFF"}
                  />
                ) : (
                  <>
                    <Feather
                      name={currentDone ? "check-circle" : "check"}
                      size={18}
                      color={currentDone ? mint.fg : "#FFFFFF"}
                    />
                    <Text
                      className={`ml-2 text-[15px] font-bold ${currentDone ? "" : "text-white"}`}
                      style={currentDone ? { color: mint.fg } : undefined}
                    >
                      {currentDone
                        ? "Completed"
                        : hasNext
                          ? "Complete and next"
                          : "Mark complete"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  hasNext && openLesson(allLessons[currentIndex + 1])
                }
                disabled={!hasNext}
                accessibilityRole="button"
                accessibilityLabel="Next lesson"
                className="w-12 h-12 rounded-xl items-center justify-center border border-line dark:border-night-line"
              >
                <Feather
                  name="chevron-right"
                  size={22}
                  color={hasNext ? c.ink : c.line}
                />
              </TouchableOpacity>
            </View>
          )}

          {drawerOpen && !landscape ? (
            <View className="absolute inset-0" style={{ zIndex: 50 }}>
              <Animated.View
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: "rgba(0,0,0,0.5)",
                  opacity: drawerAnim,
                }}
              >
                <TouchableOpacity
                  className="flex-1"
                  activeOpacity={1}
                  onPress={closeDrawer}
                />
              </Animated.View>
              <Animated.View
                className="bg-paper dark:bg-night"
                style={{
                  position: "absolute",
                  top: 0,
                  right: 0,
                  bottom: 0,
                  width: drawerWidth,
                  paddingTop: insets.top,
                  paddingBottom: insets.bottom,
                  transform: [
                    {
                      translateX: drawerAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [drawerWidth, 0],
                      }),
                    },
                  ],
                  elevation: 20,
                }}
              >
                <View className="flex-row items-center px-4 py-3 border-b border-line dark:border-night-line">
                  <View className="flex-1 mr-3">
                    <Text
                      numberOfLines={1}
                      className="text-base font-extrabold text-ink dark:text-white"
                    >
                      {course.title}
                    </Text>
                    <Text className="mt-0.5 text-xs font-semibold text-ink-soft dark:text-night-soft">
                      {doneCount} of {allLessons.length} done · {percent}%
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={closeDrawer}
                    accessibilityLabel="Close lessons"
                    className="w-9 h-9 rounded-full items-center justify-center bg-sand dark:bg-night-raised"
                  >
                    <Feather name="x" size={18} color={c.ink} />
                  </TouchableOpacity>
                </View>
                <ScrollView
                  className="flex-1"
                  showsVerticalScrollIndicator={false}
                >
                  <CourseOutline
                    key={selectedLesson.id}
                    sections={sections}
                    completed={completed}
                    currentLessonId={selectedLesson.id}
                    onLessonPress={(lesson) => {
                      closeDrawer();
                      openLesson(lesson);
                    }}
                    variant="flat"
                  />
                  <View className="h-8" />
                </ScrollView>
              </Animated.View>
            </View>
          ) : null}
        </InsetSafeAreaView>
      ) : null}
    </SafeAreaView>
  );
};

const LessonTitle = ({
  lesson,
  done,
  compact = false,
  action,
  onFullScreen,
}: {
  lesson: CourseLesson;
  done: boolean;
  compact?: boolean;
  /** Sits beside the compact title. */
  action?: ReactNode;
  onFullScreen?: () => void;
}) => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const mint = tintColors("mint", colorScheme);
  const kind = lessonKind(lesson.contentType);
  return (
    <View
      className={
        compact
          ? "flex-row items-center px-4 py-2.5 border-b border-line dark:border-night-line"
          : "px-4 pt-4 pb-4"
      }
    >
      <Text
        numberOfLines={compact ? 1 : undefined}
        className={`${compact ? "flex-1 text-base" : "text-xl leading-7"} font-extrabold text-ink dark:text-white`}
      >
        {lesson.title}
      </Text>
      {action}
      {!compact ? (
        <View className="flex-row items-center flex-wrap gap-2 mt-2">
          <View className="flex-row items-center px-2.5 py-1 rounded-lg bg-sand dark:bg-night-raised">
            <Feather name={kind.icon} size={12} color={c.inkSoft} />
            <Text className="ml-1.5 text-xs font-bold text-ink-soft dark:text-night-soft">
              {kind.label}
              {lesson.durationMinutes
                ? ` · ${formatMinutes(lesson.durationMinutes)}`
                : ""}
            </Text>
          </View>
          {done ? (
            <View
              className="flex-row items-center px-2.5 py-1 rounded-lg"
              style={{ backgroundColor: mint.bg }}
            >
              <Feather name="check" size={12} color={mint.fg} />
              <Text
                className="ml-1 text-xs font-bold"
                style={{ color: mint.fg }}
              >
                Completed
              </Text>
            </View>
          ) : null}
          {onFullScreen ? (
            <TouchableOpacity
              onPress={onFullScreen}
              accessibilityRole="button"
              className="flex-row items-center px-2.5 py-1 rounded-lg border border-line dark:border-night-line ml-auto"
            >
              <Feather name="maximize" size={12} color={c.ink} />
              <Text className="ml-1.5 text-xs font-bold text-ink dark:text-white">
                Full screen
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const EmptyLesson = ({
  icon,
  text,
}: {
  icon: "file-text";
  text: string;
}) => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  return (
    <View className="flex-1 items-center justify-center py-16">
      <Feather name={icon} size={28} color={c.inkSoft} />
      <Text className="mt-3 text-sm font-semibold text-ink-soft dark:text-night-soft">
        {text}
      </Text>
    </View>
  );
};

export default CoursePlayerScreen;
