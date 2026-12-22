import { KindTint, tintColors } from "@/constants/theme";
import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import BottomTabs from "@/components/BottomTabs";
import DetailHeader from "@/components/DetailHeader";
import BundleCrossSell from "@/components/BundleCrossSell";
import DocumentViewer from "@/components/DocumentViewer";
import LessonPdfPages from "@/components/LessonPdfPages";
import DetailHero from "@/components/detail/DetailHero";
import DetailSection from "@/components/detail/DetailSection";
import DisclaimerNote from "@/components/detail/DisclaimerNote";
import ExpandableRichText from "@/components/detail/ExpandableRichText";
import GlanceGrid from "@/components/detail/GlanceGrid";
import HowItWorks from "@/components/detail/HowItWorks";
import PriceBar from "@/components/detail/PriceBar";
import { AccessPlanPicker, AccessUntil } from "@/components/AccessPlanPicker";
import { useItemAccessPlans } from "@/hooks/useItemAccessPlans";
import { accessPlanDiscount, accessPlanPrice } from "@/types/accessPlans";
import RelatedRail, { type RelatedItem } from "@/components/detail/RelatedRail";
import ReviewsSection, { type ReviewItem } from "@/components/detail/ReviewsSection";
import TeacherCard from "@/components/detail/TeacherCard";
import {
  getYouTubeEmbedUrl,
  getYouTubePlayerHTML,
  isYouTubeUrl,
  mediaSrc,
} from "@/utils/video";
import ContentCover from "@/components/card/ContentCover";
import { useAuth } from "@/context/AuthContext";
import { useAddToCart } from "@/hooks/useAddToCart";
import { useBuildShareUrl } from "@/hooks/useBuildShareUrl";
import { trackBuyClick, trackStorefrontEvent, useTrackView } from "@/utils/analytics";
import { trackingHeaders } from "@/utils/clientHeaders";
import { useSecureModal } from "@/hooks/useSecureModal";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useVideoPlayer, VideoView } from "expo-video";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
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

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const SECTIONS_PREVIEW = 4;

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
  contentUrl?: string | null;
  textContent?: string | null;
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

interface CourseReview {
  id: number;
  rating: number;
  reviewText: string | null;
  teacherReply: string | null;
  createdAt: string | null;
  userId: number;
  reviewerName: string;
  reviewerAvatarUrl: string | null;
}

export interface Course {
  id: number;
  teacherId: number;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  thumbnailImageUrl: string | null;
  introVideoUrl: string | null;
  price: number;
  discountPrice: number | null;
  status: CourseStatus;
  level: CourseLevel | null;
  estimatedDurationMinutes: number;
  slug: string;
  language: string;
  languages?: string[] | null;
  examName?: string | null;
  rating: number | string | null;
  reviewsCount: number | null;
  teacherIsVerified: boolean;
  teacherAcademyName?: string | null;
  teacherBio?: string | null;
  teacher: Teacher;
  sections: Section[];
  reviews?: CourseReview[];
  isEnrolled: boolean;
  disclaimer: string | null;
}

const LESSON_ICON = {
  video: "play-circle",
  pdf: "file-text",
  text: "align-left",
} as const;

const formatMinutes = (total: number) => {
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

const CourseDetails = () => {
  const { slug } = useLocalSearchParams();
  const { colorScheme } = useColorScheme();
  const kind = tintColors(KindTint.course, colorScheme);
  const { user, token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [course, setCourse] = useState<Course | null>(null);
  const [related, setRelated] = useState<RelatedItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expandedModules, setExpandedModules] = useState<number[]>([0]);
  const [showAllSections, setShowAllSections] = useState(false);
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
  const accessPlans = useItemAccessPlans("course", course?.id);
  const buildShareUrl = useBuildShareUrl();
  useTrackView("course", course?.id);
  const scrollRef = useRef<ScrollView>(null);
  const reviewsY = useRef(0);

  const introPlayer = useVideoPlayer(course?.introVideoUrl ?? null, (player) => {
    player.loop = false;
  });

  const handleShare = async () => {
    try {
      trackStorefrontEvent("share", "course", course?.id, token);
      await Share.share({
        message: `Check out this course: ${course?.title}\n${buildShareUrl(`${BASE_URL}/course/${course?.slug}`)}`,
      });
    } catch (error: any) {
      console.error(error.message);
    }
  };

  const handleFreeEnroll = async () => {
    trackBuyClick("course", course?.id, "enroll_free", token);
    if (!user || !token) {
      router.push("/login");
      return;
    }
    try {
      setEnrolling(true);
      const res = await fetch(`${BASE_URL}/_api/courses/enroll-free`, {
        method: "POST",
        credentials: "omit",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...trackingHeaders(),
        },
        body: JSON.stringify({ json: { courseId: course?.id } }),
      });
      const data = await res.json();
      if (data.json?.success) {
        setCourse((prev) => (prev ? { ...prev, isEnrolled: true } : prev));
        setEnrollResult({ visible: true, success: true, enrollmentId: data.json.enrollmentId });
      } else {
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
    const isVideoActive = showIntroVideo || selectedLesson?.contentType === "video";
    if (isVideoActive) {
      ScreenOrientation.unlockAsync();
    } else {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    }
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    };
  }, [showIntroVideo, selectedLesson]);

  const loadRelated = useCallback(async (courseId: number) => {
    try {
      const res = await fetch(`${BASE_URL}/_api/courses/related?courseId=${courseId}&limit=6`);
      const data = await res.json();
      const list: any[] = (data.json || data).courses || [];
      setRelated(
        list.map((c) => ({
          id: c.id,
          title: c.title,
          href: `/course/${c.slug}`,
          imageUrl: c.thumbnailImageUrl || c.thumbnailUrl,
          price: Number(c.price),
          discountPrice: c.discountPrice == null ? null : Number(c.discountPrice),
          rating: c.avgRating,
          ratingsCount: c.ratingsCount,
          teacherName: c.teacherName,
        })),
      );
    } catch {
      setRelated([]);
    }
  }, []);

  const fetchCourseDetails = useCallback(
    async (quiet = false) => {
      try {
        if (!quiet) setLoading(true);
        const response = await fetch(`${BASE_URL}/_api/courses/details?slug=${slug}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await response.json();
        const payload = data.json || data;
        if (!payload?.id || !payload?.slug) {
          throw new Error(payload?.error || "Course not found");
        }
        setCourse(payload);
        if (!quiet) loadRelated(payload.id);
      } catch (err: any) {
        console.error("Fetch Course Error:", err);
        setError(err.message || "Failed to load course details.");
      } finally {
        setLoading(false);
      }
    },
    [slug, token, loadRelated],
  );

  useEffect(() => {
    if (slug) fetchCourseDetails();
  }, [slug, fetchCourseDetails]);

  const getVideoPlayerHTML = (url: string) => `<!DOCTYPE html>
<html><head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; background: #000; }
    body { display: flex; align-items: center; justify-content: center; height: 100vh; }
    video { width: 100%; max-height: 100vh; outline: none; }
  </style>
</head><body>
  <video autoplay playsinline src="${mediaSrc(url)}"></video>
</body></html>`;

  const toggleModule = (index: number) => {
    setExpandedModules((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    );
  };

  const openLesson = (lesson: Lesson) => {
    setSelectedLesson(lesson);
    lessonModal.open();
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
        <TouchableOpacity onPress={() => router.back()} className="px-6 py-3 bg-primary-deep rounded-lg">
          <Text className="text-white font-bold">Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const price = Number(course.price) || 0;
  const discount = course.discountPrice == null ? null : Number(course.discountPrice);
  const basePayPrice = discount !== null && discount < price ? discount : price;
  const isFree = basePayPrice === 0;
  const plan = accessPlans.multiple ? accessPlans.plan : null;
  const payPrice = plan ? accessPlanPrice(plan) : basePayPrice;
  const listPrice = plan ? (accessPlanDiscount(plan) !== null ? plan.price : null) : payPrice < price ? price : null;
  const timeLimited = accessPlans.plans.some((p) => p.months !== null);
  const sections = course.sections || [];
  const allLessons = sections.flatMap((s) => s.lessons || []);
  const courseThumb = course.thumbnailImageUrl || course.thumbnailUrl;
  const coverOnly = !courseThumb && !(showIntroVideo && course.introVideoUrl);
  const videoCount = allLessons.filter((l) => l.contentType === "video").length;
  const docCount = allLessons.filter((l) => l.contentType !== "video").length;
  const lessonMinutes = allLessons.reduce((sum, l) => sum + (l.durationMinutes || 0), 0);
  const totalMinutes = lessonMinutes || course.estimatedDurationMinutes || 0;
  const previewLessons = allLessons.filter((l) => l.isPreview);
  const visibleSections = showAllSections ? sections : sections.slice(0, SECTIONS_PREVIEW);
  const rating = course.rating == null ? null : Number(course.rating);
  const reviews: ReviewItem[] = (course.reviews || []).map((r) => ({
    id: r.id,
    rating: Number(r.rating),
    reviewText: r.reviewText,
    reviewerName: r.reviewerName,
    reviewerAvatarUrl: r.reviewerAvatarUrl,
    createdAt: r.createdAt,
    teacherReply: r.teacherReply,
    userId: r.userId,
  }));
  const languageLabel =
    course.languages && course.languages.length > 0
      ? course.languages.join(", ")
      : course.language?.trim();
  const teacherName = course.teacher?.displayName || "Educator";

  const buyPlan = async (planId: number | null | undefined) => {
    const result = await addToCart(course.id, "course", planId);
    if (result.success) {
      router.push("/user/cart");
    } else {
      setEnrollResult({ visible: true, success: false, message: result.message });
    }
  };

  const ctaLabel = course.isEnrolled ? "Continue learning" : isFree ? "Enroll free" : "Buy now";
  const onCta = course.isEnrolled
    ? () => router.push({ pathname: "/user/courses/[id]", params: { id: String(course.id) } })
    : isFree
      ? handleFreeEnroll
      : () => buyPlan(accessPlans.planId);

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top"]}>
      <DetailHeader title="Course" onShare={handleShare} />
      <ScrollView ref={scrollRef} className="flex-1" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View className="px-5 pt-4">
          <View className={`${coverOnly ? "" : "aspect-video "}w-full rounded-2xl overflow-hidden bg-sand dark:bg-night-raised`}>
            {showIntroVideo && course.introVideoUrl ? (
              <VideoView
                player={introPlayer}
                style={{ width: "100%", height: "100%" }}
                nativeControls
                contentFit="contain"
              />
            ) : (
              courseThumb ? (
                <Image source={{ uri: courseThumb }} className="w-full h-full" resizeMode="cover" />
              ) : (
                <ContentCover
                  size="hero"
                  kind="course"
                  seed={course.id}
                  title={course.title}
                  label={course.examName || "Course"}
                  stat={allLessons.length ? `${allLessons.length} lessons` : null}
                />
              )
            )}
          </View>
          {course.introVideoUrl && !showIntroVideo ? (
            <TouchableOpacity
              onPress={() => {
                setShowIntroVideo(true);
                introPlayer.play();
              }}
              activeOpacity={0.85}
              className="mt-3 self-start flex-row items-center rounded-full border border-line dark:border-night-line bg-white dark:bg-night-raised pl-1.5 pr-4 py-1.5"
            >
              <View className="w-7 h-7 rounded-full bg-lavender-tint dark:bg-lavender-night items-center justify-center mr-2">
                <Feather name="play" size={13} color={colorScheme === "dark" ? "#BBA6F0" : "#6647AE"} />
              </View>
              <Text className="text-ink dark:text-white font-bold text-sm">Watch the intro</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <DetailHero
          tint={KindTint.course}
          kindLabel="Course"
          chips={[
            course.examName ? { icon: "award", label: course.examName } : null,
            course.level
              ? { icon: "bar-chart", label: course.level.charAt(0).toUpperCase() + course.level.slice(1) }
              : null,
            languageLabel ? { icon: "globe", label: languageLabel } : null,
          ]}
          title={course.title}
          hideTitle={coverOnly}
          rating={rating}
          reviewsCount={course.reviewsCount ?? reviews.length}
          teacherName={teacherName}
          teacherSlug={course.teacher?.slug}
          teacherVerified={course.teacher?.isVerified || course.teacherIsVerified}
          onRatingPress={() =>
            scrollRef.current?.scrollTo({ y: reviewsY.current - 12, animated: true })
          }
        />

        {course.isEnrolled ? (
          <View className="mx-5 mt-3 rounded-xl bg-lavender-tint dark:bg-lavender-night px-4 py-3 flex-row items-center">
            <Feather name="check-circle" size={18} color={kind.fg} />
            <Text className="ml-2 flex-1 text-sm font-bold" style={{ color: kind.fg }}>
              You are enrolled. Pick up where you left off.
            </Text>
          </View>
        ) : previewLessons.length > 0 ? (
          <TouchableOpacity
            onPress={() => openLesson(previewLessons[0])}
            className="mx-5 mt-3 rounded-xl border border-lavender-blob dark:border-night-line bg-lavender-tint dark:bg-lavender-night px-4 py-3 flex-row items-center"
          >
            <Feather name="eye" size={20} color={kind.fg} />
            <View className="ml-3 flex-1">
              <Text className="text-sm font-extrabold" style={{ color: kind.fg }}>
                Watch {previewLessons.length} free preview{" "}
                {previewLessons.length === 1 ? "lesson" : "lessons"}
              </Text>
              <Text numberOfLines={1} className="text-xs text-ink dark:text-night-soft mt-0.5">
                Starts with: {previewLessons[0].title}
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={kind.fg} />
          </TouchableOpacity>
        ) : null}

        {course.isEnrolled && !isFree && (
          <AccessUntil
            access={accessPlans}
            onExtend={buyPlan}
            pending={addingToCart}
            className="mx-5 mt-3"
          />
        )}

        {!course.isEnrolled && !isFree && (
          <AccessPlanPicker access={accessPlans} className="mx-5 mt-4" />
        )}

        <View className="px-5 mt-6 mb-9">
          <GlanceGrid
            tint={KindTint.course}
            items={[
              { icon: "layers", value: sections.length ? String(sections.length) : "", label: "Sections" },
              { icon: "list", value: allLessons.length ? String(allLessons.length) : "", label: "Lessons" },
              { icon: "play-circle", value: videoCount ? String(videoCount) : "", label: "Video lessons" },
              { icon: "file-text", value: docCount ? String(docCount) : "", label: "Notes and readings" },
              { icon: "clock", value: totalMinutes ? formatMinutes(totalMinutes) : "", label: "Total length" },
              { icon: "unlock", value: previewLessons.length ? String(previewLessons.length) : "", label: "Free previews" },
            ]}
          />
        </View>

        {sections.length > 0 && (
          <DetailSection
            title="Course content"
            subtitle={`${sections.length} sections · ${allLessons.length} lessons${totalMinutes ? ` · ${formatMinutes(totalMinutes)}` : ""}`}
          >
            {visibleSections.map((section, sectionIdx) => {
              const open = expandedModules.includes(sectionIdx);
              const lessons = section.lessons || [];
              return (
                <View
                  key={section.id ?? sectionIdx}
                  className="mb-2.5 bg-paper dark:bg-night-raised border border-line dark:border-night-line rounded-2xl overflow-hidden"
                >
                  <TouchableOpacity
                    onPress={() => toggleModule(sectionIdx)}
                    className="px-4 py-3.5 flex-row items-center"
                  >
                    <View className="flex-1 mr-2">
                      <Text className="text-xs font-bold text-ink-soft dark:text-night-soft">
                        Section {sectionIdx + 1}
                      </Text>
                      <Text className="text-[15px] font-extrabold text-ink dark:text-white mt-0.5">
                        {section.title}
                      </Text>
                      <Text className="text-xs text-ink-soft dark:text-night-soft mt-1">
                        {lessons.length
                          ? `${lessons.length} ${lessons.length === 1 ? "lesson" : "lessons"}`
                          : "Lessons coming soon"}
                      </Text>
                    </View>
                    <Feather name={open ? "chevron-up" : "chevron-down"} size={20} color="#3A9590" />
                  </TouchableOpacity>

                  {open && lessons.length > 0 && (
                    <View className="px-4 pb-2">
                      {lessons.map((lesson) => (
                        <TouchableOpacity
                          key={lesson.id}
                          disabled={!lesson.isPreview}
                          onPress={() => openLesson(lesson)}
                          className="flex-row items-center py-3 border-t border-line dark:border-night-line"
                        >
                          <View
                            className="w-8 h-8 rounded-full items-center justify-center mr-3"
                            style={{ backgroundColor: kind.bg }}
                          >
                            <Feather name={LESSON_ICON[lesson.contentType] ?? "file"} size={15} color={kind.fg} />
                          </View>
                          <View className="flex-1 mr-2">
                            <Text className="text-sm font-bold text-ink dark:text-white">
                              {lesson.title}
                            </Text>
                            {lesson.durationMinutes ? (
                              <Text className="text-xs text-ink-soft dark:text-night-soft mt-0.5">
                                {lesson.durationMinutes} min
                              </Text>
                            ) : null}
                          </View>
                          {lesson.isPreview ? (
                            <View className="px-2.5 py-1 rounded-full" style={{ backgroundColor: kind.bg }}>
                              <Text className="text-xs font-extrabold" style={{ color: kind.fg }}>
                                Preview
                              </Text>
                            </View>
                          ) : (
                            <Feather name="lock" size={14} color={colorScheme === "dark" ? "#A9B0C2" : "#7C8396"} />
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
            {sections.length > SECTIONS_PREVIEW && (
              <TouchableOpacity
                onPress={() => setShowAllSections((v) => !v)}
                className="mt-1 h-11 rounded-xl border border-line dark:border-night-line items-center justify-center"
              >
                <Text className="text-sm font-bold text-ink dark:text-white">
                  {showAllSections ? "Show fewer sections" : `Show all ${sections.length} sections`}
                </Text>
              </TouchableOpacity>
            )}
          </DetailSection>
        )}

        {course.description ? (
          <DetailSection title="About this course">
            <ExpandableRichText content={course.description} />
          </DetailSection>
        ) : null}

        <View onLayout={(e) => (reviewsY.current = e.nativeEvent.layout.y)}>
          <ReviewsSection
            reviews={reviews}
            rating={rating}
            total={course.reviewsCount ?? reviews.length}
            target={{ courseId: course.id }}
            itemTitle={course.title}
            teacherName={teacherName}
            canReview={!!user && course.isEnrolled}
            eligibilityHint="Students enrolled in this course can review it."
            onSubmitted={() => fetchCourseDetails(true)}
          />
        </View>

        <DetailSection title="How it works">
          <HowItWorks
            tint={KindTint.course}
            steps={[
              {
                icon: "shopping-bag",
                title: isFree ? "Enroll for free" : timeLimited ? "Pick a period and buy" : "Buy once",
                body: isFree
                  ? "Sign in and enroll. Every lesson unlocks right away."
                  : timeLimited
                    ? "Choose how long you want access, then pay. Preview lessons are free to watch first."
                    : "Add it to your cart and pay. Preview lessons are free to watch first.",
              },
              {
                icon: "play-circle",
                title: "Learn at your pace",
                body: "Watch videos and read notes in the app. Lessons you finish are marked so you know where you are.",
              },
              {
                icon: "message-square",
                title: "Share how it went",
                body: "Rate the course once you are enrolled so other students can choose well.",
              },
            ]}
          />
        </DetailSection>

        {!course.isEnrolled && (
          <View className="px-5">
            <BundleCrossSell itemType="course" itemId={course.id} teacherId={course.teacherId} />
          </View>
        )}

        <DetailSection title="Your educator">
          <TeacherCard
            name={teacherName}
            slug={course.teacher?.slug}
            avatarUrl={course.teacher?.profilePicture}
            verified={course.teacher?.isVerified || course.teacherIsVerified}
            academyName={course.teacher?.academyName || course.teacherAcademyName}
            bio={course.teacher?.bio || course.teacherBio}
          />
        </DetailSection>

        <RelatedRail title="Students also looked at" items={related} kind="course" />

        <DisclaimerNote text={course.disclaimer} />

        <View className="h-6" />
      </ScrollView>

      <PriceBar
        price={payPrice}
        listPrice={listPrice}
        note={course.isEnrolled ? "Already enrolled" : allLessons.length ? `${allLessons.length} lessons` : null}
      >
        <TouchableOpacity
          onPress={onCta}
          disabled={enrolling || addingToCart}
          className={`${isFree || course.isEnrolled ? "bg-mint" : "bg-primary-deep"} h-12 px-6 min-w-[150px] rounded-xl items-center justify-center disabled:opacity-60`}
        >
          {enrolling || addingToCart ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white text-base font-extrabold">{ctaLabel}</Text>
          )}
        </TouchableOpacity>
      </PriceBar>
      <BottomTabs />

      <Modal
        visible={enrollResult.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setEnrollResult((prev) => ({ ...prev, visible: false }))}
      >
        <View className="flex-1 bg-black/50 items-center justify-center px-6">
          <View className="bg-white dark:bg-night-raised rounded-xl p-8 w-full max-w-sm items-center shadow-2xl">
            {enrollResult.success ? (
              <>
                <View className="w-16 h-16 rounded-full bg-mint-tint dark:bg-mint-night items-center justify-center mb-5">
                  <Feather name="check-circle" size={32} color="#1E6B4F" />
                </View>
                <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
                  You are enrolled
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center text-sm leading-5 mb-6">
                  Every lesson in this course is now open to you.
                </Text>
                <TouchableOpacity
                  className="bg-mint w-full h-14 rounded-xl items-center justify-center mb-3"
                  onPress={() => {
                    setEnrollResult((prev) => ({ ...prev, visible: false }));
                    router.push({ pathname: "/user/courses/[id]", params: { id: String(course.id) } });
                  }}
                >
                  <Text className="text-white font-extrabold text-base">Start learning</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  className="w-full h-12 rounded-xl items-center justify-center"
                  onPress={() => setEnrollResult((prev) => ({ ...prev, visible: false }))}
                >
                  <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                    Continue browsing
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View className="w-16 h-16 rounded-full bg-rose-tint dark:bg-rose-night items-center justify-center mb-5">
                  <Feather name="alert-circle" size={32} color="#9B3559" />
                </View>
                <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
                  That did not work
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center text-sm leading-5 mb-6">
                  {enrollResult.message}
                </Text>
                <TouchableOpacity
                  className="bg-primary-deep w-full h-14 rounded-xl items-center justify-center"
                  onPress={() => setEnrollResult((prev) => ({ ...prev, visible: false }))}
                >
                  <Text className="text-white font-extrabold text-base">OK</Text>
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
        <InsetSafeAreaView className="flex-1 bg-black">
          <View className="flex-row items-center justify-between px-4 py-3 bg-ink border-b border-night-line">
            <Text className="text-white font-bold text-base flex-1 mr-3" numberOfLines={1}>
              {selectedLesson?.title}
            </Text>
            <TouchableOpacity onPress={closeLesson} accessibilityLabel="Close preview">
              <Feather name="x" size={22} color="#A9B0C2" />
            </TouchableOpacity>
          </View>

          {selectedLesson?.contentType === "pdf" && selectedLesson.contentUrl ? (
            <DocumentViewer
              key={selectedLesson.contentUrl}
              source={{ kind: "pdfUrl", url: selectedLesson.contentUrl }}
            />
          ) : selectedLesson?.contentType === "pdf" ? (
            <LessonPdfPages
              key={selectedLesson.id}
              courseId={course.id}
              lessonId={selectedLesson.id}
            />
          ) : selectedLesson?.contentType === "video" && selectedLesson.contentUrl ? (
            <WebView
              source={{
                html: isYouTubeUrl(selectedLesson.contentUrl)
                  ? getYouTubePlayerHTML(getYouTubeEmbedUrl(selectedLesson.contentUrl))
                  : getVideoPlayerHTML(selectedLesson.contentUrl),
                baseUrl: "https://testkart.in",
              }}
              style={{ flex: 1, backgroundColor: "#000" }}
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              originWhitelist={["*"]}
            />
          ) : selectedLesson?.contentType === "text" && selectedLesson.textContent ? (
            <ScrollView className="flex-1 bg-paper dark:bg-night px-6 py-5">
              <Text className="text-ink-soft dark:text-night-soft text-base leading-7">
                {selectedLesson.textContent}
              </Text>
            </ScrollView>
          ) : (
            <View className="flex-1 items-center justify-center">
              <Feather name="alert-circle" size={32} color="#A9B0C2" />
              <Text className="text-night-soft mt-3 text-sm">No preview available</Text>
            </View>
          )}
        </InsetSafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

export default CourseDetails;
