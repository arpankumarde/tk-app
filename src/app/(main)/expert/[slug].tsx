import type { TeacherOfferings } from "@/types/live";
import {
  ORG_TYPE_LABELS,
  type FollowResult,
  type TeacherOrganization,
  type TeacherPost,
  type TeacherPostsResponse,
} from "@/types/organisation";
import { followTeacher, socialRequest } from "@/components/teacher/api";
import FollowButton from "@/components/teacher/FollowButton";
import PostList from "@/components/teacher/PostList";
import StudentReviews, { type TeacherReviewPage } from "@/components/teacher/StudentReviews";
import { useSocialAction } from "@/components/teacher/useSocialAction";
import { formatRupees, liveGet } from "@/utils/liveApi";
import { KindTint, tintColors, type TintName } from "@/constants/theme";
import Blob from "@/components/Blob";
import type { LiveTest } from "@/app/(main)/live/index";
import BundleCard from "@/components/BundleCard";
import CourseCard from "@/components/CourseCard";
import DetailHeader from "@/components/DetailHeader";
import Stars from "@/components/detail/Stars";
import LiveTestCard from "@/components/LiveTestCard";
import MockTestCard from "@/components/MockTestCard";
import ProductCard from "@/components/ProductCard";
import { useBuildShareUrl } from "@/hooks/useBuildShareUrl";
import { trackStorefrontEvent, useTrackView } from "@/utils/analytics";
import type { BundleListItem } from "@/types/bundle";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import Ionicons from "@react-native-vector-icons/ionicons";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  Share,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

interface Teacher {
  id: number;
  displayName: string;
  avatarUrl: string;
  bio: string;
  websiteUrl: string;
  mobileNumber: string;
  publicEmail: string;
  publicPhone: string;
  socialLinks: {
    twitter: string;
    youtube: string;
    facebook: string;
    linkedin: string;
    instagram: string;
    telegram?: string;
  };
  awardsCertificates: {
    title: string;
    description: string;
  }[];
  languages: string[];
  location: string;
  expertiseAreas: string[];
  responseTime: string;
  tagline: string;
  isVerified: boolean;
  workExperiences: {
    id: number;
    companyName: string;
    position: string;
    startDate: string | null;
    endDate: string | null;
    location: string | null;
    description: string | null;
    isCurrent: boolean;
  }[];
}

interface Test {
  id: number;
  slug: string;
  title: string;
  description: string;
  subject: string | null;
  price: number;
  discountPrice: number | null;
  rating: number | null;
  durationMinutes: number;
  totalQuestions: number;
  thumbnailUrl: string | null;
  totalTests: number;
  freeTestsCount: number;
  creatorName: string;
  studentsEnrolled: number;
  reviewsCount: number;
  examName: string | null;
  language: string | null;
  teacherName: string;
  teacherIsVerified: boolean;
  actualQuestionCount: number;
  isEnrolled: boolean;
  examSlug: string;
  views: number;
}

interface Product {
  id: number;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  category: string;
  price: number;
  discountPrice?: number | null;
  rating: number | null;
  ratingsCount: number;
  totalPurchases: number;
  publishedAt: string;
  language: string;
  views: number;
  teacherName: string;
  teacherAvatar: string;
  teacherSlug: string;
  teacherIsVerified: boolean;
}

interface Data {
  teacher: Teacher;
  courses: any[];
  tests: Test[];
  liveTests: (Partial<LiveTest> & {
    id: number;
    slug: string;
    title: string;
    creatorName?: string;
    studentsEnrolled?: number;
  })[];
  products: Product[];
  bundles?: ProfileBundle[];
  followerCount?: number;
  isFollowing?: boolean;
  organization?: TeacherOrganization | null;
  /** The teacher's own picks, in order; some may no longer be on sale. */
  featured?: { kind: "course" | "test" | "live" | "product" | "bundle"; id: number }[];
  reviewHighlights?: TeacherReviewPage | null;
}

interface ProfileBundle {
  id: number;
  slug: string;
  title: string;
  thumbnailUrl: string | null;
  price: number;
  originalPrice: number;
  itemCount: number;
}

type TabKey = "tests" | "liveTests" | "products" | "courses" | "bundles";
type MainTab = "content" | "posts" | "reviews" | "about";

const MAIN_TAB_LABEL: Record<MainTab, string> = {
  content: "Content",
  posts: "Posts",
  reviews: "Reviews",
  about: "About",
};

const TABS: { key: TabKey; label: string }[] = [
  { key: "tests", label: "Mock Tests" },
  { key: "liveTests", label: "Live Tests" },
  { key: "products", label: "Study Notes" },
  { key: "courses", label: "Courses" },
  { key: "bundles", label: "Bundles" },
];

// Cards render in batches as the student scrolls, so an educator with 85 test
// series does not mount 85 cards at once.
const PAGE = 10;

const TAB_TINT: Record<TabKey, TintName> = {
  tests: KindTint.test,
  liveTests: KindTint.live,
  products: KindTint.note,
  courses: KindTint.course,
  bundles: KindTint.bundle,
};

const TAB_ICON: Record<TabKey, FeatherIconName> = {
  tests: "clipboard",
  liveTests: "radio",
  products: "book-open",
  courses: "play-circle",
  bundles: "package",
};

// Bundles come with teachers/profile. A server from before that field was added
// omits it, so the screen then falls back to bundles/list filtered by the
// teacher, which pages at 10 by default.
const BUNDLE_LIMIT = 50;

const ExpertDetails = () => {
  const { slug, tab } = useLocalSearchParams<{ slug: string; tab?: string }>();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const kindFg = tintColors(KindTint.teacher, colorScheme).fg;

  const [data, setData] = useState<Data | null>(null);
  const [trialFrom, setTrialFrom] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [pickedTab, setActiveTab] = useState<TabKey | null>(
    TABS.some((t) => t.key === tab) ? (tab as TabKey) : null,
  );
  const [mainTab, setMainTab] = useState<MainTab>("content");
  const [batch, setBatch] = useState<{ tab: TabKey | null; n: number }>({ tab: null, n: PAGE });
  const [posts, setPosts] = useState<TeacherPost[]>([]);
  const [postLimit, setPostLimit] = useState(PAGE);
  const [follow, setFollow] = useState<FollowResult | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const { token, requireToken, fail } = useSocialAction(`/expert/${slug}`);
  const [liveTestsCanonicalMap, setLiveTestsCanonicalMap] = useState<
    Record<number, Partial<LiveTest>>
  >({});
  const [now] = useState(() => Date.now());
  const [fetchedBundles, setFetchedBundles] = useState<
    BundleListItem[] | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    // Refetched when the token changes, so isFollowing is right after sign-in.
    const fetchExpertDetails = async () => {
      try {
        const response = await fetch(
          `${BASE_URL}/_api/teachers/profile?teacherSlug=${slug}`,
          token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
        );
        const json = await response.json();
        const payload = json.json || json;
        if (cancelled) return;
        setData(payload);
        setFollow(null);
      } catch (error: any) {
        console.error("Error fetching expert details:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (slug) fetchExpertDetails();
    return () => {
      cancelled = true;
    };
  }, [slug, token]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    socialRequest<TeacherPostsResponse>(
      `teachers/posts?teacherSlug=${encodeURIComponent(String(slug))}`,
      token,
    )
      .then((res) => {
        if (!cancelled) setPosts(res.posts || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug, token]);

  useEffect(() => {
    const ids = (data?.liveTests || []).map((t) => t.id).filter(Boolean);
    if (ids.length === 0) {
      setLiveTestsCanonicalMap({});
      return;
    }

    const fetchCanonicalLiveTests = async () => {
      try {
        const response = await fetch(
          `${BASE_URL}/_api/live-tests/list?status=`,
        );
        const json = await response.json();
        const payload = json.json || json;
        const list: LiveTest[] = payload.tests || [];

        const idSet = new Set(ids);
        const nextMap: Record<number, Partial<LiveTest>> = {};

        list.forEach((item) => {
          if (idSet.has(item.id)) {
            nextMap[item.id] = item;
          }
        });

        setLiveTestsCanonicalMap(nextMap);
      } catch (error) {
        console.error("Error fetching canonical live tests:", error);
        setLiveTestsCanonicalMap({});
      }
    };

    fetchCanonicalLiveTests();
  }, [data?.liveTests]);

  const teacherId = data?.teacher?.id;
  const buildShareUrl = useBuildShareUrl();
  useTrackView("teacher_profile", teacherId);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    liveGet<TeacherOfferings>(
      `mentorship/teacher-offerings?teacherSlug=${encodeURIComponent(String(slug))}`,
    )
      .then((o) => {
        if (cancelled || !o.enabled || !o.prices) return;
        setTrialFrom(Math.min(o.prices.trialShort, o.prices.trialFull));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug]);
  const profileHasBundles = Array.isArray(data?.bundles);

  useEffect(() => {
    if (!teacherId || profileHasBundles) return;
    let cancelled = false;

    const fetchBundles = async () => {
      try {
        const response = await fetch(
          `${BASE_URL}/_api/bundles/list?teacherId=${teacherId}&limit=${BUNDLE_LIMIT}`,
        );
        const json = await response.json();
        const payload = json.json || json;
        if (!cancelled)
          setFetchedBundles(response.ok ? payload.bundles || [] : []);
      } catch (error) {
        console.error("Error fetching expert bundles:", error);
        if (!cancelled) setFetchedBundles([]);
      }
    };

    fetchBundles();
    return () => {
      cancelled = true;
    };
  }, [teacherId, profileHasBundles]);

  const handleShare = async () => {
    try {
      trackStorefrontEvent("share", "teacher_profile", teacherId, null);
      await Share.share({
        message: `Check out ${data?.teacher?.displayName} on Testkart!\n${buildShareUrl(`${BASE_URL}/expert/${slug}`)}`,
      });
    } catch (error: any) {
      console.error(error.message);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </View>
    );
  }

  if (!data?.teacher) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center px-10">
        <Text className="w-full text-xl font-bold text-ink dark:text-white mb-4 text-center">
          Expert profile not found
        </Text>
        <TouchableOpacity
          onPress={() => router.back()}
          className="bg-primary-deep px-8 py-3 rounded-lg"
        >
          <Text className="text-white font-bold">Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { teacher, tests, liveTests, products, courses } = data;

  // The profile's bundle rows carry only what the web card needs; the teacher
  // fields BundleCard shows come from the profile itself.
  const bundles: BundleListItem[] | null = data.bundles
    ? data.bundles.map((bundle) => ({
        ...bundle,
        description: null,
        discountPercentage: null,
        isPublished: true,
        teacherId: teacher.id,
        teacherName: teacher.displayName,
        teacherIsVerified: teacher.isVerified,
        teacherAvatarUrl: teacher.avatarUrl,
      }))
    : fetchedBundles;

  const activeSocialLinks = [
    {
      key: "youtube",
      icon: "logo-youtube",
      url: teacher.socialLinks?.youtube,
      color: "#FF0000",
      bg: "#FFF0F0",
      darkBg: "rgba(255,0,0,0.1)",
    },
    {
      key: "instagram",
      icon: "logo-instagram",
      url: teacher.socialLinks?.instagram,
      color: "#E1306C",
      bg: "#FFF0F5",
      darkBg: "rgba(225,48,108,0.1)",
    },
    {
      key: "facebook",
      icon: "logo-facebook",
      url: teacher.socialLinks?.facebook,
      color: "#1877F2",
      bg: "#F0F5FF",
      darkBg: "rgba(24,119,242,0.1)",
    },
    {
      key: "twitter",
      icon: "logo-twitter",
      url: teacher.socialLinks?.twitter,
      color: "#1DA1F2",
      bg: "#F0FAFF",
      darkBg: "rgba(29,161,242,0.1)",
    },
    {
      key: "linkedin",
      icon: "logo-linkedin",
      url: teacher.socialLinks?.linkedin,
      color: "#0A66C2",
      bg: "#EEF4FF",
      darkBg: "rgba(10,102,194,0.1)",
    },
    {
      key: "telegram",
      icon: "paper-plane",
      url: teacher.socialLinks?.telegram,
      color: "#1C7FB6",
      bg: "#EDF7FD",
      darkBg: "rgba(28,127,182,0.1)",
    },
  ].filter((s) => !!s.url);

  const tabCounts: Record<TabKey, number> = {
    tests: tests?.length || 0,
    liveTests: liveTests?.length || 0,
    products: products?.length || 0,
    courses: courses?.length || 0,
    bundles: bundles?.length || 0,
  };
  const visibleTabs = TABS.filter((t) => tabCounts[t.key] > 0);
  const tabsToShow = visibleTabs.length > 0 ? visibleTabs : TABS;
  const activeTab: TabKey =
    pickedTab && tabsToShow.some((t) => t.key === pickedTab) ? pickedTab : tabsToShow[0].key;
  const limit = batch.tab === activeTab ? batch.n : PAGE;
  const activeTotal = tabCounts[activeTab];
  const showMore = () => setBatch({ tab: activeTab, n: limit + PAGE });
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y < contentSize.height - 900) return;
    if (mainTab === "content" && limit < activeTotal) showMore();
    if (mainTab === "posts" && postLimit < posts.length) setPostLimit(postLimit + PAGE);
  };

  const reviews = data.reviewHighlights?.items?.length ? data.reviewHighlights : null;
  const mainTabs: MainTab[] = [
    "content",
    ...(posts.length > 0 ? (["posts"] as const) : []),
    ...(reviews ? (["reviews"] as const) : []),
    "about",
  ];
  const isFollowing = follow?.isFollowing ?? !!data.isFollowing;

  const toggleFollow = async () => {
    const authToken = requireToken();
    if (!authToken || followBusy) return;
    setFollowBusy(true);
    try {
      setFollow(await followTeacher(authToken, teacher.id, !isFollowing));
    } catch (error) {
      fail(error);
    } finally {
      setFollowBusy(false);
    }
  };

  const rated = [
    ...(tests || []).map((t: any) => ({ r: Number(t.rating) || 0, n: Number(t.reviewsCount) || 0 })),
    ...(products || []).map((p: any) => ({ r: Number(p.rating) || 0, n: Number(p.ratingsCount ?? p.reviewsCount) || 0 })),
    ...(courses || []).map((c: any) => ({ r: Number(c.avgRating ?? c.rating) || 0, n: Number(c.ratingsCount ?? c.reviewsCount) || 0 })),
  ].filter((x) => x.r > 0 && x.n > 0);
  const totalReviews = rated.reduce((sum, x) => sum + x.n, 0);
  const avgRating = totalReviews ? rated.reduce((sum, x) => sum + x.r * x.n, 0) / totalReviews : null;
  const enrollments =
    (tests || []).reduce((sum: number, t: any) => sum + (Number(t.studentsEnrolled) || 0), 0) +
    (products || []).reduce((sum: number, p: any) => sum + (Number(p.totalPurchases) || 0), 0);
  const followers = follow?.followerCount ?? (Number(data.followerCount) || 0);
  const years = Number((teacher as any).yearsOfExperience) || 0;
  const trustBits = [
    enrollments > 0 ? `${enrollments.toLocaleString("en-IN")} enrollments` : null,
    followers > 0 ? `${followers.toLocaleString("en-IN")} followers` : null,
    years > 0 ? `${years}+ years teaching` : null,
  ].filter(Boolean);

  const mapToLiveCardTest = (liveTest: Data["liveTests"][number]): LiveTest => {
    const canonical = liveTestsCanonicalMap[liveTest.id] || {};
    const merged = { ...liveTest, ...canonical };

    const startTime =
      merged.startTime || new Date(now + 60 * 60 * 1000).toISOString();
    const endTime =
      merged.endTime || new Date(now + 2 * 60 * 60 * 1000).toISOString();

    return {
      id: merged.id,
      slug: merged.slug,
      title: merged.title || liveTest.title,
      description: merged.description || "",
      price: merged.price ?? 0,
      startTime,
      endTime,
      registrationDeadline: merged.registrationDeadline || null,
      maxSeats: merged.maxSeats ?? 0,
      enrolledCount: merged.enrolledCount ?? merged.studentsEnrolled ?? 0,
      thumbnailUrl: merged.thumbnailUrl || null,
      hasPrizes: merged.hasPrizes ?? false,
      mockTestId: merged.mockTestId ?? merged.id,
      teacherName:
        merged.teacherName || merged.creatorName || teacher.displayName,
      teacherIsVerified: merged.teacherIsVerified ?? teacher.isVerified,
      durationMinutes: Number(merged.durationMinutes ?? 0),
      language: merged.language || "English",
      examSlug: merged.examSlug || "mock-test",
      actualQuestionCount: String(merged.actualQuestionCount ?? 0),
      subjects:
        merged.subjects ||
        (merged.examSlug ? merged.examSlug.replace(/-/g, " ") : "General"),
      status: merged.status || "upcoming",
      isEnrolled: merged.isEnrolled ?? false,
      hasAttempted: merged.hasAttempted ?? false,
      rating: merged.rating ?? null,
      reviewsCount: merged.reviewsCount,
      totalPrizePool: merged.totalPrizePool,
      firstPrize: merged.firstPrize,
      secondPrize: merged.secondPrize,
      thirdPrize: merged.thirdPrize,
    };
  };

  const featuredCards = (data.featured ?? [])
    .map(({ kind, id }) => {
      const key = `${kind}-${id}`;
      if (kind === "test") {
        const test = tests?.find((t) => t.id === id);
        return test ? <MockTestCard key={key} test={test} hideTeacher /> : null;
      }
      if (kind === "live") {
        const live = liveTests?.find((t) => t.id === id);
        return live ? (
          <View key={key} className="px-5">
            <LiveTestCard test={mapToLiveCardTest(live)} colorScheme={colorScheme} />
          </View>
        ) : null;
      }
      const product = kind === "product" && products?.find((p) => p.id === id);
      const course = kind === "course" && courses?.find((c) => c.id === id);
      const bundle = kind === "bundle" && bundles?.find((b) => b.id === id);
      if (!product && !course && !bundle) return null;
      return (
        <View key={key} className="px-5">
          {product ? <ProductCard product={product} hideTeacher /> : null}
          {course ? <CourseCard course={course} hideTeacher /> : null}
          {bundle ? <BundleCard bundle={bundle} hideTeacher /> : null}
        </View>
      );
    })
    .filter(Boolean);

  return (
    <View className="flex-1 bg-paper dark:bg-night">
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <SafeAreaView edges={["top", "left", "right"]} className="flex-1">
        <DetailHeader title="Educator" onShare={handleShare} />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 48 }}
          onScroll={onScroll}
          scrollEventThrottle={250}
        >
          {/* ── Hero Card ─────────────────────────────── */}
          <View className="mx-5 mt-4 bg-white dark:bg-night-raised rounded-xl overflow-hidden border border-line dark:border-night-line shadow-sm">
            {/* Cover strip */}
            <View className="h-20 overflow-hidden" style={{ backgroundColor: tintColors("rose", colorScheme).bg }}>
              {(["butter", "mint", "lavender", "sky"] as const).map((t, i) => (
                <View
                  key={t}
                  style={{ position: "absolute", top: [-18, 22, -10, 30][i], right: [150, 96, 34, -14][i] }}
                >
                  <Blob size={[64, 46, 70, 52][i]} variant={i} color={tintColors(t, colorScheme).blob} />
                </View>
              ))}
            </View>

            <View className="px-5 pb-6">
              {/* Avatar */}
              <View className="-mt-10 mb-4 flex-row items-end justify-between">
                <View className="w-20 h-20 rounded-xl border-4 border-white dark:border-night-line overflow-hidden bg-sand dark:bg-night-line shadow-md">
                  <Image
                    source={{
                      uri:
                        teacher.avatarUrl ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(teacher.displayName)}&size=200&background=1F5C63&color=fff`,
                    }}
                    className="w-full h-full"
                    resizeMode="cover"
                  />
                </View>
                <FollowButton following={isFollowing} busy={followBusy} onPress={toggleFollow} />
              </View>

              {/* Name & verified badge */}
              <View className="flex-row items-center mb-0.5">
                <Text className="text-2xl font-extrabold text-ink dark:text-white mr-2">
                  {teacher.displayName}
                </Text>
                {teacher.isVerified && (
                  <MaterialIcons name="verified" size={20} color="#22C55E" />
                )}
              </View>

              {/* Current Role/Expertise */}
              {teacher.workExperiences?.length > 0 &&
                (() => {
                  const exp = teacher.workExperiences[0];
                  return (
                    <Text className="text-ink-soft dark:text-night-soft text-sm font-semibold mb-1">
                      {exp.position}
                      {!!exp.companyName && ` at ${exp.companyName}`}
                    </Text>
                  );
                })()}

              {!!teacher.tagline && (
                <Text className="text-ink-soft dark:text-night-soft text-sm font-medium mb-3">
                  {teacher.tagline}
                </Text>
              )}

              {data.organization ? (
                <TouchableOpacity
                  onPress={() => router.push(`/organisation/${data.organization!.slug}` as any)}
                  activeOpacity={0.8}
                  accessibilityRole="link"
                  className="flex-row items-center self-start mb-3 px-3 py-2 rounded-lg bg-lavender-tint dark:bg-lavender-night"
                >
                  <Feather name="home" size={14} color={tintColors("lavender", colorScheme).fg} />
                  <Text
                    numberOfLines={1}
                    className="ml-1.5 text-sm font-bold flex-shrink"
                    style={{ color: tintColors("lavender", colorScheme).fg }}
                  >
                    {ORG_TYPE_LABELS[data.organization.orgType] ?? "Organisation"}: {data.organization.name}
                  </Text>
                  <Feather name="chevron-right" size={14} color={tintColors("lavender", colorScheme).fg} />
                </TouchableOpacity>
              ) : null}

              {(avgRating !== null || trustBits.length > 0) && (
                <View className="flex-row items-center flex-wrap mb-3">
                  {avgRating !== null && (
                    <View className="flex-row items-center mr-3">
                      <Text className="text-[15px] font-extrabold text-ink dark:text-white mr-1.5">
                        {avgRating.toFixed(1)}
                      </Text>
                      <Stars rating={avgRating} size={13} />
                      <Text className="text-sm text-ink-soft dark:text-night-soft ml-1.5">
                        ({totalReviews.toLocaleString("en-IN")} {totalReviews === 1 ? "review" : "reviews"})
                      </Text>
                    </View>
                  )}
                  {trustBits.length > 0 && (
                    <Text className="text-sm text-ink-soft dark:text-night-soft">
                      {trustBits.join(" · ")}
                    </Text>
                  )}
                </View>
              )}

              <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                {!!teacher.location && (
                  <View className="flex-row items-center">
                    <Feather name="map-pin" size={13} color="#7C8396" />
                    <Text className="ml-1 text-ink-soft dark:text-night-soft text-xs font-semibold">
                      {teacher.location}
                    </Text>
                  </View>
                )}
                {!!teacher.responseTime && (
                  <View className="flex-row items-center">
                    <Feather name="clock" size={13} color="#7C8396" />
                    <Text className="ml-1 text-ink-soft dark:text-night-soft text-xs font-semibold">
                      Responds in {teacher.responseTime}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          {trialFrom != null && (
            <TouchableOpacity
              onPress={() => router.push(`/tutor/${slug}` as any)}
              activeOpacity={0.85}
              className="mx-5 mt-4 flex-row items-center rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
            >
              <View className="w-10 h-10 rounded-full bg-primary-tint dark:bg-primary-night items-center justify-center">
                <Feather name="video" size={18} color="#3A9590" />
              </View>
              <View className="flex-1 ml-3">
                <Text className="font-extrabold text-ink dark:text-white">
                  1:1 live classes
                </Text>
                <Text className="text-sm font-bold text-mint dark:text-mint-light">
                  Trial from {formatRupees(trialFrom)}
                </Text>
              </View>
              <View className="px-4 h-10 rounded-lg items-center justify-center bg-primary-deep">
                <Text className="text-white font-bold">Book a trial</Text>
              </View>
            </TouchableOpacity>
          )}

          {/* ── Main Tabs ─────────────────────────────── */}
          <View
            style={{
              marginHorizontal: 20,
              marginTop: 20,
              flexDirection: "row",
              backgroundColor: colorScheme === "dark" ? "#1E2331" : "#F3F4F7",
              borderRadius: 16,
              padding: 4,
            }}
          >
            {mainTabs.map((key) => {
              const isActive = mainTab === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setMainTab(key)}
                  activeOpacity={0.85}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isActive
                      ? colorScheme === "dark"
                        ? "#2F3546"
                        : "#ffffff"
                      : "transparent",
                    shadowColor: isActive ? "#000" : "transparent",
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: isActive ? 0.05 : 0,
                    shadowRadius: isActive ? 1 : 0,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "900",
                      color: isActive
                        ? colorScheme === "dark"
                          ? "#86D0CA"
                          : "#1F5C63"
                        : colorScheme === "dark"
                          ? "#7C8396"
                          : "#4A5063",
                    }}
                  >
                    {MAIN_TAB_LABEL[key]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {mainTab === "posts" && posts.length > 0 && (
            <View className="mx-5 mt-6">
              <PostList posts={posts} returnTo={`/expert/${slug}`} limit={postLimit} />
              {postLimit < posts.length ? (
                <TouchableOpacity
                  onPress={() => setPostLimit(postLimit + PAGE)}
                  activeOpacity={0.85}
                  className="h-12 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised items-center justify-center"
                >
                  <Text className="font-bold text-primary-deep dark:text-primary-light">
                    Show more
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}

          {mainTab === "reviews" && reviews && (
            <StudentReviews key={teacher.id} teacherId={teacher.id} initial={reviews} />
          )}

          {mainTab === "about" && !!teacher.bio && (
            <View className="mx-5 mt-6">
              <Text className="text-xl font-extrabold text-ink dark:text-white mb-3">
                About
              </Text>
              <Text className="text-ink-soft dark:text-night-soft text-sm leading-6">
                {teacher.bio}
              </Text>
            </View>
          )}

          {/* ── Social Links ──────────────────────────── */}
          {mainTab === "about" && activeSocialLinks.length > 0 && (
            <View className="mx-5 mt-6">
              <Text className="text-xl font-extrabold text-ink dark:text-white mb-3">
                Connect
              </Text>
              <View className="flex-row flex-wrap" style={{ gap: 10 }}>
                {activeSocialLinks.map((social) => (
                  <TouchableOpacity
                    key={social.key}
                    onPress={() => Linking.openURL(social.url!)}
                    className="w-12 h-12 rounded-xl items-center justify-center border border-line dark:border-night-line"
                    style={{
                      backgroundColor:
                        colorScheme === "dark" ? social.darkBg : social.bg,
                    }}
                  >
                    <Ionicons
                      name={social.icon as any}
                      size={22}
                      color={social.color}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* ── Expertise Areas ───────────────────────── */}
          {mainTab === "about" && teacher.expertiseAreas?.length > 0 && (
            <View className="mx-5 mt-6">
              <Text className="text-xl font-extrabold text-ink dark:text-white mb-3">
                Expertise
              </Text>
              <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                {teacher.expertiseAreas.map((area, i) => (
                  <View
                    key={i}
                    className="px-4 py-2 rounded-xl bg-rose-tint dark:bg-rose-night border border-line dark:border-night-line"
                  >
                    <Text className="text-rose dark:text-rose-light font-extrabold text-xs uppercase tracking-wider">
                      {area}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ── Languages ─────────────────────────────── */}
          {mainTab === "about" && teacher.languages?.length > 0 && (
            <View className="mx-5 mt-6">
              <Text className="text-xl font-extrabold text-ink dark:text-white mb-3">
                Languages
              </Text>
              <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                {teacher.languages.map((lang, i) => (
                  <View
                    key={i}
                    className="px-4 py-2 rounded-xl bg-sky-tint dark:bg-sky-night border border-line dark:border-night-line"
                  >
                    <Text className="text-sky dark:text-sky-light font-extrabold text-xs uppercase tracking-wider">
                      {lang}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ── Work Experience ───────────────────────── */}
          {mainTab === "about" && teacher.workExperiences?.length > 0 && (
            <View className="mx-5 mt-6">
              <View className="flex-row items-center mb-4">
                <View className="w-8 h-8 rounded-lg bg-rose-tint dark:bg-rose-night items-center justify-center mr-3">
                  <Feather name="briefcase" size={16} color={kindFg} />
                </View>
                <Text className="text-xl font-extrabold text-ink dark:text-white">
                  Work Experience
                </Text>
              </View>

              <View style={{ gap: 12 }}>
                {teacher.workExperiences.map((exp: any, i: number) => {
                  const formatDate = (date: any) => {
                    if (!date) return "";
                    try {
                      const d = new Date(date);
                      if (!isNaN(d.getTime())) {
                        return d.toLocaleDateString("en-US", {
                          month: "short",
                          year: "numeric",
                        });
                      }
                      return date.toString();
                    } catch {
                      return date?.toString() || "";
                    }
                  };

                  const title = exp.position;
                  const org = exp.companyName;
                  const loc = exp.location;
                  const start = formatDate(exp.startDate);
                  const end = exp.endDate ? formatDate(exp.endDate) : "Present";

                  if (!title && !org) return null;

                  return (
                    <View
                      key={i}
                      className="bg-sand dark:bg-night-raised rounded-xl p-5 border border-line dark:border-night-line shadow-sm"
                    >
                      <View className="flex-row justify-between items-start mb-2">
                        <View className="flex-1 mr-2">
                          <Text className="text-base font-extrabold text-ink dark:text-white leading-tight">
                            {title}
                          </Text>
                          <Text className="text-sm font-bold text-ink-soft dark:text-night-soft mt-0.5">
                            {org}
                            {!!loc && ` • ${loc}`}
                          </Text>
                        </View>
                        <View className="px-3 py-1 rounded-md bg-white dark:bg-night-line border border-line dark:border-night-line">
                          <Text className="text-[10px] font-extrabold text-primary-deep dark:text-primary-light uppercase">
                            {start} {start && end ? "–" : ""} {end}
                          </Text>
                        </View>
                      </View>

                      {!!exp.description && (
                        <View className="mt-2 pt-2 border-t border-line/50 dark:border-night-line/50">
                          <Text className="text-sm text-ink-soft dark:text-night-soft leading-5 italic">
                            {exp.description}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* ── Awards & Certificates ─────────────────── */}
          {mainTab === "about" && teacher.awardsCertificates?.length > 0 && (
            <View className="mx-5 mt-6">
              <Text className="text-xl font-extrabold text-ink dark:text-white mb-4">
                Awards & Certificates
              </Text>
              <View style={{ gap: 12 }}>
                {teacher.awardsCertificates.map((award, i) => (
                  <View
                    key={i}
                    className="bg-white dark:bg-night-raised rounded-xl p-5 border border-line dark:border-night-line shadow-sm flex-row items-start"
                  >
                    <View className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-900/20 items-center justify-center mr-4 mt-0.5 shrink-0">
                      <Feather name="award" size={18} color="#f59e0b" />
                    </View>
                    <View className="flex-1">
                      <Text className="text-base font-extrabold text-ink dark:text-white leading-tight">
                        {award.title}
                      </Text>
                      {!!award.description && (
                        <Text className="text-sm text-ink-soft dark:text-night-soft mt-1 leading-5">
                          {award.description}
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ── Content Tabs ──────────────────────────── */}
          {mainTab === "content" && (
            <View className="mt-4">
              {featuredCards.length > 0 ? (
                <View className="mb-4 mt-2">
                  <Text className="px-5 text-lg font-extrabold text-ink dark:text-white">
                    Featured resources
                  </Text>
                  <Text className="px-5 mb-3 mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                    Hand-picked by {teacher.displayName}.
                  </Text>
                  {featuredCards}
                  <Text className="px-5 mt-3 text-lg font-extrabold text-ink dark:text-white">
                    Everything by {teacher.displayName}
                  </Text>
                </View>
              ) : null}
              {tabsToShow.length === 1 ? (
                <Text className="px-5 mb-4 text-lg font-extrabold text-ink dark:text-white">
                  {activeTotal} {TABS.find((t) => t.key === activeTab)?.label}
                </Text>
              ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
                className="mb-5"
              >
                {tabsToShow.map((tab) => {
                  const isActive = activeTab === tab.key;
                  const t = tintColors(TAB_TINT[tab.key], colorScheme);
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      onPress={() => setActiveTab(tab.key)}
                      activeOpacity={0.85}
                      className="w-[104px] rounded-2xl px-3 py-3 border"
                      style={{
                        backgroundColor: isActive ? t.bg : colorScheme === "dark" ? "#1E2331" : "#FFFFFF",
                        borderColor: isActive ? t.fg : colorScheme === "dark" ? "#2F3546" : "#E3E5EB",
                      }}
                    >
                      <View
                        className="w-8 h-8 rounded-full items-center justify-center"
                        style={{ backgroundColor: isActive ? t.blob : t.bg }}
                      >
                        <Feather name={TAB_ICON[tab.key]} size={15} color={t.fg} />
                      </View>
                      <Text
                        className={`mt-2 text-lg font-extrabold leading-none ${isActive ? "" : "text-ink dark:text-white"}`}
                        style={isActive ? { color: t.fg } : undefined}
                      >
                        {tabCounts[tab.key]}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className={`mt-1 text-xs font-bold ${isActive ? "" : "text-ink-soft dark:text-night-soft"}`}
                        style={isActive ? { color: t.fg } : undefined}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              )}

              {/* Tab Content */}
              {activeTab === "tests" && (
                <View>
                  {tests?.length > 0 ? (
                    tests.slice(0, limit).map((test) => (
                      <MockTestCard key={test.id} test={test} hideTeacher />
                    ))
                  ) : (
                    <EmptyState label="No mock tests yet" />
                  )}
                </View>
              )}

              {activeTab === "liveTests" && (
                <View>
                  {liveTests?.length > 0 ? (
                    <View className="px-5">
                      {liveTests.slice(0, limit).map((test) => (
                        <LiveTestCard
                          key={test.id}
                          test={mapToLiveCardTest(test)}
                          colorScheme={colorScheme}
                        />
                      ))}
                    </View>
                  ) : (
                    <EmptyState label="No live tests yet" />
                  )}
                </View>
              )}

              {activeTab === "products" && (
                <View>
                  {products?.length > 0 ? (
                    <View className="px-5">
                      {products.slice(0, limit).map((product) => (
                        <ProductCard key={product.id} product={product} hideTeacher />
                      ))}
                    </View>
                  ) : (
                    <EmptyState label="No study notes yet" />
                  )}
                </View>
              )}

              {activeTab === "courses" && (
                <View className="px-5">
                  {courses?.length > 0 ? (
                    courses.slice(0, limit).map((course) => (
                      <CourseCard key={course.id} course={course} hideTeacher />
                    ))
                  ) : (
                    <EmptyState label="No courses yet" />
                  )}
                </View>
              )}

              {activeTab === "bundles" && (
                <View className="px-5">
                  {bundles === null ? (
                    <View className="py-12 items-center">
                      <ActivityIndicator color="#3A9590" />
                    </View>
                  ) : bundles.length > 0 ? (
                    bundles.slice(0, limit).map((bundle) => (
                      <BundleCard key={bundle.id} bundle={bundle} hideTeacher />
                    ))
                  ) : (
                    <EmptyState label="No bundles yet" />
                  )}
                </View>
              )}

              {limit < activeTotal ? (
                <TouchableOpacity
                  onPress={showMore}
                  activeOpacity={0.85}
                  className="mx-5 mt-1 h-12 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised flex-row items-center justify-center"
                >
                  <Text className="font-bold text-primary-deep dark:text-primary-light">
                    Show more ({activeTotal - limit} left)
                  </Text>
                  <Feather name="chevron-down" size={16} color={colorScheme === "dark" ? "#86D0CA" : "#1F5C63"} style={{ marginLeft: 4 }} />
                </TouchableOpacity>
              ) : null}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

const EmptyState = ({ label }: { label: string }) => (
  <View className="items-center py-12 px-10">
    <View className="w-16 h-16 rounded-xl bg-sand dark:bg-night-raised items-center justify-center mb-4">
      <Feather name="inbox" size={28} color="#7C8396" />
    </View>
    <Text className="text-ink-soft dark:text-night-soft font-bold text-center">
      {label}
    </Text>
  </View>
);

export default ExpertDetails;
