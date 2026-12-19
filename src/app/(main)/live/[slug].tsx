import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import AppModal from "@/components/AppModal";
import { isPaymentAppUrl, openPaymentApp } from "@/utils/upiIntent";
import { HIDE_WEBVIEW_UA_JS } from "@/utils/paymentWebView";
import BlinkingDot from "@/components/BlinkingDot";
import DetailHeader from "@/components/DetailHeader";
import RichText from "@/components/RichText";
import ContentCover from "@/components/card/ContentCover";
import { useAuth } from "@/context/AuthContext";
import { useCartContext } from "@/context/CartContext";
import { usePurchaseDetailsGate } from "@/context/PurchaseDetailsContext";
import { useBuildShareUrl } from "@/hooks/useBuildShareUrl";
import { useCountdown } from "@/hooks/useCountdown";
import { useNow } from "@/hooks/useNow";
import { isAuthErrorBody } from "@/utils/authError";
import { apiErrorMessage } from "@/utils/liveApi";
import { paymentFailureMessage } from "@/utils/paymentFailure";
import { buildPayuForm } from "@/utils/payuForm";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  Share,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { trackBuyClick, trackStorefrontEvent, useTrackView } from "@/utils/analytics";
import { trackingHeaders } from "@/utils/clientHeaders";
import CashfreeCheckout, { type CashfreeOutcome } from "@/components/CashfreeCheckout";
import type { CashfreeSession } from "@/types/live";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

interface SocialLinks {
  twitter: string;
  youtube: string;
  facebook: string;
  linkedin: string;
  instagram: string;
}

interface AwardCertificate {
  title: string;
  description: string;
}

interface TeacherProfile {
  id: number;
  name: string;
  avatarUrl: string | null;
  bio: string;
  websiteUrl: string;
  socialLinks: SocialLinks;
  awardsCertificates: AwardCertificate[];
  publicPhone: string;
  publicEmail: string;
  academyName: string | null;
  slug: string;
}

interface MockTestDetails {
  id: number;
  title: string;
  description: string;
  durationMinutes: number;
  totalQuestions: number;
  subject: string;
  firstTestItemId: number;
}

type PrizeDistributionStatus = "distributed" | "pending" | "none";
type PrizeFundSource = "enrollment" | "sponsor" | "organizer";

interface LiveTest {
  id: number;
  mockTestId: number;
  teacherId: number;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  thumbnailFileId: string | null;
  price: number;
  startTime: string;
  endTime: string;
  registrationDeadline: string | null;
  maxSeats: number;
  enrolledCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  hasPrizes: boolean;
  totalPrizePool: number;
  firstPrize: number;
  secondPrize: number;
  thirdPrize: number;
  prizeDistributionStatus: PrizeDistributionStatus;
  prizeFundSource: PrizeFundSource;
  actualTotalDistributed: string;
  teacherName: string;
  teacherAvatarUrl: string | null;
  teacherBio: string;
  teacherWebsiteUrl: string;
  teacherSocialLinks: SocialLinks;
  teacherAwardsCertificates: AwardCertificate[];
  teacherPublicPhone: string;
  teacherPublicEmail: string;
  teacherAcademyName: string | null;
  teacherIsVerified: boolean;
  mockTestTitle: string;
  mockTestDescription: string;
  mockTestDurationMinutes: number;
  mockTestExamName: string;
  mockTestSlug: string;
  teacherSlug: string;
  examSlug: string;
  slug: string;
  isEnrolled: boolean;
  canEnroll: boolean;
  hasAttempted: boolean;
  language: string | null;
  teacherProfile: TeacherProfile;
  mockTestDetails: MockTestDetails;
}

type CurrentUserStatus = "not_enrolled" | "enrolled" | "attempted";
type TestStatus = "completed" | "upcoming" | "live";

interface LeaderboardEntry {
  rank: number;
  studentName: string;
  score: number;
  timeTaken: number;
}

interface DynamicPrizes {
  firstPrize: number;
  secondPrize: number;
  thirdPrize: number;
  totalPrizePool: number;
  isReduced: boolean;
}

interface LeaderboardData {
  leaderboard: LeaderboardEntry[];
  currentUserRank: number | null;
  currentUserStatus: CurrentUserStatus;
  testStatus: TestStatus;
  dynamicPrizes: DynamicPrizes;
}

const RuleSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <View className="mb-5 bg-sand dark:bg-night-raised/40 rounded-xl p-4 border border-line dark:border-night-line/50">
    <Text className="text-base font-extrabold text-ink dark:text-white mb-3">
      {title}
    </Text>
    {children}
  </View>
);

const InfoRow = ({
  icon,
  label,
  value,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  value: string;
}) => (
  <View className="flex-row items-center mb-2 last:mb-0">
    <Feather name={icon} size={14} color="#4A5063" />
    <Text className="text-ink-soft dark:text-night-soft text-sm ml-2 w-28">
      {label}
    </Text>
    <Text className="text-ink-soft dark:text-night-soft font-bold text-sm flex-1">
      {value}
    </Text>
  </View>
);

const BulletItem = ({
  text,
  children,
}: {
  text?: string;
  children?: React.ReactNode;
}) => (
  <View className="flex-row mb-2 last:mb-0">
    <Text className="text-peach dark:text-peach-light mr-2 mt-0.5 font-extrabold">•</Text>
    <Text className="text-ink-soft dark:text-night-soft text-sm leading-5 flex-1">
      {text || children}
    </Text>
  </View>
);

const LiveTestDetails = () => {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { colorScheme } = useColorScheme();
  const router = useRouter();
  const [liveTest, setLiveTest] = useState<LiveTest | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"about" | "leaderboard">("about");
  const [leaderboardData, setLeaderboardData] =
    useState<LeaderboardData | null>(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const { user, token, setAuth, invalidateSession } = useAuth();
  const ensurePurchaseDetails = usePurchaseDetailsGate();
  const [enrolling, setEnrolling] = useState(false);
  const [enrollResult, setEnrollResult] = useState<{
    visible: boolean;
    success: boolean;
    message?: string;
  }>({ visible: false, success: false });
  const [payuData, setPayuData] = useState<any>(null);
  const [webViewVisible, setWebViewVisible] = useState(false);
  const [cashfreeSession, setCashfreeSession] = useState<CashfreeSession | null>(null);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  // The PayU sheet has already been answered, by the deep link or by closing it.
  const payuSettledRef = useRef(false);
  // The same PayU order check the cart uses, keyed by txnid.
  const { verifyPayment } = useCartContext();
  const buildShareUrl = useBuildShareUrl();
  useTrackView("live_test", liveTest?.id);

  const now = useNow();

  const isLive =
    liveTest &&
    new Date(liveTest.startTime).getTime() <= now &&
    new Date(liveTest.endTime).getTime() >= now;

  const hasDeadline =
    liveTest?.registrationDeadline &&
    new Date(liveTest.registrationDeadline).getTime() > now;
  const hasNotStarted =
    liveTest?.startTime && new Date(liveTest.startTime).getTime() > now;

  const isEnrolled = liveTest?.isEnrolled;

  const countdownTarget = isLive
    ? liveTest.endTime
    : isEnrolled
      ? hasNotStarted
        ? liveTest.startTime
        : liveTest.endTime
      : hasDeadline
        ? liveTest.registrationDeadline
        : hasNotStarted
          ? liveTest.startTime
          : null;

  const countdownLabel = isLive
    ? "Test Ends In"
    : isEnrolled
      ? hasNotStarted
        ? "Test Starts In"
        : "Test Ends In"
      : hasDeadline
        ? "Registration Closes In"
        : hasNotStarted
          ? "Test Starts In"
          : "";

  const timeLeft = useCountdown(countdownTarget);

  useEffect(() => {
    const fetchLiveTestDetails = async () => {
      try {
        setLoading(true);
        const response = await fetch(
          `${BASE_URL}/_api/live-tests/details?slug=${encodeURIComponent(slug)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          },
        );
        const data = await response.json();
        const payload = data.json || data;
        // console.log(
        //   "[LiveTestDetails] API response:",
        //   JSON.stringify(payload, null, 2),
        // );
        setLiveTest(payload);
      } catch (error: any) {
        console.error("Error fetching live test details:", error);
      } finally {
        setLoading(false);
      }
    };

    if (slug) fetchLiveTestDetails();
  }, [slug, token]);

  useEffect(() => {
    // if (activeTab !== "leaderboard" || !liveTest) return;

    const fetchLeaderboard = async () => {
      try {
        // console.debug(liveTest?.id);
        if (!liveTest?.id) return;
        setLeaderboardLoading(true);
        const response = await fetch(
          `${BASE_URL}/_api/live-tests/leaderboard?liveTestId=${liveTest?.id}`,
        );
        const data = await response.json();
        const payload = data.json || data;
        setLeaderboardData(payload);
      } catch (error: any) {
        console.error("Error fetching leaderboard:", error);
      } finally {
        setLeaderboardLoading(false);
      }
    };
    fetchLeaderboard();
  }, [activeTab, liveTest]);

  const handleFreeEnroll = async () => {
    trackBuyClick("live_test", liveTest?.id, "enroll_free", token);
    if (!user || !token) {
      router.push("/login");
      return;
    }
    if (!liveTest) return;

    try {
      setEnrolling(true);
      const res = await fetch(`${BASE_URL}/_api/live-tests/enroll`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...trackingHeaders(),
        },
        credentials: "omit",
        body: JSON.stringify({ json: { liveTestId: liveTest.id } }),
      });

      const data = await res.json();
      const payload = data.json || data;
      console.log("[LiveTestDetails] Enroll response:", {
        status: res.status,
        payload,
      });

      if (res.ok) {
        setLiveTest((prev) => (prev ? { ...prev, isEnrolled: true } : null));
        setEnrollResult({
          visible: true,
          success: true,
          message: payload.message || "Successfully enrolled in the live test.",
        });
      } else {
        setEnrollResult({
          visible: true,
          success: false,
          message: payload.message || "Failed to enroll. Please try again.",
        });
      }
    } catch (err) {
      console.error("[LiveTestDetails] Enroll error:", err);
      setEnrollResult({
        visible: true,
        success: false,
        message: "Something went wrong. Please try again.",
      });
    } finally {
      setEnrolling(false);
    }
  };

  const handlePaidEnroll = async () => {
    trackBuyClick("live_test", liveTest?.id, "buy_now", token);
    if (!user || !token) {
      router.push("/login");
      return;
    }
    if (!(await ensurePurchaseDetails())) return;

    try {
      setPurchaseLoading(true);
      const res = await fetch(`${BASE_URL}/_api/live-tests/purchase`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...trackingHeaders(),
        },
        credentials: "omit",
        body: JSON.stringify({
          json: {
            liveTestId: liveTest!.id,
            deepLinkUrl: "testkart://payment/callback",
          },
        }),
      });

      const data = await res.json().catch(() => null);
      const payload = data?.json || data;

      // This endpoint answers 401 for accounts that may not buy, so only the
      // body marker means the session is dead.
      if (isAuthErrorBody(payload)) {
        await invalidateSession();
        return;
      }

      if (!res.ok || !payload || payload.error) {
        Alert.alert(
          "Payment Failed",
          apiErrorMessage(payload, "Failed to initiate payment"),
        );
        return;
      }

      // The server picks the gateway (admin Settings), so either can come back.
      if (payload.gateway === "cashfree" && payload.cashfree) {
        setCashfreeSession(payload.cashfree as CashfreeSession);
        return;
      }
      payuSettledRef.current = false;
      setPayuData(payload);
      setWebViewVisible(true);
    } catch (err) {
      console.error("[LiveTestDetails] Purchase error:", err);
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setPurchaseLoading(false);
    }
  };

  const handleDeepLinkResult = async (params: {
    status: string | null;
    orderId: string | null;
    txnid: string | null;
    token: string | null;
    reason: string | null;
  }) => {
    if (payuSettledRef.current) return;
    payuSettledRef.current = true;
    setWebViewVisible(false);
    setPayuData(null);

    if (params.status === "success") {
      if (params.token && user) {
        await setAuth(user, params.token);
      }
      setLiveTest((prev) => (prev ? { ...prev, isEnrolled: true } : null));
      setEnrollResult({
        visible: true,
        success: true,
        message: "Payment successful! You are now enrolled in this live test.",
      });
    } else if (params.status === "cancelled") {
      Alert.alert(
        "Payment Cancelled",
        "Your payment was cancelled. You can try again.",
      );
    } else {
      Alert.alert("Payment Failed", paymentFailureMessage(params.reason));
    }
  };

  const handleCashfreeDone = (outcome: CashfreeOutcome) => {
    setCashfreeSession(null);
    if (outcome.status === "completed") {
      setLiveTest((prev) => (prev ? { ...prev, isEnrolled: true } : null));
      setEnrollResult({
        visible: true,
        success: true,
        message: "Payment successful! You are now enrolled in this live test.",
      });
    } else {
      Alert.alert(outcome.status === "pending" ? "Payment Pending" : "Payment Failed", outcome.message);
    }
  };

  /**
   * The sheet was closed with no answer from PayU. The server callback may
   * never have run (a UPI payment finished in another app, say), so ask the
   * server, which asks PayU and enrolls the student if the money arrived.
   */
  const handleWebViewClose = async () => {
    if (payuSettledRef.current) return;
    payuSettledRef.current = true;
    const txnid: string | undefined = payuData?.txnid;
    setWebViewVisible(false);
    setPayuData(null);

    const unconfirmed = () =>
      Alert.alert(
        "Payment Not Confirmed",
        "We could not confirm a payment. If money left your account, your enrollment will show here within a few minutes.",
      );
    if (!txnid) return unconfirmed();

    setPurchaseLoading(true);
    const result = await verifyPayment({ txnid });
    setPurchaseLoading(false);

    if (result.orderStatus === "completed") {
      setLiveTest((prev) => (prev ? { ...prev, isEnrolled: true } : null));
      setEnrollResult({
        visible: true,
        success: true,
        message: "Payment successful! You are now enrolled in this live test.",
      });
    } else if (result.success && result.orderStatus === "failed") {
      Alert.alert(
        "Payment Failed",
        result.message || "Your payment could not be completed.",
      );
    } else {
      unconfirmed();
    }
  };

  const handleShare = async () => {
    try {
      trackStorefrontEvent("share", "live_test", liveTest?.id, token);
      await Share.share({
        message: `Check out this live test: ${liveTest?.title}\n${buildShareUrl(`${BASE_URL}/live-test/${liveTest?.slug}`)}`,
      });
    } catch (error: any) {
      console.error(error.message);
    }
  };

  const formatDateTime = (isoString: string) => {
    if (!isoString) return "TBD";
    const date = new Date(isoString);
    return (
      date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }) +
      ", " +
      date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    );
  };

  if (loading || !liveTest) {
    return (
      <View className="flex-1 bg-paper dark:bg-night">
        <StatusBar
          barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
        />
        <SafeAreaView
          edges={["top", "left", "right", "bottom"]}
          className="flex-1"
        >
          <DetailHeader title="Live test" />
          <View className="flex-1 items-center justify-center px-10">
            {loading ? (
              <ActivityIndicator size="large" color="#3A9590" />
            ) : (
              <>
                <Text className="text-xl font-bold text-ink dark:text-white mb-4">
                  Live Test not found
                </Text>
                <TouchableOpacity
                  onPress={() => router.back()}
                  className="bg-primary-deep px-8 py-3 rounded-lg"
                >
                  <Text className="text-white font-bold">Go Back</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const isTestEnded = new Date(liveTest.endTime).getTime() < now;

  const seatsPercentage =
    liveTest.maxSeats > 0
      ? Math.min((liveTest.enrolledCount / liveTest.maxSeats) * 100, 100)
      : 0;

  const duration =
    liveTest.mockTestDetails?.durationMinutes ||
    liveTest.mockTestDurationMinutes ||
    60;

  const totalQuestions = liveTest.mockTestDetails?.totalQuestions || 50;

  const subject =
    (liveTest.mockTestDetails?.subject &&
    liveTest.mockTestDetails.subject !== "[]"
      ? liveTest.mockTestDetails.subject
      : liveTest.mockTestExamName) || "General";

  return (
    <View className="flex-1 bg-paper dark:bg-night">
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <SafeAreaView
        edges={["top", "left", "right", "bottom"]}
        className="flex-1"
      >
        <DetailHeader title="Live test" onShare={handleShare} />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          {/* Image Hero Section */}
          <View className="px-6 pt-5 mb-5">
            {liveTest.thumbnailUrl ? (
              <View className="relative w-full aspect-video rounded-xl overflow-hidden bg-sand dark:bg-night-raised shadow-sm border border-line dark:border-night-line">
                <Image source={{ uri: liveTest.thumbnailUrl }} className="w-full h-full" resizeMode="cover" />
              </View>
            ) : (
              <ContentCover
                size="hero"
                kind="live"
                seed={liveTest.id}
                title={liveTest.title}
                label="Live test"
                stat={`${totalQuestions} questions`}
              />
            )}
          </View>

          {/* Ends In Highlighter (Timer) */}
          {timeLeft && (
            <View className="px-6 mb-6">
              <View className="bg-peach-tint dark:bg-peach-night px-5 py-4 rounded-xl border border-line dark:border-night-line flex-row items-center justify-between">
                <View className="flex-row items-center">
                  <View className="w-2 h-2 rounded-full bg-peach mr-2.5 animate-pulse" />
                  <Text className="text-peach dark:text-peach-light font-extrabold text-sm uppercase tracking-wider">
                    {countdownLabel}:
                  </Text>
                </View>
                <Text className="text-peach dark:text-peach-light font-extrabold text-lg tabular-nums">
                  {timeLeft}
                </Text>
              </View>
            </View>
          )}

          {/* Heading (same style language as tests screen) */}
          <View className="px-6">
            <View className="flex-row items-center flex-wrap mb-4">
              {isLive ? (
                <View className="bg-peach-tint dark:bg-peach-night px-2.5 py-1 rounded-md flex-row items-center mr-2">
                  <BlinkingDot color={colorScheme === "dark" ? "#F7A982" : "#B23A1C"} />
                  <Text className="text-peach dark:text-peach-light font-extrabold text-xs">Live now</Text>
                </View>
              ) : (
                <View className="bg-sky-tint dark:bg-sky-night px-2.5 py-1 rounded-md flex-row items-center mr-2">
                  <Feather name="clock" size={11} color={colorScheme === "dark" ? "#9CC8EE" : "#2E598A"} style={{ marginRight: 4 }} />
                  <Text className="text-sky dark:text-sky-light font-extrabold text-xs">Upcoming</Text>
                </View>
              )}
              <View className="bg-peach-tint dark:bg-peach-night px-2.5 py-1 rounded-md mr-2">
                <Text className="text-peach dark:text-peach-light text-xs font-extrabold">
                  {liveTest.examSlug?.replace(/-/g, " ").toUpperCase() || "Live test"}
                </Text>
              </View>
              {liveTest.language ? (
                <Text className="text-sm text-ink-soft dark:text-night-soft">{liveTest.language}</Text>
              ) : null}
            </View>

            {liveTest.thumbnailUrl ? (
              <Text className="text-ink dark:text-white text-3xl font-extrabold leading-tight mb-4">
                {liveTest.title}
              </Text>
            ) : null}

            {/* <Text className="text-ink-soft dark:text-night-soft text-base leading-7 mb-4">
              {(liveTest.description ||
                "Join this live mock test to improve speed, accuracy, and confidence.").trim()}
            </Text> */}

            <View className="flex-row items-center mb-5">
              <Text className="text-ink-soft dark:text-night-soft text-sm font-bold">
                Created by{" "}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  const expertSlug =
                    liveTest.teacherSlug || liveTest.teacherProfile?.slug;
                  if (expertSlug) {
                    router.push(`/expert/${expertSlug}` as any);
                  }
                }}
                disabled={
                  !(liveTest.teacherSlug || liveTest.teacherProfile?.slug)
                }
                className="flex-row items-center"
              >
                <Image
                  source={{
                    uri:
                      liveTest.teacherAvatarUrl ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(liveTest.teacherName)}&background=1F5C63&color=fff`,
                  }}
                  className="w-5 h-5 rounded-full mx-1.5"
                />
                <Text className="text-primary-deep dark:text-primary-light font-bold text-sm">
                  {liveTest.teacherName}
                </Text>
                {liveTest.teacherIsVerified && (
                  <MaterialIcons
                    name="verified"
                    size={16}
                    color="#22C55E"
                    style={{ marginLeft: 4 }}
                  />
                )}
              </TouchableOpacity>
            </View>

            {/* Time Info */}
            <View className="bg-sand dark:bg-night-raised rounded-xl px-4 py-4 mb-6">
              {!!liveTest.startTime && (
                <View className="flex-row items-center mb-3">
                  <View className="w-7 h-7 bg-peach-tint dark:bg-peach-night rounded-lg items-center justify-center">
                    <Feather name="calendar" size={13} color="#3A9590" />
                  </View>
                  <Text className="text-ink-soft dark:text-night-soft text-xs ml-2.5 w-12">
                    Starts
                  </Text>
                  <Text className="text-ink-soft dark:text-night-soft font-bold text-xs flex-1">
                    {formatDateTime(liveTest.startTime)}
                  </Text>
                </View>
              )}
              <View className="flex-row items-center mb-3">
                <View className="w-7 h-7 bg-peach-tint dark:bg-peach-night rounded-lg items-center justify-center">
                  <Feather name="calendar" size={13} color="#3A9590" />
                </View>
                <Text className="text-ink-soft dark:text-night-soft text-xs ml-2.5 w-12">
                  Ends
                </Text>
                <Text className="text-ink-soft dark:text-night-soft font-bold text-xs flex-1">
                  {formatDateTime(liveTest.endTime)}
                </Text>
              </View>
              <View className="flex-row items-center">
                <View className="w-7 h-7 bg-peach-tint dark:bg-peach-night rounded-lg items-center justify-center">
                  <Feather name="clock" size={13} color="#3A9590" />
                </View>
                <Text className="text-ink-soft dark:text-night-soft text-xs ml-2.5 w-12">
                  Duration
                </Text>
                <Text className="text-ink-soft dark:text-night-soft font-bold text-xs flex-1">
                  {duration} mins
                </Text>
              </View>
            </View>
          </View>

          {/* ── Prize Pool ── */}
          {liveTest.hasPrizes && (
            <View className="mx-5 mb-5 rounded-xl overflow-hidden">
              <View className="px-5 pt-5 pb-6 bg-primary-deep">
                <Text className="text-white/80 text-xs font-extrabold uppercase tracking-widest mb-1 text-center">
                  WIN UP TO
                </Text>
                <Text className="font-extrabold text-white text-4xl text-center mb-2">
                  ₹{liveTest.firstPrize}
                </Text>
                <View className="self-center bg-black/20 px-4 py-1.5 rounded-md mb-5">
                  <Text className="text-white/90 text-xs font-bold text-center">
                    Total Prize Pool:{" "}
                    <Text className="font-extrabold text-white">
                      ₹{liveTest.totalPrizePool}
                    </Text>
                  </Text>
                </View>

                <View className="flex-row justify-center items-end gap-2">
                  {/* 1st Place */}
                  <View className="flex-1 items-center">
                    <View className="bg-white/30 rounded-xl px-2 py-3 items-center w-full border border-white/30">
                      <View className="mb-1"><Feather name="award" size={26} color="#FFFFFF" /></View>
                      <Text className="text-white/80 text-[9px] font-extrabold uppercase tracking-wide">
                        1st Place
                      </Text>
                      <Text className="text-white font-extrabold text-xl mt-0.5">
                        ₹{liveTest.firstPrize}
                      </Text>
                    </View>
                  </View>

                  {/* 2nd Place */}
                  <View className="flex-1 items-center">
                    <View className="bg-white/20 rounded-xl px-2 py-2.5 items-center w-full">
                      <View className="mb-1"><Feather name="award" size={22} color="#FFFFFF" /></View>
                      <Text className="text-white/70 text-[9px] font-extrabold uppercase tracking-wide">
                        2nd Place
                      </Text>
                      <Text className="text-white font-extrabold text-lg mt-0.5">
                        ₹{liveTest.secondPrize}
                      </Text>
                    </View>
                  </View>

                  {/* 3rd Place */}
                  <View className="flex-1 items-center">
                    <View className="bg-white/15 rounded-xl px-2 py-2.5 items-center w-full">
                      <View className="mb-1"><Feather name="award" size={22} color="#FFFFFF" /></View>
                      <Text className="text-white/70 text-[9px] font-extrabold uppercase tracking-wide">
                        3rd Place
                      </Text>
                      <Text className="text-white font-extrabold text-lg mt-0.5">
                        ₹{liveTest.thirdPrize}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* ── Seats Progress ── */}
          <View className="px-5 mb-5">
            <View className="flex-row justify-between mb-2">
              <View className="flex-row items-center">
                <Feather name="users" size={14} color="#4A5063" />
                <Text className="text-ink-soft dark:text-night-soft text-sm font-bold ml-1.5">
                  {liveTest.enrolledCount} / {liveTest.maxSeats} seats filled
                </Text>
              </View>
              <Text className="text-primary-deep dark:text-primary-light font-extrabold text-sm">
                {liveTest.maxSeats - liveTest.enrolledCount} left
              </Text>
            </View>
            <View className="h-2.5 bg-sand dark:bg-night-line rounded-full overflow-hidden">
              <View
                className="h-full bg-peach rounded-full"
                style={{ width: `${seatsPercentage}%` }}
              />
            </View>
          </View>

          {/* ── Tabs ── */}
          <View className="px-5 mb-6">
            <View className="flex-row bg-sand dark:bg-night-raised rounded-xl p-1">
              <TouchableOpacity
                onPress={() => setActiveTab("about")}
                className="flex-1 py-3 rounded-lg items-center"
                style={
                  activeTab === "about"
                    ? {
                        backgroundColor:
                          colorScheme === "dark" ? "#2F3546" : "#ffffff",
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.05,
                        shadowRadius: 1,
                      }
                    : undefined
                }
              >
                <Text
                  className="font-extrabold text-sm"
                  style={{
                    color:
                      activeTab === "about"
                        ? colorScheme === "dark"
                          ? "#86D0CA"
                          : "#1F5C63"
                        : colorScheme === "dark"
                          ? "#7C8396"
                          : "#4A5063",
                  }}
                >
                  About
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setActiveTab("leaderboard")}
                className="flex-1 py-3 rounded-lg items-center"
                style={
                  activeTab === "leaderboard"
                    ? {
                        backgroundColor:
                          colorScheme === "dark" ? "#2F3546" : "#ffffff",
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.05,
                        shadowRadius: 1,
                      }
                    : undefined
                }
              >
                <Text
                  className="font-extrabold text-sm"
                  style={{
                    color:
                      activeTab === "leaderboard"
                        ? colorScheme === "dark"
                          ? "#86D0CA"
                          : "#1F5C63"
                        : colorScheme === "dark"
                          ? "#7C8396"
                          : "#4A5063",
                  }}
                >
                  Leaderboard
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Tab Content ── */}
          {activeTab === "about" ? (
            <View className="px-5">
              {/* About This Test */}
              <Text className="text-2xl font-extrabold text-ink dark:text-white mb-3">
                About This Test
              </Text>
              <View className="mb-5">
                <RichText
                  content={
                    liveTest.description?.trim() ||
                    "Join this exciting live mock test and compete with thousands of students. Win prizes and improve your exam preparation."
                  }
                />
              </View>

              <Text className="text-xl font-extrabold text-ink dark:text-white mb-4">
                Comprehensive Rules & Information
              </Text>

              {/* Test Format */}
              <RuleSection title="Test Format">
                <InfoRow icon="book-open" label="Subject" value={subject} />
                <InfoRow
                  icon="list"
                  label="Total Questions"
                  value={String(totalQuestions)}
                />
                <InfoRow
                  icon="clock"
                  label="Duration"
                  value={`${duration} minutes`}
                />
              </RuleSection>

              {/* Scoring Rules */}
              <RuleSection title="Scoring Rules">
                <BulletItem text="Each question carries positive marks." />
                <BulletItem text="For multiple correct questions, partial marking may be available." />
                <BulletItem text="Leaderboard score = Sum of marks obtained across all questions." />
              </RuleSection>

              {/* Ranking */}
              <RuleSection title="Ranking & Leaderboard">
                <BulletItem text="Rank is determined by score first, then by time (less time = higher rank)." />
                <BulletItem text="Leaderboard updates in real-time during the test." />
                <BulletItem text="Final rankings are declared after the test ends." />
              </RuleSection>

              {/* Prizes */}
              {liveTest.hasPrizes && (
                <RuleSection title="Prizes">
                  <BulletItem
                    text={`1st Prize: ₹${liveTest.firstPrize} | 2nd Prize: ₹${liveTest.secondPrize} | 3rd Prize: ₹${liveTest.thirdPrize}`}
                  />
                  <BulletItem text="Prize money will be credited to the winner's Testkart wallet after the test ends." />
                  <BulletItem text="Winners can withdraw prize money to their bank account." />
                </RuleSection>
              )}

              {/* Attempt Rules */}
              <RuleSection title="Attempt Rules">
                <BulletItem text="Only one attempt is allowed per student." />
                <BulletItem text="Once you start the test, you cannot re-attempt." />
                <BulletItem text="Test will auto-submit when the time ends." />
                <BulletItem text="You must be enrolled to be able to attempt the test." />
              </RuleSection>

              {/* Enrollment & Refund */}
              <RuleSection title="Enrollment & Refund">
                <BulletItem
                  text={`Seats are limited (Max seats: ${liveTest.maxSeats}).`}
                />
                <BulletItem text="Registration closes at the deadline or when all seats are filled." />
                <BulletItem text="No refund once enrolled in the contest." />
              </RuleSection>

              {/* Disclaimer */}
              <RuleSection title="Disclaimer">
                <BulletItem text="Testkart does not proctor the test or verify student identity." />
                <BulletItem text="Accuracy and correctness of questions depends solely upon the teacher who created the test." />
                <BulletItem>
                  By enrolling, you agree to the above rules and{" "}
                  <Text
                    className="text-primary-deep dark:text-primary-light font-bold"
                    onPress={() => Linking.openURL("https://testkart.in/terms")}
                  >
                    Testkart&apos;s Terms of Service
                  </Text>
                  .
                </BulletItem>
              </RuleSection>

              <View className="mt-4">
                <Text className="text-2xl font-extrabold text-ink dark:text-white mb-4">
                  About the Host
                </Text>
                <View className="bg-sand dark:bg-night-raised border border-line dark:border-night-line rounded-lg p-5">
                  <TouchableOpacity
                    onPress={() =>
                      router.push(
                        `/expert/${liveTest.teacherSlug || liveTest.teacherProfile?.slug}` as any,
                      )
                    }
                    className="flex-row items-center active:opacity-70"
                  >
                    <Image
                      source={{
                        uri:
                          liveTest.teacherAvatarUrl ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(liveTest.teacherName)}&background=1F5C63&color=fff`,
                      }}
                      className="w-14 h-14 rounded-xl"
                    />
                    <View className="ml-4 flex-1">
                      <View className="flex-row items-center">
                        <Text className="text-ink dark:text-white font-extrabold text-base">
                          {liveTest.teacherName}
                        </Text>
                        {liveTest.teacherIsVerified && (
                          <MaterialIcons
                            name="verified"
                            size={15}
                            color="#22C55E"
                            style={{ marginLeft: 4 }}
                          />
                        )}
                      </View>
                      {liveTest.teacherAcademyName ? (
                        <Text className="text-ink-soft dark:text-night-soft text-xs mt-0.5">
                          {liveTest.teacherAcademyName}
                        </Text>
                      ) : null}
                    </View>
                    <Feather name="chevron-right" size={20} color="#3A9590" />
                  </TouchableOpacity>
                  {liveTest.teacherBio ? (
                    <Text className="text-ink-soft dark:text-night-soft text-sm leading-6 mt-4 pt-4 border-t border-line dark:border-night-line/50">
                      {liveTest.teacherBio}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          ) : (
            <View className="px-5 min-h-[200px]">
              {leaderboardLoading ? (
                <View className="py-36 items-center">
                  <ActivityIndicator size="large" color="#3A9590" />
                </View>
              ) : !leaderboardData ||
                leaderboardData.leaderboard.length === 0 ? (
                <View className="py-24 items-center justify-center">
                  <View className="w-20 h-20 bg-sand dark:bg-night-raised rounded-xl items-center justify-center mb-6">
                    <Feather name="bar-chart-2" size={32} color="#7C8396" />
                  </View>
                  <Text className="w-full text-ink dark:text-white font-extrabold text-2xl mb-3 text-center">
                    No Submissions Yet
                  </Text>
                  <Text className="text-ink-soft dark:text-night-soft text-base text-center leading-6 px-10">
                    The leaderboard will appear here once students start
                    completing the test.
                  </Text>
                </View>
              ) : (
                <>
                  {/* Status + current user rank */}
                  <View className="flex-row items-center justify-between mb-5">
                    <View
                      className={`px-3 py-1.5 rounded-md ${
                        leaderboardData.testStatus === "completed"
                          ? "bg-sand dark:bg-night-raised"
                          : leaderboardData.testStatus === "live"
                            ? "bg-green-100 dark:bg-green-900/30"
                            : "bg-peach-tint dark:bg-peach-night"
                      }`}
                    >
                      <Text
                        className={`text-xs font-extrabold uppercase tracking-wider ${
                          leaderboardData.testStatus === "completed"
                            ? "text-ink-soft dark:text-night-soft"
                            : leaderboardData.testStatus === "live"
                              ? "text-green-600 dark:text-green-400"
                              : "text-peach dark:text-peach-light"
                        }`}
                      >
                        {leaderboardData.testStatus === "completed"
                          ? "Test Completed"
                          : leaderboardData.testStatus === "live"
                            ? "• Live Now"
                            : "Upcoming"}
                      </Text>
                    </View>

                    {leaderboardData.currentUserRank && (
                      <View className="bg-peach-tint dark:bg-peach-night border border-line dark:border-night-line px-3 py-1.5 rounded-md">
                        <Text className="text-primary-deep dark:text-primary-light font-extrabold text-xs">
                          Your Rank: #{leaderboardData.currentUserRank}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Top 3 podium */}
                  {leaderboardData.leaderboard.length >= 3 && (
                    <View className="bg-sand dark:bg-night-raised/40 rounded-xl p-4 mb-5 border border-line dark:border-night-line/50">
                      <View className="flex-row items-end justify-center gap-3">
                        {/* 2nd */}
                        <View className="flex-1 items-center">
                          <View className="w-10 h-10 rounded-full bg-sand dark:bg-night-line items-center justify-center mb-1">
                            <Feather name="award" size={18} color="#8A93A6" />
                          </View>
                          <Text
                            className="text-ink-soft dark:text-night-soft font-extrabold text-xs text-center"
                            numberOfLines={1}
                          >
                            {leaderboardData.leaderboard[1].studentName}
                          </Text>
                          <Text className="text-ink-soft dark:text-night-soft text-xs font-bold">
                            {leaderboardData.leaderboard[1].score} pts
                          </Text>
                          <View className="h-12 w-full bg-sand dark:bg-night-line rounded-t-lg mt-2 items-center justify-center">
                            <Text className="text-ink-soft dark:text-night-soft font-extrabold text-sm">
                              #2
                            </Text>
                          </View>
                        </View>
                        {/* 1st */}
                        <View className="flex-1 items-center">
                          <View className="w-12 h-12 rounded-full bg-peach-tint dark:bg-peach-night items-center justify-center mb-1">
                            <Feather name="award" size={22} color="#C08A1E" />
                          </View>
                          <Text
                            className="text-ink dark:text-white font-extrabold text-xs text-center"
                            numberOfLines={1}
                          >
                            {leaderboardData.leaderboard[0].studentName}
                          </Text>
                          <Text className="text-primary-deep dark:text-primary-light font-extrabold text-xs">
                            {leaderboardData.leaderboard[0].score} pts
                          </Text>
                          <View className="h-16 w-full bg-primary-deep rounded-t-lg mt-2 items-center justify-center">
                            <Text className="text-white font-extrabold text-sm">
                              #1
                            </Text>
                          </View>
                        </View>
                        {/* 3rd */}
                        <View className="flex-1 items-center">
                          <View className="w-10 h-10 rounded-full bg-sand dark:bg-night-line items-center justify-center mb-1">
                            <Feather name="award" size={18} color="#A0613A" />
                          </View>
                          <Text
                            className="text-ink-soft dark:text-night-soft font-extrabold text-xs text-center"
                            numberOfLines={1}
                          >
                            {leaderboardData.leaderboard[2].studentName}
                          </Text>
                          <Text className="text-ink-soft dark:text-night-soft text-xs font-bold">
                            {leaderboardData.leaderboard[2].score} pts
                          </Text>
                          <View className="h-8 w-full bg-sand dark:bg-night-line rounded-t-lg mt-2 items-center justify-center">
                            <Text className="text-ink-soft dark:text-night-soft font-extrabold text-sm">
                              #3
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  )}

                  {/* Full list */}
                  <View className="mb-4">
                    {/* Header row */}
                    <View className="flex-row px-3 py-2 mb-1">
                      <Text className="text-ink-soft dark:text-night-soft text-xs font-extrabold uppercase w-10">
                        #
                      </Text>
                      <Text className="text-ink-soft dark:text-night-soft text-xs font-extrabold uppercase flex-1">
                        Student
                      </Text>
                      <Text className="text-ink-soft dark:text-night-soft text-xs font-extrabold uppercase w-14 text-right">
                        Score
                      </Text>
                      <Text className="text-ink-soft dark:text-night-soft text-xs font-extrabold uppercase w-16 text-right">
                        Time
                      </Text>
                    </View>

                    {leaderboardData.leaderboard.map((entry) => {
                      const isTop3 = entry.rank <= 3;
                      const isCurrentUser =
                        leaderboardData.currentUserRank === entry.rank;
                      return (
                        <View
                          key={entry.rank}
                          className={`flex-row items-center px-3 py-3 rounded-lg mb-1.5 ${
                            isCurrentUser
                              ? "bg-peach-tint dark:bg-peach-night border border-line dark:border-night-line"
                              : isTop3
                                ? "bg-sand dark:bg-night-raised/40 border border-line dark:border-night-line/50"
                                : ""
                          }`}
                        >
                          <View className="w-10">
                            {entry.rank === 1 ? (
                              <Feather name="award" size={18} color="#C08A1E" />
                            ) : entry.rank === 2 ? (
                              <Feather name="award" size={18} color="#8A93A6" />
                            ) : entry.rank === 3 ? (
                              <Feather name="award" size={18} color="#A0613A" />
                            ) : (
                              <Text className="text-ink-soft dark:text-night-soft font-extrabold text-sm">
                                {entry.rank}
                              </Text>
                            )}
                          </View>
                          <Text
                            className={`flex-1 text-sm font-bold ${
                              isCurrentUser
                                ? "text-peach dark:text-peach-light"
                                : "text-ink-soft dark:text-night-soft"
                            }`}
                            numberOfLines={1}
                          >
                            {entry.studentName}
                            {isCurrentUser ? " (You)" : ""}
                          </Text>
                          <Text className="text-ink dark:text-white font-extrabold text-sm w-14 text-right">
                            {entry.score}
                          </Text>
                          <Text className="text-ink-soft dark:text-night-soft text-xs font-bold w-16 text-right">
                            {entry.timeTaken}m
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </>
              )}
            </View>
          )}
          <View className="h-10" />
        </ScrollView>

        {/* Sticky Action Footer */}
        <View className="bg-white dark:bg-night border-t border-line dark:border-night-line px-6 py-4">
          {isTestEnded && (
            <View className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/30 rounded-xl px-4 py-3 mb-3">
              <Text className="text-red-600 dark:text-red-400 font-extrabold text-sm text-center">
                Test Ended
              </Text>
            </View>
          )}
          {liveTest.hasAttempted ? (
            <TouchableOpacity
              disabled
              className="h-14 w-full rounded-xl flex-row items-center justify-center shadow-md bg-ink-soft dark:bg-night-line"
            >
              <Feather name="check-circle" size={18} color="white" />
              <Text className="text-white text-lg font-extrabold ml-2.5">
                Already Attempted
              </Text>
            </TouchableOpacity>
          ) : liveTest.isEnrolled &&
            (!liveTest.startTime ||
              new Date(liveTest.startTime).getTime() <= now) &&
            !isTestEnded ? (
            <TouchableOpacity
              onPress={() =>
                router.push(`/user/live-portal/${liveTest.slug}` as any)
              }
              className="h-14 w-full rounded-xl flex-row items-center justify-center shadow-md bg-mint "
            >
              <Feather name="play-circle" size={18} color="white" />
              <Text className="text-white text-lg font-extrabold ml-2.5">
                Start Test
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={async () => {
                if (liveTest.price === 0) {
                  await handleFreeEnroll();
                } else {
                  await handlePaidEnroll();
                }
              }}
              disabled={
                isTestEnded ||
                purchaseLoading ||
                enrolling ||
                liveTest.isEnrolled ||
                liveTest.enrolledCount >= liveTest.maxSeats
              }
              className={`h-14 w-full rounded-xl flex-row items-center justify-center shadow-md ${
                isTestEnded ||
                (!liveTest.isEnrolled &&
                  liveTest.enrolledCount >= liveTest.maxSeats)
                  ? "bg-sand dark:bg-night-line"
                  : liveTest.isEnrolled
                    ? "bg-mint "
                    : liveTest.price === 0
                      ? "bg-mint "
                      : "bg-primary-deep"
              }`}
            >
              {purchaseLoading || enrolling ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <>
                  <Feather
                    name={
                      isTestEnded ||
                      (!liveTest.isEnrolled &&
                        liveTest.enrolledCount >= liveTest.maxSeats)
                        ? "x-circle"
                        : liveTest.isEnrolled
                          ? "check-circle"
                          : "zap"
                    }
                    size={18}
                    color="white"
                  />
                  <Text className="text-white text-lg font-extrabold ml-2.5">
                    {isTestEnded
                      ? "Enrollment Closed"
                      : !liveTest.isEnrolled &&
                          liveTest.enrolledCount >= liveTest.maxSeats
                        ? "Registration Closed"
                        : liveTest.isEnrolled
                          ? "Already Enrolled"
                          : liveTest.price === 0
                            ? "Enroll for Free"
                            : `Enroll for ₹${liveTest.price}`}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
        {/* ── Feedback Modal ─────────────────────────── */}
        <AppModal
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
                    Enrolled Successfully!
                  </Text>
                  <Text className="text-ink-soft dark:text-night-soft text-center text-sm leading-5 mb-6">
                    {enrollResult.message ||
                      "You have been successfully enrolled in this live test."}
                  </Text>
                  {!liveTest.hasAttempted &&
                  (!liveTest.startTime ||
                    new Date(liveTest.startTime).getTime() <= now) &&
                  !isTestEnded ? (
                    <>
                      <TouchableOpacity
                        className="bg-mint w-full h-14 rounded-xl items-center justify-center flex-row mb-3"
                        onPress={() => {
                          setEnrollResult((prev) => ({
                            ...prev,
                            visible: false,
                          }));
                          router.push(
                            `/user/live-portal/${liveTest.slug}` as any,
                          );
                        }}
                      >
                        <Feather name="play-circle" size={18} color="white" />
                        <Text className="text-white font-extrabold text-base ml-2">
                          Start Test
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        className="w-full h-12 rounded-xl items-center justify-center"
                        onPress={() =>
                          setEnrollResult((prev) => ({
                            ...prev,
                            visible: false,
                          }))
                        }
                      >
                        <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                          Close
                        </Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <TouchableOpacity
                      className="bg-green-500 w-full h-14 rounded-xl items-center justify-center"
                      onPress={() =>
                        setEnrollResult((prev) => ({
                          ...prev,
                          visible: false,
                        }))
                      }
                    >
                      <Text className="text-white font-extrabold text-base">
                        Got it
                      </Text>
                    </TouchableOpacity>
                  )}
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
                    {enrollResult.message ||
                      "We couldn't process your enrollment right now."}
                  </Text>
                  <TouchableOpacity
                    className="bg-primary-deep w-full h-14 rounded-xl items-center justify-center"
                    onPress={() =>
                      setEnrollResult((prev) => ({
                        ...prev,
                        visible: false,
                      }))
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
        </AppModal>

        {token && (
          <CashfreeCheckout
            session={cashfreeSession}
            token={token}
            purpose="order"
            onDone={handleCashfreeDone}
          />
        )}

        {/* ── PayU Payment WebView ─────────────────────── */}
        {payuData && (
          <AppModal
            visible={webViewVisible}
            animationType="slide"
            onRequestClose={handleWebViewClose}
          >
            <InsetSafeAreaView className="flex-1 bg-paper dark:bg-night">
              <View className="flex-row items-center px-4 py-3 border-b border-line dark:border-night-line">
                <TouchableOpacity
                  onPress={handleWebViewClose}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Feather
                    name="x"
                    size={24}
                    color={colorScheme === "dark" ? "#fff" : "#1E2331"}
                  />
                </TouchableOpacity>
                <Text className="ml-4 text-base font-extrabold text-ink dark:text-white">
                  Complete Payment
                </Text>
              </View>
              <WebView
                source={{ html: buildPayuForm(payuData) }}
                onShouldStartLoadWithRequest={(request) => {
                  const { url } = request;
                  if (url.startsWith("testkart://")) {
                    const queryString = url.split("?")[1] || "";
                    const params = new URLSearchParams(queryString);
                    handleDeepLinkResult({
                      status: params.get("status"),
                      orderId: params.get("order_id"),
                      txnid: params.get("txnid"),
                      token: params.get("token"),
                      reason: params.get("reason"),
                    });
                    return false;
                  }
                  if (isPaymentAppUrl(url)) {
                    openPaymentApp(url);
                    return false;
                  }
                  return true;
                }}
                setSupportMultipleWindows={false}
                injectedJavaScriptBeforeContentLoaded={HIDE_WEBVIEW_UA_JS}
                originWhitelist={["*"]}
                startInLoadingState
                renderLoading={() => (
                  <View className="flex-1 items-center justify-center">
                    <ActivityIndicator size="large" color="#3A9590" />
                  </View>
                )}
              />
            </InsetSafeAreaView>
          </AppModal>
        )}
      </SafeAreaView>
    </View>
  );
};

export default LiveTestDetails;
