import { KindTint, tintColors } from "@/constants/theme";
import BottomTabs from "@/components/BottomTabs";
import DetailHeader from "@/components/DetailHeader";
import BundleCrossSell from "@/components/BundleCrossSell";
import LeaderboardCta from "@/components/leaderboard/LeaderboardCta";
import CheckList from "@/components/detail/CheckList";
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
import ReviewsSection, { type ReviewItem } from "@/components/detail/ReviewsSection";
import TeacherCard from "@/components/detail/TeacherCard";
import { useAuth } from "@/context/AuthContext";
import { useEnrollmentContext } from "@/context/EnrollmentContext";
import { useAddToCart } from "@/hooks/useAddToCart";
import { useBuildShareUrl } from "@/hooks/useBuildShareUrl";
import { useNow } from "@/hooks/useNow";
import { formatOpensDate, isScheduledAhead } from "@/utils/testSchedule";
import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { clientHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const ITEMS_PREVIEW = 5;

interface Subject {
  id: number;
  subjectName: string;
  actualQuestionCount: number;
}

interface TestItem {
  id: number;
  title: string;
  description: string | null;
  durationMinutes: number;
  totalQuestions: number;
  isFree: boolean;
  orderIndex: number;
  createdAt: string;
  scheduledDate: string | null;
  subjects: Subject[];
}

interface Package {
  id: number;
  title: string;
  description: string;
  subject: string;
  price: number;
  discountPrice: number;
  examName: string;
  examSlug: string;
  slug: string;
  teacherName: string;
  teacherAvatarUrl: string;
  teacherId: number;
  teacherSlug: string;
  teacherBio: string;
  teacherAcademyName: string | null;
  rating: number;
  studentsEnrolled: number;
  reviewsCount: number;
  totalTests: number;
  freeTestsCount: number;
  thumbnailUrl: string;
  isEnrolled: boolean;
  language: string;
  languages?: string[];
  teacherIsVerified: boolean;
  whatYouLearn: string[];
  requirements: string[];
  longDescription: string;
  disclaimer: string | null;
  isExpired?: boolean;
  canViewLeaderboard?: boolean;
}

interface PackageResponse {
  package: Package;
  items: TestItem[];
}

interface ApiReview {
  id: number;
  rating: number;
  reviewText: string | null;
  createdAt: string | null;
  teacherReply: string | null;
  reviewerName: string;
  reviewerAvatarUrl: string | null;
  testItemTitle: string | null;
}

interface FreeEnrollResponse {
  json: {
    error?: string;
    message?: string;
    orderId?: number;
  };
}

const formatMinutes = (total: number) => {
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

const TestDetails = () => {
  const { slug } = useLocalSearchParams();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const kind = tintColors(KindTint.test, colorScheme);
  const { user, token } = useAuth();
  const { enrolledTestIds, markTestEnrolled } = useEnrollmentContext();

  const [test, setTest] = useState<Package | null>(null);
  const [items, setItems] = useState<TestItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedItems, setExpandedItems] = useState<number[]>([]);
  const [showAllItems, setShowAllItems] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollResult, setEnrollResult] = useState<{
    visible: boolean;
    success: boolean;
    orderId?: number;
    message?: string;
  }>({ visible: false, success: false });
  const { addToCart, adding: addingToCart } = useAddToCart();
  const accessPlans = useItemAccessPlans("mock_test", test?.id);
  const buildShareUrl = useBuildShareUrl();
  const now = useNow(60000);
  const scrollRef = useRef<ScrollView>(null);
  const reviewsY = useRef(0);

  const loadReviews = useCallback(async (mockTestId: number) => {
    try {
      const res = await fetch(`${BASE_URL}/_api/reviews/list?mockTestId=${mockTestId}`);
      const data = await res.json();
      const payload = data.json || data;
      const list: ApiReview[] = payload.reviews || [];
      setReviews(
        list.map((r) => ({
          id: r.id,
          rating: Number(r.rating),
          reviewText: r.reviewText,
          reviewerName: r.reviewerName,
          reviewerAvatarUrl: r.reviewerAvatarUrl,
          createdAt: r.createdAt,
          teacherReply: r.teacherReply,
          context: r.testItemTitle,
        })),
      );
    } catch (error) {
      console.error("Error fetching test reviews:", error);
    }
  }, []);

  const fetchTestDetails = useCallback(
    async (quiet = false) => {
      try {
        if (!quiet) setLoading(true);
        const response = await fetch(`${BASE_URL}/_api/tests/details?slug=${slug}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await response.json();
        const payload: PackageResponse = data.json || data;
        setTest(payload.package);
        setItems(payload.items && payload.items.length > 0 ? payload.items : []);
        if (payload.package?.id) loadReviews(payload.package.id);
      } catch (error: any) {
        console.error("Error fetching test details:", error);
      } finally {
        setLoading(false);
      }
    },
    [slug, token, loadReviews],
  );

  useEffect(() => {
    if (slug) fetchTestDetails();
  }, [slug, fetchTestDetails]);

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out this test series: ${test?.title}\n${buildShareUrl(`${BASE_URL}/mock-test/${test?.slug}`)}`,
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
      const res = await fetch(`${BASE_URL}/_api/tests/enroll-free`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...clientHeaders(),
        },
        body: JSON.stringify({ json: { mockTestId: test?.id } }),
      });
      const data: FreeEnrollResponse = await res.json();
      if (data.json?.orderId) {
        setTest((prev) => (prev ? { ...prev, isEnrolled: true } : prev));
        if (test?.id) markTestEnrolled(test.id);
        setEnrollResult({ visible: true, success: true, orderId: data.json.orderId });
      } else {
        setEnrollResult({
          visible: true,
          success: false,
          message:
            data.json?.message || data.json?.error || "Failed to enroll. Please try again.",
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

  const toggleItem = (index: number) => {
    setExpandedItems((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    );
  };

  const startFreeItem = (item: TestItem) => {
    if (!user || !token) {
      router.push("/login");
      return;
    }
    router.push({
      pathname: "/user/portal/[slug]",
      params: {
        slug: String(item.id),
        title: item.title,
        duration: String(item.durationMinutes),
        questions: String(item.totalQuestions),
      },
    });
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </SafeAreaView>
    );
  }

  if (!test) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night items-center justify-center p-6">
        <Text className="w-full text-xl font-bold text-ink dark:text-white mb-4 text-center">
          Test not found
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

  const basePrice = test.discountPrice ?? test.price;
  const isFree = basePrice === 0;
  const plan = accessPlans.multiple ? accessPlans.plan : null;
  const actualPrice = plan ? accessPlanPrice(plan) : basePrice;
  const isEnrolled = test.isEnrolled || enrolledTestIds.has(test.id);
  const hasDiscount = plan
    ? accessPlanDiscount(plan) !== null
    : typeof test.discountPrice === "number" && test.discountPrice < test.price;
  const listPrice = plan ? plan.price : test.price;

  const buyPlan = async (planId: number | null | undefined) => {
    const result = await addToCart(test.id, "test", planId);
    if (result.success) {
      router.push("/user/cart");
    } else {
      setEnrollResult({ visible: true, success: false, message: result.message });
    }
  };

  const totalQuestions = items.reduce((sum, t) => sum + t.totalQuestions, 0);
  const totalDuration = items.reduce((sum, t) => sum + t.durationMinutes, 0);
  const languageLabel =
    test.languages && test.languages.length > 0
      ? test.languages.join(", ")
      : test.language?.trim() || "English";
  const freeItems = items.filter((i) => i.isFree);
  const scheduledCount = items.filter((i) => isScheduledAhead(i.scheduledDate, now)).length;
  const visibleItems = showAllItems ? items : items.slice(0, ITEMS_PREVIEW);
  const firstOpenFree = freeItems.find((i) => !isScheduledAhead(i.scheduledDate, now));

  const ctaLabel = isFree
    ? !user || !token
      ? "Login to start"
      : isEnrolled
        ? "Go to my tests"
        : "Enroll free"
    : isEnrolled
      ? "Go to my tests"
      : "Buy now";

  const onCta = isEnrolled
    ? () => router.push({ pathname: "/user/tests/[slug]", params: { slug: test.slug } })
    : isFree
      ? !user || !token
        ? () => router.push("/login")
        : handleFreeEnroll
      : () => buyPlan(accessPlans.planId);

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top"]}>
      <DetailHeader title="Mock test series" onShare={handleShare} />
      <ScrollView ref={scrollRef} className="flex-1" showsVerticalScrollIndicator={false}>
        <DetailHero
          tint={KindTint.test}
          kindLabel="Mock test series"
          chips={[
            test.examName ? { icon: "award", label: test.examName } : null,
            { icon: "globe", label: languageLabel },
            test.freeTestsCount > 0
              ? { icon: "gift", label: `${test.freeTestsCount} free` }
              : null,
          ]}
          title={test.title}
          summary={test.description}
          imageUrl={test.thumbnailUrl}
          coverKind="test"
          coverSeed={test.id}
          coverStat={test.totalTests ? `${test.totalTests} ${test.totalTests === 1 ? "test" : "tests"}` : null}
          rating={test.rating}
          reviewsCount={test.reviewsCount}
          learners={test.studentsEnrolled}
          learnersLabel="enrolled"
          teacherName={test.teacherName}
          teacherSlug={test.teacherSlug}
          teacherVerified={test.teacherIsVerified}
          onRatingPress={() =>
            scrollRef.current?.scrollTo({ y: reviewsY.current - 12, animated: true })
          }
        />

        {isEnrolled && (
          <View className="mx-5 mt-3 rounded-xl bg-mint-tint dark:bg-mint-night px-4 py-3 flex-row items-center">
            <Feather name="check-circle" size={18} color={kind.fg} />
            <Text className="ml-2 flex-1 text-sm font-bold" style={{ color: kind.fg }}>
              You are enrolled. Your tests are in My tests.
            </Text>
          </View>
        )}

        {isEnrolled && !isFree && (
          <AccessUntil
            access={accessPlans}
            onExtend={buyPlan}
            pending={addingToCart}
            className="mx-5 mt-3"
          />
        )}

        {!isEnrolled && !isFree && <AccessPlanPicker access={accessPlans} className="mx-5 mt-4" />}

        {!isEnrolled && !isFree && firstOpenFree && (
          <TouchableOpacity
            onPress={() => startFreeItem(firstOpenFree)}
            className="mx-5 mt-3 rounded-xl border border-mint-blob dark:border-night-line bg-mint-tint dark:bg-mint-night px-4 py-3 flex-row items-center"
          >
            <Feather name="play-circle" size={20} color={kind.fg} />
            <View className="ml-3 flex-1">
              <Text className="text-sm font-extrabold" style={{ color: kind.fg }}>
                Try a free test first
              </Text>
              <Text numberOfLines={1} className="text-xs text-ink dark:text-night-soft mt-0.5">
                {firstOpenFree.title}
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={kind.fg} />
          </TouchableOpacity>
        )}

        <View className="px-5 mt-6 mb-9">
          <GlanceGrid
            tint={KindTint.test}
            items={[
              { icon: "layers", value: String(test.totalTests || items.length), label: "Tests" },
              {
                icon: "help-circle",
                value: totalQuestions ? totalQuestions.toLocaleString("en-IN") : "",
                label: "Questions",
              },
              {
                icon: "clock",
                value: totalDuration ? formatMinutes(totalDuration) : "",
                label: "Total practice time",
              },
              {
                icon: "gift",
                value: test.freeTestsCount > 0 ? String(test.freeTestsCount) : "",
                label: "Free tests",
              },
            ]}
          />
        </View>

        {items.length > 0 && (
          <DetailSection
            title="Tests in this series"
            subtitle={`${items.length} tests${totalQuestions ? ` · ${totalQuestions.toLocaleString("en-IN")} questions` : ""}${scheduledCount ? ` · ${scheduledCount} opening soon` : ""}`}
          >
            <View className="rounded-2xl border border-line dark:border-night-line overflow-hidden">
              {visibleItems.map((item, idx) => {
                const isScheduled = isScheduledAhead(item.scheduledDate, now);
                const opensLabel =
                  isScheduled && item.scheduledDate
                    ? `Opens ${formatOpensDate(item.scheduledDate)}`
                    : null;
                const open = expandedItems.includes(idx);
                return (
                  <View
                    key={item.id}
                    className={`bg-paper dark:bg-night-raised ${idx !== visibleItems.length - 1 ? "border-b border-line dark:border-night-line" : ""}`}
                  >
                    <TouchableOpacity
                      onPress={() => toggleItem(idx)}
                      className="px-4 py-4 flex-row items-center"
                    >
                      <View
                        className="w-8 h-8 rounded-full items-center justify-center mr-3"
                        style={{ backgroundColor: kind.bg }}
                      >
                        <Text className="text-xs font-extrabold" style={{ color: kind.fg }}>
                          {idx + 1}
                        </Text>
                      </View>
                      <View className="flex-1 mr-2">
                        <Text className="text-[15px] font-bold text-ink dark:text-white">
                          {item.title}
                        </Text>
                        <View className="flex-row items-center flex-wrap mt-1">
                          {!isScheduled && (
                            <Text className="text-xs text-ink-soft dark:text-night-soft mr-3">
                              {item.totalQuestions} questions
                            </Text>
                          )}
                          {(!isScheduled || item.durationMinutes > 0) && (
                            <Text className="text-xs text-ink-soft dark:text-night-soft mr-3">
                              {item.durationMinutes} min
                            </Text>
                          )}
                          {opensLabel && (
                            <Text className="text-xs font-bold text-primary-deep dark:text-primary-light mr-3">
                              {opensLabel}
                            </Text>
                          )}
                          {item.isFree && (
                            <View className="bg-mint-tint dark:bg-mint-night px-2 py-0.5 rounded">
                              <Text className="text-[11px] font-extrabold" style={{ color: kind.fg }}>
                                FREE
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                      <Feather
                        name={open ? "chevron-up" : "chevron-down"}
                        size={18}
                        color="#3A9590"
                      />
                    </TouchableOpacity>

                    {open && (
                      <View className="px-4 pb-4 ml-11">
                        {item.subjects.length > 0 ? (
                          item.subjects.map((subject) => (
                            <View key={subject.id} className="flex-row items-center py-1.5">
                              <Feather name="book-open" size={12} color={kind.fg} />
                              <Text className="ml-2 flex-1 text-sm text-ink dark:text-night-soft">
                                {subject.subjectName}
                              </Text>
                              {!isScheduled && (
                                <Text className="text-xs text-ink-soft dark:text-night-soft">
                                  {subject.actualQuestionCount} Qs
                                </Text>
                              )}
                            </View>
                          ))
                        ) : (
                          <Text className="text-sm text-ink-soft dark:text-night-soft">
                            {isScheduled
                              ? "Questions are added before this test opens."
                              : "Covers the full syllabus for this paper."}
                          </Text>
                        )}

                        {item.isFree && !opensLabel && (
                          <TouchableOpacity
                            onPress={() => startFreeItem(item)}
                            className="mt-3 bg-mint h-11 rounded-xl flex-row items-center justify-center"
                          >
                            <Feather name="play" size={16} color="white" />
                            <Text className="text-white font-bold text-sm ml-2">
                              Take this free test
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
            {items.length > ITEMS_PREVIEW && (
              <TouchableOpacity
                onPress={() => setShowAllItems((v) => !v)}
                className="mt-3 h-11 rounded-xl border border-line dark:border-night-line items-center justify-center"
              >
                <Text className="text-sm font-bold text-ink dark:text-white">
                  {showAllItems ? "Show fewer tests" : `Show all ${items.length} tests`}
                </Text>
              </TouchableOpacity>
            )}
          </DetailSection>
        )}

        {test.whatYouLearn?.length > 0 && (
          <DetailSection title="What you will get">
            <CheckList items={test.whatYouLearn} />
          </DetailSection>
        )}

        {test.requirements?.length > 0 && (
          <DetailSection title="Before you start">
            <CheckList items={test.requirements} variant="dot" />
          </DetailSection>
        )}

        {test.longDescription ? (
          <DetailSection title="About this test series">
            <ExpandableRichText content={test.longDescription} />
          </DetailSection>
        ) : null}

        <DetailSection title="Leaderboard">
          <LeaderboardCta
            seriesId={test.id}
            signedIn={!!user && !!token}
            canViewLeaderboard={!!test.canViewLeaderboard || isEnrolled}
            canEnrol={!test.isExpired}
            onEnrol={onCta}
          />
        </DetailSection>

        <View onLayout={(e) => (reviewsY.current = e.nativeEvent.layout.y)}>
          <ReviewsSection
            reviews={reviews}
            rating={test.rating ? Number(test.rating) : null}
            total={test.reviewsCount || 0}
            target={{ mockTestId: test.id }}
            itemTitle={test.title}
            teacherName={test.teacherName}
            canReview={!!user && isEnrolled}
            eligibilityHint="Students who enroll can review once they finish a test."
            onSubmitted={() => fetchTestDetails(true)}
          />
        </View>

        <DetailSection title="How it works">
          <HowItWorks
            tint={KindTint.test}
            steps={[
              {
                icon: "shopping-bag",
                title: isFree ? "Enroll for free" : "Buy once",
                body: isFree
                  ? "Sign in and enroll. Every test unlocks right away."
                  : "Add it to your cart and pay. Free tests can be taken before you buy.",
              },
              {
                icon: "edit-3",
                title: "Take tests on the app or website",
                body: "Your tests sit in My tests. Pause a mock test and resume it later on either device.",
              },
              {
                icon: "bar-chart-2",
                title: "See your score and answers",
                body: "Results show your score, the correct answers and explanations once you submit.",
              },
            ]}
          />
        </DetailSection>

        {!isEnrolled && (
          <View className="px-5">
            <BundleCrossSell itemType="test" itemId={test.id} teacherId={test.teacherId} />
          </View>
        )}

        <DetailSection title="Your educator">
          <TeacherCard
            name={test.teacherName || "Educator"}
            slug={test.teacherSlug}
            avatarUrl={test.teacherAvatarUrl}
            verified={test.teacherIsVerified}
            academyName={test.teacherAcademyName}
            bio={test.teacherBio}
          />
        </DetailSection>

        <DisclaimerNote text={test.disclaimer} />

        <View className="h-6" />
      </ScrollView>

      <PriceBar
        price={actualPrice}
        listPrice={hasDiscount ? listPrice : null}
        note={isEnrolled ? "Already enrolled" : `${test.totalTests || items.length} tests included`}
      >
        <TouchableOpacity
          onPress={onCta}
          disabled={addingToCart || enrolling}
          className={`${isFree || isEnrolled ? "bg-mint" : "bg-primary-deep"} h-12 px-6 min-w-[150px] rounded-xl items-center justify-center disabled:opacity-60`}
        >
          {addingToCart || enrolling ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white text-base font-extrabold">{ctaLabel}</Text>
          )}
        </TouchableOpacity>
      </PriceBar>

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
                  <Feather name="check-circle" size={32} color={kind.fg} />
                </View>
                <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
                  You are enrolled
                </Text>
                <Text className="text-ink-soft dark:text-night-soft font-bold text-sm mb-1">
                  Order ID #{enrollResult.orderId}
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center text-sm leading-5 mb-6">
                  Your test series is now in My tests.
                </Text>
                <TouchableOpacity
                  className="bg-mint w-full h-14 rounded-xl items-center justify-center mb-3"
                  onPress={() => {
                    setEnrollResult((prev) => ({ ...prev, visible: false }));
                    router.push({ pathname: "/user/tests/[slug]", params: { slug: test.slug } });
                  }}
                >
                  <Text className="text-white font-extrabold text-base">Start practising</Text>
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
      <BottomTabs />
    </SafeAreaView>
  );
};

export default TestDetails;
