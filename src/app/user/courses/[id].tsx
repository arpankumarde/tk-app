import Feather, {
  type FeatherIconName,
} from "@react-native-vector-icons/feather";
import Ionicons from "@react-native-vector-icons/ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Dimensions,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import DocumentViewer from "@/components/DocumentViewer";
import { useAuth } from "@/context/AuthContext";
import { usePreventScreenCapture } from "@/hooks/usePreventScreenCapture";
import * as ScreenOrientation from "expo-screen-orientation";
import { useVideoPlayer, VideoView } from "expo-video";
import {
  getGumletPlayerHTML,
  getYouTubeEmbedUrl,
  getYouTubePlayerHTML,
  isGumletPlayerPageAllowed,
  isYouTubeUrl,
} from "@/utils/video";
import { useColorScheme } from "nativewind";
import { WebView } from "react-native-webview";

interface CourseLesson {
  id: number;
  sectionId: number;
  title: string;
  description: string | null;
  contentType: "video" | "text" | "quiz" | "pdf";
  contentUrl: string | null;
  textContent: string | null;
  durationMinutes: number | null;
  orderIndex: number;
  isPreview: boolean;
  createdAt: string;
  updatedAt: string;
  contentFileId: string | null;
}

interface CourseSection {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  orderIndex: number;
  lessons: CourseLesson[];
}

interface CourseDetail {
  id: number;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  thumbnailImageUrl: string | null;
  price: number;
  level: string;
  slug: string;
  language: string;
}

interface CourseProgress {
  enrollmentId: number;
  completionPercentage: number;
  completedLessonIds: number[];
}

type VideoPlayerKind = "r2" | "youtube" | "gumlet";

interface SignedVideo {
  url: string;
  player: VideoPlayerKind;
  gumletProcessing: boolean;
}

interface QuizQuestion {
  id: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  optionE?: string;
  correctAnswer: string;
  explanation: string;
}

const CourseLessons = () => {
  usePreventScreenCapture("course-player");
  const { id } = useLocalSearchParams();
  const courseId = useMemo(
    () => (Array.isArray(id) ? Number(id[0]) : Number(id)),
    [id],
  );
  const { colorScheme } = useColorScheme();
  const { token } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [sections, setSections] = useState<CourseSection[]>([]);
  const [progress, setProgress] = useState<CourseProgress | null>(null);
  const [expandedSections, setExpandedSections] = useState<number[]>([0]);
  const [selectedLesson, setSelectedLesson] = useState<CourseLesson | null>(
    null,
  );
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoPlayerKind, setVideoPlayerKind] =
    useState<VideoPlayerKind | null>(null);
  const [gumletProcessing, setGumletProcessing] = useState(false);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [showQuizResults, setShowQuizResults] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerAnim = useRef(new Animated.Value(0)).current;
  const screenWidth = Dimensions.get("window").width;
  const drawerWidth = screenWidth * 0.82;

  // Gumlet (DRM) lessons play only in Gumlet's embed, never in expo-video
  const videoPlayer = useVideoPlayer(
    videoUrl && !isYouTubeUrl(videoUrl) && videoPlayerKind !== "gumlet"
      ? videoUrl
      : null,
    (player) => {
      player.loop = false;
    },
  );

  const totalLessons = useMemo(
    () => sections.reduce((sum, s) => sum + s.lessons.length, 0),
    [sections],
  );

  const allLessons = useMemo(
    () => sections.flatMap((s) => s.lessons),
    [sections],
  );

  const currentLessonIndex = useMemo(() => {
    if (!selectedLesson) return -1;
    return allLessons.findIndex((l) => l.id === selectedLesson.id);
  }, [allLessons, selectedLesson]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        };

        const [lessonsRes, progressRes] = await Promise.all([
          fetch(
            `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/course/lessons?courseId=${courseId}`,
            { headers },
          ),
          fetch(
            `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/course/progress?courseId=${courseId}`,
            { headers },
          ),
        ]);

        const lessonsData = await lessonsRes.json();
        const progressData = await progressRes.json();

        const lessonsPayload = lessonsData.json || lessonsData;
        const progressPayload = progressData.json || progressData;

        if (lessonsPayload.course) setCourse(lessonsPayload.course);
        if (lessonsPayload.sections) setSections(lessonsPayload.sections);
        if (progressPayload) setProgress(progressPayload);

        // DEBUG: log every lesson's content URL returned by the lessons API
        // console.log(
        //   "[CourseContent] lessons loaded:",
        //   JSON.stringify(
        //     (lessonsPayload.sections || []).flatMap((s: CourseSection) =>
        //       s.lessons.map((l) => ({
        //         id: l.id,
        //         title: l.title,
        //         contentType: l.contentType,
        //         contentUrl: l.contentUrl,
        //       })),
        //     ),
        //     null,
        //     2,
        //   ),
        // );
      } catch (err: any) {
        setError(err.message || "Failed to load course");
      } finally {
        setLoading(false);
      }
    };

    if (courseId && token) fetchData();
  }, [courseId, token]);

  useEffect(() => {
    if (selectedLesson?.contentType === "video") {
      ScreenOrientation.unlockAsync();
    } else {
      ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP,
      );
    }
    return () => {
      ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP,
      );
    };
  }, [selectedLesson]);

  const fetchSignedVideoUrl = async (
    lessonId: number,
    videoUrl: string,
  ): Promise<SignedVideo | null> => {
    try {
      setLoadingVideo(true);
      const res = await fetch(
        `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/course/signed-video-url`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ json: { lessonId, courseId, videoUrl } }),
        },
      );
      const data = await res.json();
      const payload = data.json || data;
      // DEBUG: log the input video URL and the signed URL returned by the API
      // console.log("[CourseContent] signed-video-url request:", {
      //   lessonId,
      //   courseId,
      //   inputVideoUrl: videoUrl,
      // });
      // console.log(
      //   "[CourseContent] signed-video-url returned:",
      //   payload.signedUrl || null,
      // );
      const player: VideoPlayerKind =
        payload.player === "gumlet" || payload.player === "youtube"
          ? payload.player
          : "r2";
      const gumletProcessing =
        player === "gumlet" && payload.gumletState === "processing";
      if (!payload.signedUrl && !gumletProcessing) return null;
      return { url: payload.signedUrl || "", player, gumletProcessing };
    } catch (err) {
      console.error("Failed to fetch signed video URL:", err);
      return null;
    } finally {
      setLoadingVideo(false);
    }
  };

  const handleLessonPress = async (lesson: CourseLesson) => {
    // Clear previous lesson state
    setVideoUrl(null);
    setVideoPlayerKind(null);
    setGumletProcessing(false);
    setQuizAnswers({});
    setShowQuizResults(false);
    setSelectedLesson(lesson);

    // DEBUG: log the lesson that was clicked and its raw content URL
    // console.log("[CourseContent] lesson clicked:", {
    //   id: lesson.id,
    //   title: lesson.title,
    //   contentType: lesson.contentType,
    //   contentUrl: lesson.contentUrl,
    // });

    if (lesson.contentType === "video") {
      if (lesson.contentUrl && isYouTubeUrl(lesson.contentUrl)) {
        // console.log(
        //   "[CourseContent] YouTube video URL (used directly):",
        //   lesson.contentUrl,
        // );
        // console.log(
        //   "[CourseContent] YouTube iframe embed URL:",
        //   getYouTubeEmbedUrl(lesson.contentUrl),
        // );
        setVideoPlayerKind("youtube");
        setVideoUrl(lesson.contentUrl);
        return;
      }
      const signed = await fetchSignedVideoUrl(
        lesson.id,
        lesson.contentUrl || "",
      );
      if (signed) {
        setVideoPlayerKind(signed.player);
        setGumletProcessing(signed.gumletProcessing);
        setVideoUrl(signed.url || null);
      }
    }
  };

  const toggleSection = (index: number) => {
    setExpandedSections((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    );
  };

  const closeDrawer = useCallback(() => {
    Animated.timing(drawerAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setDrawerOpen(false));
  }, [drawerAnim]);

  const closeLesson = useCallback(() => {
    setSelectedLesson(null);
    setVideoUrl(null);
    setVideoPlayerKind(null);
    setGumletProcessing(false);
    setQuizAnswers({});
    setShowQuizResults(false);
    closeDrawer();
  }, [closeDrawer]);

  useEffect(() => {
    if (!selectedLesson) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeLesson();
      return true;
    });
    return () => sub.remove();
  }, [selectedLesson, closeLesson]);

  const openDrawer = () => {
    setDrawerOpen(true);
    Animated.timing(drawerAnim, {
      toValue: 1,
      duration: 260,
      useNativeDriver: true,
    }).start();
  };

  const handleDrawerLessonPress = (lesson: CourseLesson) => {
    closeDrawer();
    handleLessonPress(lesson);
  };

  const isLessonCompleted = (lessonId: number) =>
    progress?.completedLessonIds.includes(lessonId) ?? false;

  const isCurrentLessonCompleted = selectedLesson
    ? isLessonCompleted(selectedLesson.id)
    : false;

  const goToPreviousLesson = () => {
    if (currentLessonIndex > 0) {
      handleLessonPress(allLessons[currentLessonIndex - 1]);
    }
  };

  const goToNextLesson = () => {
    if (currentLessonIndex < allLessons.length - 1) {
      handleLessonPress(allLessons[currentLessonIndex + 1]);
    }
  };

  const handleMarkComplete = async (autoNavigate = true) => {
    if (!selectedLesson || !token) return;
    try {
      setMarkingComplete(true);
      const res = await fetch(
        `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/course/mark-complete`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ json: { lessonId: selectedLesson.id } }),
        },
      );
      const data = await res.json();
      const payload = data.json || data;

      if (payload.success) {
        setProgress((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            completedLessonIds: [...prev.completedLessonIds, selectedLesson.id],
            completionPercentage: payload.completionPercentage,
          };
        });
        // Auto-navigate to next lesson
        if (autoNavigate && currentLessonIndex < allLessons.length - 1) {
          setTimeout(() => {
            handleLessonPress(allLessons[currentLessonIndex + 1]);
          }, 400);
        }
      } else if (payload.error) {
        const msg =
          typeof payload.error === "string"
            ? payload.error
            : Array.isArray(payload.error)
              ? payload.error[0]?.message
              : "Failed to mark complete";
        Alert.alert("Error", msg || "Failed to mark complete");
      }
    } catch {
      Alert.alert("Error", "Failed to mark lesson as complete");
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleMarkIncomplete = async () => {
    if (!selectedLesson || !token) return;
    try {
      setMarkingComplete(true);
      const res = await fetch(
        `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/course/mark-incomplete`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ json: { lessonId: selectedLesson.id } }),
        },
      );
      const data = await res.json();
      const payload = data.json || data;

      if (payload.success) {
        setProgress((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            completedLessonIds: prev.completedLessonIds.filter(
              (id) => id !== selectedLesson!.id,
            ),
            completionPercentage: payload.completionPercentage,
          };
        });
      } else if (payload.error) {
        const msg =
          typeof payload.error === "string"
            ? payload.error
            : Array.isArray(payload.error)
              ? payload.error[0]?.message
              : "Failed to update";
        Alert.alert("Error", msg || "Failed to mark incomplete");
      }
    } catch {
      Alert.alert("Error", "Failed to mark lesson as incomplete");
    } finally {
      setMarkingComplete(false);
    }
  };

  const parseQuizQuestions = (textContent: string | null): QuizQuestion[] => {
    if (!textContent) return [];
    try {
      const parsed = JSON.parse(textContent);
      return parsed.questions || [];
    } catch {
      return [];
    }
  };

  const getLessonIcon = (
    contentType: string,
    completed: boolean,
  ): { name: FeatherIconName; color: string } => {
    if (completed) return { name: "check-circle", color: "#10b981" };
    switch (contentType) {
      case "video":
        return { name: "play-circle", color: "#3A9590" };
      case "quiz":
        return { name: "help-circle", color: "#3A9590" };
      case "pdf":
        return { name: "file", color: "#3A9590" };
      default:
        return { name: "file-text", color: "#3A9590" };
    }
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </SafeAreaView>
    );
  }

  if (error || !course) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night items-center justify-center p-6">
        <Text className="w-full text-xl font-bold text-ink dark:text-white mb-4 text-center">
          {error || "Something went wrong"}
        </Text>
        <TouchableOpacity
          onPress={() => router.back()}
          className="px-6 py-3 bg-primary-deep rounded-full"
        >
          <Text className="text-white font-bold">Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      className="flex-1 bg-paper dark:bg-night"
      edges={["top", "left", "right"]}
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />

      {/* Header */}
      <View className="px-6 pt-6 pb-6 flex-row items-center bg-white dark:bg-night border-b border-line dark:border-night-line">
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-11 h-11 bg-sand dark:bg-night-raised rounded-xl items-center justify-center mr-4 border border-line dark:border-night-line"
        >
          <Feather name="chevron-left" size={26} color="#3A9590" />
        </TouchableOpacity>
        <View className="flex-1">
          <Text
            className="text-ink dark:text-white font-extrabold text-xl tracking-tight"
            numberOfLines={1}
          >
            {course.title}
          </Text>
          <View className="flex-row items-center mt-1 gap-1.5">
            <View className="bg-sky-tint dark:bg-night-raised px-2 py-0.5 rounded-md">
              <Text className="text-sky dark:text-sky-light text-[9px] font-extrabold uppercase">
                {course.level}
              </Text>
            </View>
            <View className="bg-sand dark:bg-night-raised px-2 py-0.5 rounded-md">
              <Text className="text-ink-soft dark:text-night-soft text-[9px] font-extrabold uppercase">
                {totalLessons} Lessons
              </Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        {/* Progress Card */}
        <View className="mx-6 mt-6 mb-8 p-6 bg-sand dark:bg-night-raised rounded-2xl border border-line dark:border-night-line">
          <View className="flex-row items-center justify-between mb-5">
            <View>
              <Text className="text-ink dark:text-white font-extrabold text-xl">
                Course Progress
              </Text>
              <Text className="text-ink-soft dark:text-night-soft text-xs font-bold mt-1">
                {(progress?.completionPercentage ?? 0) >= 100
                  ? "You've completed this course!"
                  : "Keep it up! Almost there."}
              </Text>
            </View>
            <View className="items-end">
              <Text
                className={`font-extrabold text-2xl ${(progress?.completionPercentage ?? 0) >= 100 ? "text-emerald-700 dark:text-emerald-400" : "text-primary-deep dark:text-primary-light"}`}
              >
                {Math.round(progress?.completionPercentage ?? 0)}%
              </Text>
            </View>
          </View>

          <View className="h-3 bg-line dark:bg-night-line rounded-full overflow-hidden mb-6">
            <View
              className={`h-full rounded-full ${(progress?.completionPercentage ?? 0) >= 100 ? "bg-emerald-500" : "bg-primary-deep"}`}
              style={{
                width: `${Math.min(progress?.completionPercentage ?? 0, 100)}%`,
              }}
            />
          </View>

          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center bg-white dark:bg-night-raised px-4 py-2.5 rounded-2xl border border-line dark:border-night-line flex-1 mr-3">
              <Feather name="book-open" size={16} color="#3A9590" />
              <View className="ml-3">
                <Text className="text-ink-soft dark:text-night-soft text-[10px] font-bold uppercase">
                  Completed
                </Text>
                <Text className="text-ink dark:text-night-soft text-xs font-extrabold">
                  {progress?.completedLessonIds.length ?? 0} / {totalLessons}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center bg-white dark:bg-night-raised px-4 py-2.5 rounded-2xl border border-line dark:border-night-line flex-1">
              <Feather name="clock" size={16} color="#3A9590" />
              <View className="ml-3">
                <Text className="text-ink-soft dark:text-night-soft text-[10px] font-bold uppercase">
                  Sections
                </Text>
                <Text className="text-ink dark:text-night-soft text-xs font-extrabold">
                  {sections.length} Ready
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Sections & Lessons */}
        <View className="px-6 mb-10">
          <View className="flex-row items-baseline justify-between mb-6">
            <Text className="text-3xl font-extrabold text-ink dark:text-white tracking-tight">
              Course Content
            </Text>
            <Text className="text-ink-soft dark:text-night-soft text-xs font-bold">
              {sections.length} Sections
            </Text>
          </View>

          {sections.map((section, sectionIdx) => {
            const isExpanded = expandedSections.includes(sectionIdx);
            const completedCount = section.lessons.filter((l) =>
              isLessonCompleted(l.id),
            ).length;
            const isFullyCompleted =
              completedCount === section.lessons.length &&
              section.lessons.length > 0;

            return (
              <View
                key={section.id}
                className={`mb-4 bg-sand dark:bg-night-raised border border-line dark:border-night-line rounded-2xl overflow-hidden ${isExpanded ? "border-primary-line bg-white dark:bg-night-raised" : ""}`}
              >
                <TouchableOpacity
                  onPress={() => toggleSection(sectionIdx)}
                  activeOpacity={0.7}
                  className="px-5 py-4 flex-row items-center justify-between"
                >
                  <View className="flex-1 mr-4">
                    <View className="flex-row items-center mb-1">
                      {isFullyCompleted && (
                        <View className="bg-emerald-500 rounded-full w-4 h-4 items-center justify-center mr-2">
                          <Feather name="check" size={10} color="white" />
                        </View>
                      )}
                      <Text
                        className={`text-ink dark:text-white font-extrabold text-lg ${isFullyCompleted ? "text-ink-soft dark:text-night-soft" : ""}`}
                      >
                        {section.title}
                      </Text>
                    </View>
                    <View className="flex-row items-center">
                      <Text className="text-ink-soft dark:text-night-soft text-[10px] font-bold uppercase tracking-wider">
                        {section.lessons.length} Lessons • {completedCount}{" "}
                        Completed
                      </Text>
                    </View>
                  </View>
                  <View
                    className={`w-10 h-10 rounded-xl items-center justify-center ${isExpanded ? "bg-primary-deep" : "bg-white dark:bg-night-raised border border-line dark:border-night-line"}`}
                  >
                    <Feather
                      name={isExpanded ? "chevron-up" : "chevron-down"}
                      size={20}
                      color={isExpanded ? "white" : "#3A9590"}
                    />
                  </View>
                </TouchableOpacity>

                {expandedSections.includes(sectionIdx) && (
                  <View className="px-5 pb-5 pt-2">
                    {section.lessons.map((lesson, lessonIdx) => {
                      const completed = isLessonCompleted(lesson.id);
                      const icon = getLessonIcon(lesson.contentType, completed);

                      return (
                        <TouchableOpacity
                          key={lesson.id}
                          onPress={() => handleLessonPress(lesson)}
                          disabled={loadingVideo}
                          activeOpacity={0.6}
                          className={`flex-row items-center py-4 ${lessonIdx !== section.lessons.length - 1 ? "border-b border-line dark:border-night-line" : ""}`}
                        >
                          <View
                            className={`w-11 h-11 rounded-2xl items-center justify-center mr-4 ${completed ? "bg-emerald-50 dark:bg-emerald-900/20" : "bg-primary-tint dark:bg-night-raised"}`}
                          >
                            <Feather
                              name={icon.name}
                              size={20}
                              color={icon.color}
                            />
                          </View>
                          <View className="flex-1">
                            <Text
                              className={`text-[15px] font-bold leading-tight ${completed ? "text-ink-soft dark:text-night-soft line-through decoration-line dark:decoration-night-line" : "text-ink dark:text-night-soft"}`}
                            >
                              {lesson.title}
                            </Text>
                            <View className="flex-row items-center mt-1.5">
                              <View className="bg-sand dark:bg-night-line px-2 py-0.5 rounded-md mr-2">
                                <Text className="text-ink-soft dark:text-night-soft text-[10px] font-extrabold uppercase">
                                  {lesson.contentType}
                                </Text>
                              </View>
                              {lesson.durationMinutes ? (
                                <View className="flex-row items-center">
                                  <Feather
                                    name="clock"
                                    size={10}
                                    color="#7C8396"
                                  />
                                  <Text className="text-ink-soft dark:text-night-soft text-[10px] font-bold ml-1">
                                    {lesson.durationMinutes} min
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </View>
                          <View
                            className={`w-8 h-8 rounded-full items-center justify-center ${completed ? "bg-emerald-50 dark:bg-emerald-900/20" : "bg-sand dark:bg-night-raised"}`}
                          >
                            {completed ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={20}
                                color="#10b981"
                              />
                            ) : lesson.contentType === "video" ? (
                              <Feather
                                name="play"
                                size={14}
                                color="#3A9590"
                                style={{ marginLeft: 2 }}
                              />
                            ) : (
                              <Feather
                                name="chevron-right"
                                size={20}
                                color="#A9B0C2"
                              />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}
        </View>

        <View className="h-6" />
      </ScrollView>

      {/* Lesson content overlay: rendered in the main window (not a Modal) so FLAG_SECURE covers it */}
      {selectedLesson ? (
        <SafeAreaView className="absolute top-0 bottom-0 left-0 right-0 bg-white dark:bg-night">
          {/* ── Navbar ── */}
          <View className="flex-row items-center px-4 py-3 bg-white dark:bg-night border-b border-line dark:border-night-line">
            <TouchableOpacity
              onPress={closeLesson}
              className="w-10 h-10 rounded-xl items-center justify-center mr-3 bg-sand dark:bg-night-raised border border-line dark:border-night-line"
            >
              <Feather name="chevron-left" size={20} color="#3A9590" />
            </TouchableOpacity>
            <View className="flex-1 mr-3">
              <Text
                className="text-ink dark:text-white font-extrabold text-base"
                numberOfLines={1}
              >
                {selectedLesson?.title}
              </Text>
              <Text className="text-ink-soft dark:text-night-soft text-[11px] font-bold mt-0.5">
                Lesson {currentLessonIndex + 1} of {allLessons.length}
              </Text>
            </View>
            {isCurrentLessonCompleted && (
              <View className="flex-row items-center bg-emerald-50 dark:bg-emerald-900/20 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 mr-2">
                <Feather name="check-circle" size={14} color="#10b981" />
                <Text className="text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold ml-1 uppercase">
                  Done
                </Text>
              </View>
            )}
            <TouchableOpacity
              onPress={openDrawer}
              className="w-10 h-10 rounded-xl items-center justify-center bg-sand dark:bg-night-raised border border-line dark:border-night-line"
            >
              <Feather name="menu" size={20} color="#3A9590" />
            </TouchableOpacity>
          </View>

          {/* ── Content Area ── */}
          {/* Video */}
          {selectedLesson?.contentType === "video" ? (
            loadingVideo && !videoUrl ? (
              <View className="flex-1 items-center justify-center bg-black">
                <ActivityIndicator size="large" color="#3A9590" />
                <Text className="text-ink-soft font-bold text-sm mt-4">
                  Loading video...
                </Text>
              </View>
            ) : gumletProcessing ? (
              <View className="flex-1 items-center justify-center bg-black px-8">
                <Feather name="shield" size={32} color="#3A9590" />
                <Text className="text-line font-bold text-sm mt-4 text-center">
                  This video is being prepared for secure playback.
                </Text>
                <Text className="text-ink-soft text-xs mt-2 text-center">
                  Please check again in a few minutes.
                </Text>
                <TouchableOpacity
                  onPress={() =>
                    selectedLesson && handleLessonPress(selectedLesson)
                  }
                  className="mt-5 px-5 py-2.5 rounded-xl bg-primary-deep"
                >
                  <Text className="text-ink font-bold text-sm">
                    Check again
                  </Text>
                </TouchableOpacity>
              </View>
            ) : videoUrl ? (
              videoPlayerKind === "gumlet" ? (
                <WebView
                  source={{
                    html: getGumletPlayerHTML(videoUrl),
                    baseUrl: "https://testkart.in",
                  }}
                  style={{ flex: 1, backgroundColor: "#000" }}
                  javaScriptEnabled
                  domStorageEnabled
                  allowsProtectedMedia
                  allowsFullscreenVideo
                  allowsInlineMediaPlayback
                  mediaPlaybackRequiresUserAction={false}
                  originWhitelist={["*"]}
                  onShouldStartLoadWithRequest={(request) =>
                    !request.isTopFrame ||
                    isGumletPlayerPageAllowed(request.url)
                  }
                />
              ) : isYouTubeUrl(videoUrl) ? (
                <WebView
                  source={{
                    html: getYouTubePlayerHTML(getYouTubeEmbedUrl(videoUrl)),
                    baseUrl: "https://testkart.in",
                  }}
                  style={{ flex: 1, backgroundColor: "#000" }}
                  javaScriptEnabled
                  domStorageEnabled
                  allowsFullscreenVideo
                  allowsInlineMediaPlayback
                  mediaPlaybackRequiresUserAction={false}
                  originWhitelist={["*"]}
                />
              ) : (
                <VideoView
                  player={videoPlayer}
                  style={{ flex: 1, backgroundColor: "#000" }}
                  nativeControls
                  fullscreenOptions={{ enable: false }}
                  contentFit="contain"
                />
              )
            ) : (
              <View className="flex-1 items-center justify-center bg-black">
                <Feather name="video-off" size={32} color="#4A5063" />
                <Text className="text-ink-soft mt-3 text-sm font-medium">
                  Video not available
                </Text>
              </View>
            )
          ) : null}

          {/* Text Content */}
          {selectedLesson?.contentType === "text" ? (
            selectedLesson.textContent ? (
              <ScrollView
                className="flex-1 bg-paper dark:bg-night"
                contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
                showsVerticalScrollIndicator={false}
              >
                <Text className="text-ink dark:text-night-soft text-base leading-7">
                  {selectedLesson.textContent}
                </Text>
              </ScrollView>
            ) : (
              <View className="flex-1 items-center justify-center bg-white dark:bg-night">
                <Feather name="file-text" size={32} color="#4A5063" />
                <Text className="text-ink-soft mt-3 text-sm font-medium">
                  No content available
                </Text>
              </View>
            )
          ) : null}

          {/* PDF Content */}
          {selectedLesson?.contentType === "pdf" ? (
            selectedLesson.contentUrl ? (
              <DocumentViewer
                key={selectedLesson.contentUrl}
                source={{ kind: "pdfUrl", url: selectedLesson.contentUrl }}
              />
            ) : (
              <View className="flex-1 items-center justify-center bg-white dark:bg-night">
                <Feather name="file" size={32} color="#4A5063" />
                <Text className="text-ink-soft mt-3 text-sm font-medium">
                  PDF not available
                </Text>
              </View>
            )
          ) : null}

          {/* Quiz Content */}
          {selectedLesson?.contentType === "quiz" ? (
            selectedLesson.textContent ? (
              <ScrollView
                className="flex-1 bg-paper dark:bg-night"
                contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
                showsVerticalScrollIndicator={false}
              >
                {(() => {
                  const questions = parseQuizQuestions(
                    selectedLesson.textContent,
                  );
                  if (questions.length === 0) {
                    return (
                      <View className="items-center justify-center py-20">
                        <Feather
                          name="alert-circle"
                          size={32}
                          color="#4A5063"
                        />
                        <Text className="text-ink-soft mt-3 text-sm">
                          No quiz questions available
                        </Text>
                      </View>
                    );
                  }
                  return (
                    <>
                      <Text className="text-ink dark:text-white font-extrabold text-xl mb-6">
                        Quiz • {questions.length} Questions
                      </Text>
                      {questions.map((q, qIdx) => {
                        const options = [
                          { key: "A", text: q.optionA },
                          { key: "B", text: q.optionB },
                          { key: "C", text: q.optionC },
                          { key: "D", text: q.optionD },
                          { key: "E", text: q.optionE },
                        ].filter((opt) => opt.key !== "E" || opt.text);
                        const selectedAnswer = quizAnswers[q.id];
                        return (
                          <View key={q.id} className="mb-6">
                            <Text className="text-ink dark:text-white font-bold text-sm mb-3">
                              Q{qIdx + 1}. {q.questionText}
                            </Text>
                            {options.map((opt) => {
                              const isSelected = selectedAnswer === opt.key;
                              const isCorrectOption =
                                showQuizResults && opt.key === q.correctAnswer;

                              let optionStyle =
                                "border-line dark:border-night-line";
                              if (showQuizResults && isCorrectOption) {
                                optionStyle =
                                  "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20";
                              } else if (
                                showQuizResults &&
                                isSelected &&
                                !isCorrectOption
                              ) {
                                optionStyle =
                                  "border-red-500 bg-red-50 dark:bg-red-900/20";
                              } else if (isSelected && !showQuizResults) {
                                optionStyle =
                                  "border-primary bg-primary-tint dark:bg-night-raised";
                              }

                              return (
                                <TouchableOpacity
                                  key={opt.key}
                                  disabled={showQuizResults}
                                  onPress={() =>
                                    setQuizAnswers((prev) => ({
                                      ...prev,
                                      [q.id]: opt.key,
                                    }))
                                  }
                                  className={`flex-row items-center p-3 mb-2 rounded-xl border ${optionStyle}`}
                                >
                                  <View
                                    className={`w-6 h-6 rounded-full border-2 items-center justify-center mr-3 ${
                                      isSelected
                                        ? showQuizResults
                                          ? isCorrectOption
                                            ? "border-emerald-500 bg-emerald-500"
                                            : "border-red-500 bg-red-500"
                                          : "border-primary bg-primary-deep"
                                        : "border-line dark:border-night-line"
                                    }`}
                                  >
                                    {isSelected && (
                                      <Text className="text-white text-[10px] font-extrabold">
                                        {opt.key}
                                      </Text>
                                    )}
                                    {!isSelected && (
                                      <Text className="text-ink-soft text-[10px] font-bold">
                                        {opt.key}
                                      </Text>
                                    )}
                                  </View>
                                  <Text
                                    className={`flex-1 text-sm font-medium ${
                                      showQuizResults && isCorrectOption
                                        ? "text-emerald-700 dark:text-emerald-400"
                                        : "text-ink dark:text-night-soft"
                                    }`}
                                  >
                                    {opt.text}
                                  </Text>
                                  {showQuizResults && isCorrectOption && (
                                    <Ionicons
                                      name="checkmark-circle"
                                      size={18}
                                      color="#10b981"
                                    />
                                  )}
                                </TouchableOpacity>
                              );
                            })}
                            {showQuizResults && q.explanation ? (
                              <View className="mt-2 p-3 bg-sky-tint dark:bg-night-raised rounded-xl">
                                <Text className="text-sky dark:text-sky-light text-xs font-medium">
                                  {q.explanation}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        );
                      })}

                      {!showQuizResults ? (
                        <TouchableOpacity
                          onPress={() =>
                            Alert.alert(
                              "Submit Quiz",
                              "Are you sure you want to submit your answers?",
                              [
                                { text: "Cancel", style: "cancel" },
                                {
                                  text: "Submit",
                                  onPress: () => {
                                    setShowQuizResults(true);
                                    if (!isCurrentLessonCompleted) {
                                      handleMarkComplete(false);
                                    }
                                  },
                                },
                              ],
                            )
                          }
                          className="bg-primary-deep h-14 rounded-2xl items-center justify-center mb-6"
                        >
                          <Text className="text-white font-extrabold text-base">
                            Submit Quiz
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <View className="mb-6 p-4 bg-sand dark:bg-night-raised rounded-2xl border border-line dark:border-night-line items-center">
                          <Text className="text-ink dark:text-white font-extrabold text-lg mb-1">
                            Score:{" "}
                            {
                              questions.filter(
                                (q) => quizAnswers[q.id] === q.correctAnswer,
                              ).length
                            }{" "}
                            / {questions.length}
                          </Text>
                          <TouchableOpacity
                            onPress={() => {
                              setQuizAnswers({});
                              setShowQuizResults(false);
                            }}
                            className="mt-3 px-6 py-2.5 bg-primary-deep rounded-full"
                          >
                            <Text className="text-white font-bold text-sm">
                              Retry Quiz
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
                  );
                })()}
              </ScrollView>
            ) : (
              <View className="flex-1 items-center justify-center bg-white dark:bg-night">
                <Feather name="help-circle" size={32} color="#4A5063" />
                <Text className="text-ink-soft mt-3 text-sm font-medium">
                  No quiz available
                </Text>
              </View>
            )
          ) : null}

          {/* ── Sticky Bottom Bar ── */}
          <View className="bg-white dark:bg-night border-t border-line dark:border-night-line px-4 py-3">
            <View className="flex-row items-center justify-between">
              {/* Previous */}
              <TouchableOpacity
                onPress={goToPreviousLesson}
                disabled={currentLessonIndex <= 0 || loadingVideo}
                activeOpacity={0.7}
                className={`flex-row items-center px-4 py-2.5 rounded-xl border ${
                  currentLessonIndex <= 0
                    ? "border-line dark:border-night-line"
                    : "border-primary-line bg-primary-tint dark:bg-night-raised"
                }`}
                style={{ opacity: currentLessonIndex <= 0 ? 0.35 : 1 }}
              >
                <Feather
                  name="chevron-left"
                  size={16}
                  color={currentLessonIndex <= 0 ? "#7C8396" : "#3A9590"}
                />
                <Text
                  className={`font-bold text-sm ml-0.5 ${
                    currentLessonIndex <= 0
                      ? "text-line dark:text-night-soft"
                      : "text-primary-deep dark:text-primary-light"
                  }`}
                >
                  Previous
                </Text>
              </TouchableOpacity>

              {/* Mark Complete / Incomplete */}
              <TouchableOpacity
                onPress={
                  isCurrentLessonCompleted
                    ? handleMarkIncomplete
                    : () => handleMarkComplete()
                }
                disabled={markingComplete}
                activeOpacity={0.7}
                className={`flex-row items-center px-5 py-2.5 rounded-xl ${
                  isCurrentLessonCompleted ? "bg-emerald-500" : "bg-primary-deep"
                }`}
              >
                {markingComplete ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <>
                    <Ionicons
                      name={
                        isCurrentLessonCompleted
                          ? "checkmark-circle"
                          : "checkmark-circle-outline"
                      }
                      size={18}
                      color="white"
                    />
                    <Text className="text-white font-extrabold text-sm ml-1.5">
                      {isCurrentLessonCompleted ? "Completed" : "Mark Complete"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {/* Next */}
              <TouchableOpacity
                onPress={goToNextLesson}
                disabled={
                  currentLessonIndex >= allLessons.length - 1 || loadingVideo
                }
                activeOpacity={0.7}
                className={`flex-row items-center px-4 py-2.5 rounded-xl border ${
                  currentLessonIndex >= allLessons.length - 1
                    ? "border-line dark:border-night-line"
                    : "border-primary-line bg-primary-tint dark:bg-night-raised"
                }`}
                style={{
                  opacity:
                    currentLessonIndex >= allLessons.length - 1 ? 0.35 : 1,
                }}
              >
                <Text
                  className={`font-bold text-sm mr-0.5 ${
                    currentLessonIndex >= allLessons.length - 1
                      ? "text-line dark:text-night-soft"
                      : "text-primary-deep dark:text-primary-light"
                  }`}
                >
                  Next
                </Text>
                <Feather
                  name="chevron-right"
                  size={16}
                  color={
                    currentLessonIndex >= allLessons.length - 1
                      ? "#7C8396"
                      : "#3A9590"
                  }
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Lesson Drawer (slides from right) ── */}
          {drawerOpen && (
            <View className="absolute inset-0" style={{ zIndex: 50 }}>
              {/* Backdrop */}
              <Animated.View
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: "rgba(0,0,0,0.45)",
                  opacity: drawerAnim,
                }}
              >
                <TouchableOpacity
                  className="flex-1"
                  activeOpacity={1}
                  onPress={closeDrawer}
                />
              </Animated.View>

              {/* Panel */}
              <Animated.View
                style={{
                  position: "absolute",
                  top: 0,
                  right: 0,
                  bottom: 0,
                  width: drawerWidth,
                  transform: [
                    {
                      translateX: drawerAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [drawerWidth, 0],
                      }),
                    },
                  ],
                  backgroundColor:
                    colorScheme === "dark" ? "#151925" : "#ffffff",
                  borderLeftWidth: 1,
                  borderLeftColor:
                    colorScheme === "dark" ? "#2F3546" : "#e5e7eb",
                  shadowColor: "#000",
                  shadowOffset: { width: -4, height: 0 },
                  shadowOpacity: 0.15,
                  shadowRadius: 12,
                  elevation: 20,
                }}
              >
                {/* Drawer Header */}
                <SafeAreaView edges={["top"]}>
                  <View className="flex-row items-center px-5 py-4 border-b border-line dark:border-night-line">
                    <Text
                      className="flex-1 text-ink dark:text-white font-extrabold text-base"
                      numberOfLines={1}
                    >
                      {course?.title}
                    </Text>
                    <TouchableOpacity
                      onPress={closeDrawer}
                      className="w-9 h-9 rounded-lg items-center justify-center bg-sand dark:bg-night-raised"
                    >
                      <Feather
                        name="x"
                        size={18}
                        color={colorScheme === "dark" ? "#7C8396" : "#4A5063"}
                      />
                    </TouchableOpacity>
                  </View>

                  {/* Progress */}
                  <View className="px-5 py-3 border-b border-line dark:border-night-line">
                    <Text className="text-ink-soft dark:text-night-soft text-xs font-extrabold mb-2">
                      {Math.round(progress?.completionPercentage ?? 0)}%
                      Complete
                    </Text>
                    <View className="h-2 bg-sand dark:bg-night-raised rounded-full overflow-hidden">
                      <View
                        className="h-full bg-emerald-500 rounded-full"
                        style={{
                          width: `${Math.min(progress?.completionPercentage ?? 0, 100)}%`,
                        }}
                      />
                    </View>
                  </View>
                </SafeAreaView>

                {/* Sections & Lessons */}
                <ScrollView
                  className="flex-1"
                  showsVerticalScrollIndicator={false}
                >
                  {sections.map((section) => (
                    <View key={section.id}>
                      {/* Section Header */}
                      <View className="px-5 pt-5 pb-2">
                        <Text className="text-[11px] font-extrabold text-ink-soft dark:text-night-soft uppercase tracking-widest">
                          {section.title}
                        </Text>
                      </View>

                      {/* Lessons */}
                      {section.lessons.map((lesson) => {
                        const completed = isLessonCompleted(lesson.id);
                        const isCurrent = selectedLesson?.id === lesson.id;

                        return (
                          <TouchableOpacity
                            key={lesson.id}
                            onPress={() => handleDrawerLessonPress(lesson)}
                            activeOpacity={0.6}
                            className={`flex-row items-center px-5 py-3 mx-2 rounded-xl ${
                              isCurrent
                                ? "bg-primary-tint dark:bg-night-raised border border-primary-line"
                                : ""
                            }`}
                          >
                            <View className="mr-3">
                              {completed ? (
                                <Ionicons
                                  name="checkmark-circle"
                                  size={22}
                                  color="#10b981"
                                />
                              ) : isCurrent ? (
                                <Feather
                                  name="play-circle"
                                  size={22}
                                  color="#3A9590"
                                />
                              ) : (
                                <Feather
                                  name="circle"
                                  size={22}
                                  color={
                                    colorScheme === "dark"
                                      ? "#4A5063"
                                      : "#A9B0C2"
                                  }
                                />
                              )}
                            </View>
                            <View className="flex-1">
                              <Text
                                className={`text-sm font-bold ${
                                  isCurrent
                                    ? "text-primary-deep dark:text-primary-light"
                                    : completed
                                      ? "text-ink-soft dark:text-night-soft"
                                      : "text-ink dark:text-night-soft"
                                }`}
                                numberOfLines={2}
                              >
                                {lesson.title}
                              </Text>
                              {lesson.durationMinutes ? (
                                <Text className="text-ink-soft dark:text-night-soft text-[10px] font-bold mt-0.5">
                                  {lesson.durationMinutes} min
                                </Text>
                              ) : null}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ))}
                  <View className="h-8" />
                </ScrollView>
              </Animated.View>
            </View>
          )}
        </SafeAreaView>
      ) : null}
    </SafeAreaView>
  );
};

export default CourseLessons;
