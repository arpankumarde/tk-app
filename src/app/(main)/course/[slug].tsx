import { KindTint, tintColors } from "@/constants/theme";
import BottomTabs from "@/components/BottomTabs";
import DetailHeader from "@/components/DetailHeader";
import BundleCrossSell from "@/components/BundleCrossSell";
import DocumentViewer from "@/components/DocumentViewer";
import {
  getYouTubeEmbedUrl,
  getYouTubePlayerHTML,
  isYouTubeUrl,
} from "@/utils/video";
import Placeholder from "@/constants/placeholder";
import { useAuth } from "@/context/AuthContext";
import { useAddToCart } from "@/hooks/useAddToCart";
import { useBuildShareUrl } from "@/hooks/useBuildShareUrl";
import { useSecureModal } from "@/hooks/useSecureModal";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useVideoPlayer, VideoView } from "expo-video";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

export type CourseStatus = "published" | "draft" | "archived";
export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type LessonContentType = "video" | "pdf" | "text";

export interface Teacher {
  id: number;
  displayName: string;
  profilePicture: string | null;
  isVerified: boolean;
  slug: string;
  academyName?: string | null;
  bio?: string | null;
}

export interface Lesson {
  id: number;
  sectionId: number;
  title: string;
  contentType: LessonContentType;
  durationMinutes: number | null;
  isPreview: boolean;
  orderIndex: number;
  contentUrl?: string; // present for pdf lessons
  textContent?: string | null; // present for text lessons
}

export interface Section {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
  lessons: Lesson[];
}

export interface Course {
  id: number;
  teacherId: number;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  thumbnailImageUrl: string | null;
  thumbnailFileId: string | null;
  thumbnailImageFileId: string | null;
  introVideoUrl: string | null;
  introVideoFileId: string | null;
  price: number;
  status: CourseStatus;
  level: CourseLevel;
  estimatedDurationMinutes: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  slug: string;
  language: string;
  teacherDisplayName: string;
  teacherProfilePicture: string | null;
  teacherIsVerified: boolean;
  teacherAcademyName?: string | null;
  teacherBio?: string | null;
  teacher: Teacher;
  sections: Section[];
  isEnrolled: boolean;
  disclaimer: string | null;
}

const CourseDetails = () => {
  const { slug } = useLocalSearchParams();
  const { colorScheme } = useColorScheme();
  const kindFg = tintColors(KindTint.course, colorScheme).fg;
  const { user, token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [course, setCourse] = useState<Course | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedModules, setExpandedModules] = useState<number[]>([0]);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const lessonModal = useSecureModal("course-preview-lesson");
  const [showIntroVideo, setShowIntroVideo] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollResult, setEnrollResult] = useState<{
    visible: boolean;
    success: boolean;
    enrollmentId?: number;
    message?: string;
  }>({ visible: false, success: false });
  const { addToCart, adding: addingToCart } = useAddToCart();
  const buildShareUrl = useBuildShareUrl();

  const introPlayer = useVideoPlayer(
    course?.introVideoUrl ?? null,
    (player) => {
      player.loop = false;
    },
  );

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out this course: ${course?.title}\n${buildShareUrl(`${process.env.EXPO_PUBLIC_BASE_URL}/course/${course?.slug}`)}`,
      });
    } catch (error: any) {
      console.error(error.message);
    }
  };

  const handleFreeEnroll = async () => {
    if (!user || !token) {
      router.push("/login");
      return;
    }
    try {
      setEnrolling(true);
      const res = await fetch(
        `${process.env.EXPO_PUBLIC_BASE_URL}/_api/courses/enroll-free`,
        {
          method: "POST",
          credentials: "omit",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ json: { courseId: course?.id } }),
        },
      );
      const data = await res.json();
      console.log(data, course?.id);
      if (data.json?.success) {
        setCourse((prev) => (prev ? { ...prev, isEnrolled: true } : prev));
        setEnrollResult({
          visible: true,
          success: true,
          enrollmentId: data.json.enrollmentId,
        });
      } else {
        console.error("Enrollment failed:", data.json?.error);
        setEnrollResult({
          visible: true,
          success: false,
          message: data.json?.error || "Failed to enroll. Please try again.",
        });
      }
    } catch (err) {
      console.error("Enroll error:", err);
      setEnrollResult({
        visible: true,
        success: false,
        message: "Something went wrong. Please try again.",
      });
    } finally {
      setEnrolling(false);
    }
  };

  const closeLesson = () => {
    lessonModal.close();
    setSelectedLesson(null);
  };

  useEffect(() => {
    const isVideoActive =
      showIntroVideo || selectedLesson?.contentType === "video";
    if (isVideoActive) {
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
  }, [showIntroVideo, selectedLesson]);

  useEffect(() => {
    const fetchCourseDetails = async () => {
      try {
        setLoading(true);
        const fetchUrl = `${process.env.EXPO_PUBLIC_BASE_URL}/_api/courses/details?slug=${slug}`;
        console.log("Fetching course details from:", fetchUrl);

        const response = await fetch(fetchUrl);
        const data = await response.json();

        // Robust extraction handle nested json, data, or direct fields
        const payload = data.json || data;

        // Determine if payload is the course itself or contains it
        let details = null;
        if (payload.id && payload.slug && payload.title) {
          details = payload; // Payload IS the course
        } else {
          details =
            payload.course ||
            payload.data?.course ||
            (Array.isArray(payload.courses) ? payload.courses[0] : null);
        }

        const apiError =
          payload.error || payload.data?.error || payload.message;

        // if (details) {
        //   console.log("Course ID:", details.id, "Title:", details.title);
        // }

        if (!details) {
          console.warn(
            "No course details found. Full keys:",
            Object.keys(data),
            "Payload keys:",
            Object.keys(payload),
          );
          throw new Error(apiError || "Course not found");
        }
        // console.log(details);
        setCourse(details);
        // console.log(details);
      } catch (err: any) {
        console.error("Fetch Course Error:", err);
        setError(err.message || "Failed to load course details.");
      } finally {
        setLoading(false);
      }
    };

    if (slug) fetchCourseDetails();
  }, [slug]);

  const getVideoPlayerHTML = (url: string) => `<!DOCTYPE html>
<html><head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; background: #000; }
    body { display: flex; align-items: center; justify-content: center; height: 100vh; }
    video { width: 100%; max-height: 100vh; outline: none; }
  </style>
</head><body>
  <video autoplay playsinline src="${url}"></video>
</body></html>`;

  const toggleModule = (index: number) => {
    if (expandedModules.includes(index)) {
      setExpandedModules(expandedModules.filter((i) => i !== index));
    } else {
      setExpandedModules([...expandedModules, index]);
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
          className="px-6 py-3 bg-primary-deep rounded-lg"
        >
          <Text className="text-white font-bold">Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const isFree = course.price === 0;

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top"]}>
      <DetailHeader title="Course" onShare={handleShare} />
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="px-6 pt-5 flex-row">
          <View className="bg-sky-tint dark:bg-sky-night px-3 py-1.5 rounded-md flex-row items-center">
            <Feather name="bar-chart" size={12} color={colorScheme === "dark" ? "#9CC0D0" : "#2E598A"} />
            <Text
              className="text-sky dark:text-night-soft text-xs font-bold ml-1.5 capitalize"
              numberOfLines={1}
            >
              {course.level}
            </Text>
          </View>
        </View>

        {/* Course Main Title & Info */}
        <View className="px-6 pt-2 pb-2">
          <Text className="text-3xl font-extrabold text-ink dark:text-white leading-[42px] mb-4">
            {course.title}
          </Text>

          <View className="flex-row items-center flex-wrap mb-2">
            <Text className="text-ink-soft dark:text-night-soft text-sm font-bold">
              Created by{" "}
            </Text>
            <TouchableOpacity
              onPress={() => {
                if (course?.teacher?.slug) {
                  router.push(`/expert/${course.teacher.slug}` as any);
                }
              }}
              disabled={!course?.teacher?.slug}
              className="flex-row items-center"
            >
              <Text className="text-primary-deep dark:text-primary-light font-bold text-sm">
                {course?.teacher?.displayName}
              </Text>
              {course?.teacherIsVerified && (
                <MaterialIcons
                  name="verified"
                  size={14}
                  color="#22C55E"
                  className="ml-1"
                />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Video Preview Section */}
        <View className="px-6 mb-8">
          <View className="aspect-video w-full rounded-xl overflow-hidden bg-sand dark:bg-night-raised relative shadow-2xl">
            {showIntroVideo && course.introVideoUrl ? (
              <VideoView
                player={introPlayer}
                style={{ width: "100%", height: "100%" }}
                nativeControls
                contentFit="contain"
              />
            ) : (
              <>
                <Image
                  source={{
                    uri: course?.thumbnailImageUrl || Placeholder.COURSE,
                  }}
                  className="w-full h-full"
                  resizeMode="cover"
                />

                {course.introVideoUrl && (
                  <View className="absolute inset-0 bg-black/20 items-center justify-center">
                    <TouchableOpacity
                      onPress={() => {
                        setShowIntroVideo(true);
                        introPlayer.play();
                      }}
                      className="w-20 h-20 bg-primary-deep rounded-full items-center justify-center shadow-2xl border-[6px] border-white/30"
                    >
                      <Feather name="play" size={32} color="white" />
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
          </View>
        </View>

        {/* What you'll learn */}
        <View className="px-6 mb-10">
          <Text className="text-2xl font-extrabold text-ink dark:text-white mb-6">
            What you&apos;ll learn
          </Text>
          {[
            "Master all concepts covered in this course",
            "Learn through structured and comprehensive lessons",
            "Access high-quality video content and materials",
            "Build practical skills with hands-on exercises",
            "Track your progress throughout the course",
            "Get lifetime access to all course materials",
          ].map((item, id) => (
            <View key={id} className="flex-row items-center mb-4">
              <View className="w-6 h-6 bg-mint-tint dark:bg-mint-night rounded-full items-center justify-center mr-4">
                <Feather name="check" size={14} color="#10b981" />
              </View>
              <Text className="text-ink-soft dark:text-night-soft text-sm font-medium flex-1">
                {item}
              </Text>
            </View>
          ))}
        </View>

        {/* Course Curriculum */}
        <View className="px-6 mb-8">
          <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
            Course Curriculum
          </Text>
          <Text className="text-ink-soft dark:text-night-soft text-sm font-medium mb-4">
            {course.sections?.length || 0} sections •{" "}
            {course.sections?.[0]?.lessons?.length || 0} lessons • 1h 45m total
            length
          </Text>

          {course.sections?.map((section, sectionIdx: number) => (
            <View
              key={sectionIdx}
              className="mb-2.5 bg-sand dark:bg-night-raised/30 border border-line dark:border-night-line/50 rounded-xl overflow-hidden"
            >
              <TouchableOpacity
                onPress={() => toggleModule(sectionIdx)}
                className="px-4 py-3.5 flex-row items-center justify-between"
              >
                <View className="flex-1">
                  <Text className="text-ink dark:text-white font-extrabold text-lg">
                    {section.title}
                  </Text>
                  <Text className="text-ink-soft dark:text-night-soft text-xs font-bold mt-1">
                    {section.lessons?.length || 0} lessons
                  </Text>
                </View>
                <Feather
                  name={
                    expandedModules.includes(sectionIdx)
                      ? "chevron-up"
                      : "chevron-down"
                  }
                  size={20}
                  color="#3A9590"
                />
              </TouchableOpacity>

              {expandedModules.includes(sectionIdx) && (
                <View className="px-4 pb-3 pt-0">
                  {section.lessons?.map((lesson, lessonIdx: number) => (
                    <TouchableOpacity
                      key={lessonIdx}
                      disabled={!lesson.isPreview}
                      onPress={() => {
                        if (!lesson.isPreview) return;
                        setSelectedLesson(lesson);
                        lessonModal.open();
                      }}
                      className="flex-row items-center py-2.5 border-t border-line dark:border-night-line/30"
                    >
                      <View className="w-7 h-7 rounded-full bg-lavender-tint dark:bg-lavender-night items-center justify-center mr-3">
                        {lesson.contentType === "video" ? (
                          <Feather
                            name="play-circle"
                            size={16}
                            color={kindFg}
                          />
                        ) : lesson.contentType === "pdf" ? (
                          <Feather name="file-text" size={16} color={kindFg} />
                        ) : (
                          <Feather name="file" size={16} color={kindFg} />
                        )}
                      </View>
                      <View className="flex-1">
                        <Text className="text-ink-soft dark:text-night-soft text-sm font-bold">
                          {lesson.title}
                        </Text>
                        {lesson.durationMinutes ? (
                          <Text className="text-ink-soft text-xs mt-1">
                            {lesson.durationMinutes} min`
                          </Text>
                        ) : null}
                      </View>
                      {lesson.isPreview ? (
                        <Feather name="eye" size={14} color="#A9B0C2" />
                      ) : (
                        <Feather name="lock" size={14} color="#A9B0C2" />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          ))}
        </View>

        {/* Requirements & Description */}
        <View className="px-6 mb-6">
          <Text className="text-2xl font-extrabold text-ink dark:text-white mb-4">
            Requirements
          </Text>
          <View className="mb-8">
            {[
              "Basic understanding of the subject matter",
              "Commitment to learning and completion",
              "Internet connection for access",
            ].map((req, rid) => (
              <View key={rid} className="flex-row items-center mb-3">
                <View className="w-1.5 h-1.5 bg-primary-deep rounded-full mr-3" />
                <Text className="text-ink-soft dark:text-night-soft text-sm font-medium">
                  {req}
                </Text>
              </View>
            ))}
          </View>

          <Text className="text-2xl font-extrabold text-ink dark:text-white mb-4">
            Description
          </Text>
          <Text className="text-ink-soft dark:text-night-soft text-sm font-medium leading-6">
            {course.description
              ? course.description
                  .replace(/<[^>]*>?/gm, "")
                  .replace(/&amp;/g, "&")
                  .replace(/&lt;/g, "<")
                  .replace(/&gt;/g, ">")
                  .replace(/&nbsp;/g, " ")
                  .replace(/&#39;/g, "'")
                  .replace(/&quot;/g, '"')
                  .trim()
              : "No detailed description provided."}
          </Text>

          {course.disclaimer ? (
            <View className="mt-6 rounded-xl overflow-hidden border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/5">
              <View className="flex-row items-center px-4 py-3 bg-amber-100/60 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-500/20">
                <View className="w-8 h-8 rounded-full bg-amber-500 items-center justify-center mr-3">
                  <Feather name="alert-triangle" size={16} color="white" />
                </View>
                <Text className="text-amber-900 dark:text-amber-300 font-extrabold text-sm uppercase tracking-wider">
                  Disclaimer
                </Text>
              </View>
              <Text className="px-4 py-4 text-amber-900/80 dark:text-amber-200/80 text-[13px] leading-6 font-medium">
                {course.disclaimer
                  .replace(/^\s*disclaimer\s*:\s*/i, "")
                  .replace(/<[^>]*>?/gm, "")
                  .trim()}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Bundles that include this course */}
        {!course.isEnrolled && (
          <View className="px-6">
            <BundleCrossSell
              itemType="course"
              itemId={course.id}
              teacherId={course.teacherId}
            />
          </View>
        )}

        {/* Meet your instructor */}
        <View className="px-6">
          <Text className="text-2xl font-extrabold text-ink dark:text-white mb-4">
            Meet your instructor
          </Text>
          <View className="bg-sand dark:bg-night-raised border border-line dark:border-night-line rounded-lg p-5">
            <TouchableOpacity
              onPress={() =>
                router.push(`/expert/${course.teacher.slug}` as any)
              }
              className="flex-row items-center"
            >
              <Image
                source={{
                  uri:
                    course.teacher.profilePicture ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(course.teacher.displayName)}&background=1F5C63&color=fff`,
                }}
                className="w-14 h-14 rounded-xl"
              />
              <View className="ml-4 flex-1">
                <View className="flex-row items-center">
                  <Text className="text-ink dark:text-white font-extrabold text-base">
                    {course.teacher.displayName}
                  </Text>
                  {(course.teacher.isVerified || course.teacherIsVerified) && (
                    <MaterialIcons
                      name="verified"
                      size={15}
                      color="#22C55E"
                      style={{ marginLeft: 4 }}
                    />
                  )}
                </View>
                {(course.teacher.academyName || course.teacherAcademyName) && (
                  <Text className="text-ink-soft text-xs font-medium mt-0.5">
                    {course.teacher.academyName || course.teacherAcademyName}
                  </Text>
                )}
              </View>
              <Feather name="chevron-right" size={20} color="#3A9590" />
            </TouchableOpacity>

            {(course.teacher.bio || course.teacherBio) && (
              <Text className="text-ink-soft dark:text-night-soft text-sm font-medium leading-6 mt-4 pt-4 border-t border-line dark:border-night-line/50 px-1">
                {course.teacher.bio || course.teacherBio}
              </Text>
            )}
          </View>
        </View>

        <View className="h-20" />
      </ScrollView>
      {/* Sticky Bottom Bar */}
      <View className="bg-white dark:bg-night border-t border-line dark:border-night-line p-6 flex-row items-center">
        <View className="flex-1">
          <Text className="text-ink-soft dark:text-night-soft text-xs font-extrabold uppercase tracking-tighter">
            Current Price
          </Text>
          <Text className="text-2xl font-extrabold text-mint dark:text-mint-light mt-1">
            {isFree ? "FREE" : `₹${course.price}`}
          </Text>
        </View>
        <TouchableOpacity
          onPress={
            isFree
              ? handleFreeEnroll
              : async () => {
                  const result = await addToCart(course.id, "course");
                  if (result.success) {
                    router.push("/user/cart");
                  } else {
                    setEnrollResult({
                      visible: true,
                      success: false,
                      message: result.message,
                    });
                  }
                }
          }
          disabled={enrolling || addingToCart || (isFree && course.isEnrolled)}
          className={`${isFree ? "bg-mint " : "bg-primary-deep"} h-14 w-44 rounded-lg items-center justify-center shadow-lg disabled:opacity-60`}
        >
          {enrolling || addingToCart ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white text-lg font-extrabold">
              {isFree
                ? course.isEnrolled
                  ? "Enrolled"
                  : "Enroll Free"
                : "Buy Now"}
            </Text>
          )}
        </TouchableOpacity>
      </View>
      <BottomTabs />
      {/* Enrollment Result Modal */}
      <Modal
        visible={enrollResult.visible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setEnrollResult((prev) => ({ ...prev, visible: false }))
        }
      >
        <View className="flex-1 bg-black/50 items-center justify-center px-6">
          <View className="bg-white dark:bg-night-raised rounded-xl p-8 w-full max-w-sm items-center shadow-2xl">
            {enrollResult.success ? (
              <>
                <View className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 items-center justify-center mb-5">
                  <Feather name="check-circle" size={32} color="#10B981" />
                </View>
                <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
                  Enrollment Successful!
                </Text>
                <Text className="text-ink-soft dark:text-night-soft font-bold text-sm mb-1">
                  Enrollment ID #{enrollResult.enrollmentId}
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center text-sm leading-5 mb-6">
                  You now have full access to this course. Head to your
                  dashboard to start learning.
                </Text>
                <TouchableOpacity
                  className="bg-green-500 w-full h-14 rounded-xl items-center justify-center mb-3"
                  onPress={() => {
                    setEnrollResult((prev) => ({ ...prev, visible: false }));
                    router.push("/user");
                  }}
                >
                  <Text className="text-white font-extrabold text-base">
                    Go to Dashboard
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  className="w-full h-12 rounded-xl items-center justify-center"
                  onPress={() =>
                    setEnrollResult((prev) => ({ ...prev, visible: false }))
                  }
                >
                  <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                    Continue Browsing
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 items-center justify-center mb-5">
                  <Feather name="alert-circle" size={32} color="#EF4444" />
                </View>
                <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
                  Enrollment Failed
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center text-sm leading-5 mb-6">
                  {enrollResult.message}
                </Text>
                <TouchableOpacity
                  className="bg-primary-deep w-full h-14 rounded-xl items-center justify-center"
                  onPress={() =>
                    setEnrollResult((prev) => ({ ...prev, visible: false }))
                  }
                >
                  <Text className="text-white font-extrabold text-base">
                    Try Again
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
      <Modal
        visible={lessonModal.visible && !!selectedLesson}
        animationType="slide"
        onRequestClose={closeLesson}
      >
        <SafeAreaView className="flex-1 bg-black">
          <View className="flex-row items-center justify-between px-4 py-3 bg-ink border-b border-night-line">
            <Text
              className="text-white font-bold text-base flex-1 mr-3"
              numberOfLines={1}
            >
              {selectedLesson?.title}
            </Text>
            <TouchableOpacity onPress={closeLesson}>
              <Feather name="x" size={22} color="#7C8396" />
            </TouchableOpacity>
          </View>

          {selectedLesson?.contentType === "pdf" &&
          selectedLesson.contentUrl ? (
            <DocumentViewer
              key={selectedLesson.contentUrl}
              source={{ kind: "pdfUrl", url: selectedLesson.contentUrl }}
            />
          ) : selectedLesson?.contentType === "video" &&
            selectedLesson.contentUrl ? (
            <WebView
              source={{
                html: isYouTubeUrl(selectedLesson.contentUrl)
                  ? getYouTubePlayerHTML(
                      getYouTubeEmbedUrl(selectedLesson.contentUrl),
                    )
                  : getVideoPlayerHTML(selectedLesson.contentUrl),
              }}
              style={{ flex: 1, backgroundColor: "#000" }}
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={["*"]}
            />
          ) : selectedLesson?.contentType === "text" &&
            selectedLesson.textContent ? (
            <ScrollView className="flex-1 bg-paper dark:bg-night px-6 py-5">
              <Text className="text-ink-soft dark:text-night-soft text-base leading-7">
                {selectedLesson.textContent}
              </Text>
            </ScrollView>
          ) : (
            <View className="flex-1 items-center justify-center">
              <Feather name="alert-circle" size={32} color="#4A5063" />
              <Text className="text-ink-soft mt-3 text-sm">
                No preview available
              </Text>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

export default CourseDetails;
