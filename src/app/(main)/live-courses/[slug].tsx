import CashfreeCheckout, {
  type CashfreeOutcome,
} from "@/components/CashfreeCheckout";
import DetailHeader from "@/components/DetailHeader";
import RichText from "@/components/RichText";
import ContentCover from "@/components/card/ContentCover";
import { useAuth } from "@/context/AuthContext";
import { useLiveBookingGate } from "@/hooks/useLiveBookingGate";
import { usePurchaseDetailsGate } from "@/context/PurchaseDetailsContext";
import { useNow } from "@/hooks/useNow";
import type { CashfreeSession, LiveCourseResponse } from "@/types/live";
import {
  formatDay,
  formatDayTime,
  formatRupees,
  liveGet,
  livePost,
} from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

const CLOSED_TEXT: Record<string, string> = {
  full: "This live course is full.",
  deadline: "Registration for this live course has closed.",
  not_open: "This live course is not open for enrolment yet.",
  ended: "This live course has ended.",
};

// A class can be joined from 10 minutes before it starts until it ends.
const JOIN_EARLY_MS = 10 * 60 * 1000;

export default function LiveCourseDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  const ensureCanBook = useLiveBookingGate();
  const ensurePurchaseDetails = usePurchaseDetailsGate();
  const now = useNow(30000);
  const accent = colorScheme === "dark" ? "#F7A982" : "#B23A1C";

  const [data, setData] = useState<LiveCourseResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [session, setSession] = useState<CashfreeSession | null>(null);
  const [refunding, setRefunding] = useState(false);

  const load = useCallback(async () => {
    if (!slug) return;
    try {
      const next = await liveGet<LiveCourseResponse>(
        `live-courses/get?slug=${encodeURIComponent(slug)}`,
        token,
      );
      setData(next);
      setError(null);
    } catch (e: any) {
      setError(e?.message || "Could not load this live course.");
    } finally {
      setLoading(false);
    }
  }, [slug, token]);

  useEffect(() => {
    load();
  }, [load]);

  const buy = async () => {
    if (!data) return;
    if (!(await ensureCanBook(`/live-courses/${slug}`))) return;
    if (!(await ensurePurchaseDetails())) return;
    setBuying(true);
    try {
      const s = await livePost<CashfreeSession>(
        "live-courses/purchase",
        { liveCourseId: data.course.id },
        token!,
      );
      setSession(s);
    } catch (e: any) {
      Alert.alert("Could not start the payment", e?.message || "Please try again.");
    } finally {
      setBuying(false);
    }
  };

  // The money-back guarantee: a full refund on request until the course's 3rd
  // class starts (POST live-courses/refund); the server decides canRefund.
  const askRefund = () => {
    if (!data) return;
    Alert.alert(
      "Ask for a full refund?",
      `You leave "${data.course.title}" and get ${formatRupees(data.course.price)} back to the way you paid. Your seat is given to someone else.`,
      [
        { text: "Stay enrolled", style: "cancel" },
        {
          text: "Refund me",
          style: "destructive",
          onPress: async () => {
            setRefunding(true);
            try {
              const r = await livePost<{ amount: number; refundStatus: string }>(
                "live-courses/refund",
                { liveCourseId: data.course.id },
                token!,
              );
              Alert.alert(
                "Refund started",
                `${formatRupees(r.amount)} is on its way back. It can take a few working days to reach you.`,
              );
              load();
            } catch (e: any) {
              Alert.alert("Could not refund", e?.message || "Please try again.");
            } finally {
              setRefunding(false);
            }
          },
        },
      ],
    );
  };

  const onPaymentDone = (outcome: CashfreeOutcome) => {
    setSession(null);
    if (outcome.status === "completed") {
      Alert.alert(
        "You are enrolled",
        "Your classes are in your live classes, with the link to join each one.",
      );
    } else {
      Alert.alert(
        outcome.status === "pending" ? "Payment being confirmed" : "Payment not completed",
        outcome.message,
      );
    }
    load();
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night">
        <DetailHeader title="Live course" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3A9590" />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !data) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night">
        <DetailHeader title="Live course" />
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-base font-bold text-ink dark:text-white text-center">
            {error || "This live course could not be found."}
          </Text>
          <TouchableOpacity
            onPress={load}
            className="mt-5 px-5 h-11 rounded-lg items-center justify-center bg-primary-deep"
          >
            <Text className="text-white font-bold">Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const { course, seatsLeft, closedReason, viewer } = data;
  const enrolled = viewer.enrollment?.status === "enrolled";
  const upcoming = course.classes.filter(
    (k) =>
      k.status === "scheduled" &&
      new Date(k.startTime).getTime() + k.durationMinutes * 60000 > now,
  );

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <DetailHeader title="Live course" />
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        {course.thumbnailUrl ? (
          <Image
            source={{ uri: course.thumbnailUrl }}
            className="w-full bg-sand dark:bg-night-raised"
            style={{ aspectRatio: 16 / 9 }}
            resizeMode="cover"
          />
        ) : (
          <View className="px-5 pt-4">
            <ContentCover
              size="hero"
              kind="live"
              seed={course.id}
              title={course.title}
              label="Live course"
              stat={`${course.classCount} live classes`}
            />
          </View>
        )}
        <View className="px-5 pt-5">
          {course.thumbnailUrl ? (
            <Text className="text-2xl font-extrabold text-ink dark:text-white">
              {course.title}
            </Text>
          ) : null}
          <TouchableOpacity
            disabled={!course.teacher.slug}
            onPress={() => router.push(`/expert/${course.teacher.slug}` as any)}
          >
            <Text className="mt-1 text-sm font-bold text-primary-deep dark:text-primary-light">
              By {course.teacher.name}
            </Text>
          </TouchableOpacity>

          <View className="mt-4 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4 gap-2.5">
            {!!course.startsOn && (
              <Fact
                icon="calendar"
                color={accent}
                text={`${formatDay(course.startsOn)}${course.endsOn ? ` to ${formatDay(course.endsOn)}` : ""}`}
              />
            )}
            <Fact
              icon="video"
              color={accent}
              text={`${course.classCount} live classes of about ${course.defaultClassMinutes} min`}
            />
            <Fact icon="users" color={accent} text={`${seatsLeft} of ${course.seatLimit} seats left`} />
            {course.languages.length > 0 && (
              <Fact icon="globe" color={accent} text={course.languages.join(", ")} />
            )}
            {!!course.registrationDeadline && !enrolled && (
              <Fact
                icon="clock"
                color={accent}
                text={`Enrol by ${formatDayTime(course.registrationDeadline)}`}
              />
            )}
          </View>

          {!!course.description && (
            <View className="mt-6">
              <Text className="mb-2 text-lg font-extrabold text-ink dark:text-white">
                About this course
              </Text>
              <RichText content={course.description} />
            </View>
          )}

          {course.modules.length > 0 && (
            <View className="mt-6">
              <Text className="mb-2 text-lg font-extrabold text-ink dark:text-white">
                Syllabus
              </Text>
              {course.modules.map((m) => (
                <View
                  key={m.id}
                  className="mb-2 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
                >
                  <Text className="font-extrabold text-ink dark:text-white">{m.title}</Text>
                  {m.topics.map((t) => (
                    <Text
                      key={t.id}
                      className="mt-1 text-sm text-ink-soft dark:text-night-soft"
                    >
                      - {t.title}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          )}

          {upcoming.length > 0 && (
            <View className="mt-6">
              <Text className="mb-2 text-lg font-extrabold text-ink dark:text-white">
                Upcoming classes
              </Text>
              {upcoming.slice(0, enrolled ? 20 : 6).map((k) => {
                const start = new Date(k.startTime).getTime();
                const canJoin = enrolled && now >= start - JOIN_EARLY_MS;
                return (
                  <View
                    key={k.id}
                    className="mb-2 flex-row items-center rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
                  >
                    <View className="flex-1">
                      <Text
                        className="font-bold text-ink dark:text-white"
                        numberOfLines={2}
                      >
                        {k.title}
                      </Text>
                      <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                        {formatDayTime(k.startTime)} - {k.durationMinutes} min
                      </Text>
                    </View>
                    {canJoin && (
                      <TouchableOpacity
                        onPress={() =>
                          router.push({
                            pathname: "/user/classroom",
                            params: { kind: "group", id: k.id },
                          } as any)
                        }
                        className="ml-3 px-4 h-10 rounded-lg items-center justify-center bg-primary-deep"
                      >
                        <Text className="text-white font-bold">Join</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <View
        className="absolute bottom-0 left-0 right-0 px-5 pt-3 bg-paper dark:bg-night border-t border-line dark:border-night-line"
        style={{ paddingBottom: insets.bottom + 12 }}
      >
        {enrolled ? (
          <>
            <TouchableOpacity
              onPress={() => router.push("/user/live-teaching" as any)}
              className="py-3.5 rounded-lg items-center justify-center border border-primary-deep dark:border-primary-light"
            >
              <Text className="text-base font-extrabold text-primary-deep dark:text-primary-light">
                You are enrolled - see my live classes
              </Text>
            </TouchableOpacity>
            {viewer.canRefund && (
              <TouchableOpacity
                onPress={askRefund}
                disabled={refunding}
                className="mt-2 py-2 items-center"
              >
                {refunding ? (
                  <ActivityIndicator color="#3A9590" />
                ) : (
                  <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">
                    Not for you? Get a full refund
                    {data.refundClosesAt ? ` until ${formatDayTime(data.refundClosesAt)}` : ""}
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </>
        ) : viewer.enrollment?.status === "refunded" ? (
          <Text className="py-3 text-center text-base font-bold text-ink-soft dark:text-night-soft">
            Refunded{viewer.enrollment.refundStatus ? ` - ${viewer.enrollment.refundStatus.toLowerCase()}` : ""}
          </Text>
        ) : closedReason ? (
          <Text className="py-3 text-center text-base font-bold text-ink-soft dark:text-night-soft">
            {CLOSED_TEXT[closedReason] ?? "Enrolment is closed."}
          </Text>
        ) : (
          <TouchableOpacity
            onPress={buy}
            disabled={buying}
            className={`py-3.5 rounded-lg items-center justify-center ${buying ? "bg-line dark:bg-night-raised" : "bg-primary-deep"}`}
          >
            {buying ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-base font-extrabold text-white">
                Pay {formatRupees(course.price)} and enrol
              </Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {token && (
        <CashfreeCheckout session={session} token={token} onDone={onPaymentDone} />
      )}
    </SafeAreaView>
  );
}

function Fact({
  icon,
  color,
  text,
}: {
  icon: "calendar" | "video" | "users" | "globe" | "clock";
  color: string;
  text: string;
}) {
  return (
    <View className="flex-row items-center">
      <Feather name={icon} size={15} color={color} />
      <Text className="ml-2.5 text-sm font-bold text-ink dark:text-night-soft flex-1">
        {text}
      </Text>
    </View>
  );
}
