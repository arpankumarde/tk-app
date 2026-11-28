import CashfreeCheckout, {
  type CashfreeOutcome,
} from "@/components/CashfreeCheckout";
import DetailHeader from "@/components/DetailHeader";
import LivePlanBuilder from "@/components/LivePlanBuilder";
import { useAuth } from "@/context/AuthContext";
import { useLiveBookingGate } from "@/hooks/useLiveBookingGate";
import { usePurchaseDetailsGate } from "@/context/PurchaseDetailsContext";
import type {
  CashfreeSession,
  LiveSlot,
  TeacherOfferings,
  TrialPurchaseResult,
} from "@/types/live";
import {
  classLengthName,
  formatDayTime,
  formatRupees,
  formatTime,
  liveGet,
  livePost,
} from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

const SLOT_DAYS = 21;
const LENGTHS = [25, 50] as const;

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

const trialPrice = (o: TeacherOfferings, minutes: number) =>
  minutes <= 30 ? (o.prices?.trialShort ?? 0) : (o.prices?.trialFull ?? 0);

// A trial first: the only 1:1 class sold on its own. After the trial the same
// screen sells a weekly plan (LivePlanBuilder), paid by autopay.
export default function TutorBooking() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const slotWidth = Math.floor((screenWidth - 40 - 16) / 3);
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { token } = useAuth();
  const ensureCanBook = useLiveBookingGate();
  const ensurePurchaseDetails = usePurchaseDetailsGate();

  const [offerings, setOfferings] = useState<TeacherOfferings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number>(LENGTHS[0]);
  const [slotData, setSlotData] = useState<{
    key: string;
    slots: LiveSlot[];
  } | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [session, setSession] = useState<CashfreeSession | null>(null);
  const [bookedAt, setBookedAt] = useState<string | null>(null);

  const loadOfferings = useCallback(async () => {
    if (!slug) return;
    try {
      const data = await liveGet<TeacherOfferings>(
        `mentorship/teacher-offerings?teacherSlug=${encodeURIComponent(slug)}`,
        token,
      );
      setOfferings(data);
      setLoadError(null);
    } catch (e: any) {
      setLoadError(e?.message || "Could not load this teacher.");
    } finally {
      setLoading(false);
    }
  }, [slug, token]);

  useEffect(() => {
    loadOfferings();
  }, [loadOfferings]);

  const teacherId = offerings?.teacher.id;
  const slotKey = `${teacherId}-${minutes}`;
  const slotsLoading = slotData?.key !== slotKey;
  const slots = useMemo(
    () => (slotData && slotData.key === slotKey ? slotData.slots : []),
    [slotData, slotKey],
  );

  useEffect(() => {
    if (!teacherId || !offerings?.enabled) return;
    let cancelled = false;
    const key = `${teacherId}-${minutes}`;
    const from = new Date();
    const to = new Date(from.getTime() + SLOT_DAYS * 24 * 3600 * 1000);
    liveGet<{ slots: LiveSlot[] }>(
      `mentorship/slots?teacherId=${teacherId}&durationMinutes=${minutes}&from=${from.toISOString()}&to=${to.toISOString()}`,
    )
      .then((data) => {
        if (cancelled) return;
        const list = data.slots ?? [];
        setSlotData({ key, slots: list });
        setDay(list.length ? dayKey(list[0].startTime) : null);
      })
      .catch(() => !cancelled && setSlotData({ key, slots: [] }));
    return () => {
      cancelled = true;
    };
  }, [teacherId, minutes, offerings?.enabled]);

  const days = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of slots) {
      const k = dayKey(s.startTime);
      if (!seen.has(k)) seen.set(k, s.startTime);
    }
    return [...seen.entries()].map(([key, iso]) => ({ key, iso }));
  }, [slots]);

  const daySlots = useMemo(
    () => slots.filter((s) => dayKey(s.startTime) === day),
    [slots, day],
  );

  const price = offerings ? trialPrice(offerings, minutes) : 0;
  const fromBalance = Math.min(Math.max(offerings?.balance ?? 0, 0), price);
  const toPay = price - fromBalance;

  const onBooked = (startTime: string) => {
    setBookedAt(startTime);
    setSession(null);
  };

  const book = async () => {
    if (!offerings || !picked) return;
    if (!(await ensureCanBook(`/tutor/${slug}`))) return;
    if (!(await ensurePurchaseDetails())) return;
    setBooking(true);
    try {
      const result = await livePost<TrialPurchaseResult>(
        "mentorship/purchase",
        {
          teacherId: offerings.teacher.id,
          durationMinutes: minutes,
          startTime: picked,
        },
        token!,
      );
      if (result.kind === "completed") onBooked(picked);
      else setSession(result.session);
    } catch (e: any) {
      Alert.alert("Could not book the trial", e?.message || "Please try again.");
    } finally {
      setBooking(false);
    }
  };

  const onPaymentDone = (outcome: CashfreeOutcome) => {
    setSession(null);
    if (outcome.status === "completed") {
      if (picked) onBooked(picked);
      return;
    }
    Alert.alert(
      outcome.status === "pending" ? "Payment being confirmed" : "Payment not completed",
      outcome.message,
    );
    loadOfferings();
  };

  const goToClasses = () => router.push("/user/live-teaching" as any);

  const teacher = offerings?.teacher;
  const stage = !offerings
    ? null
    : !offerings.enabled || !offerings.prices
      ? "off"
      : offerings.activePackageId
        ? "package-active"
        : offerings.trialState === "done"
          ? "package"
          : offerings.trialState === "booked"
            ? "trial-booked"
            : "trial";

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <DetailHeader title="1:1 classes" />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3A9590" />
        </View>
      ) : loadError || !offerings || !teacher ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-base font-bold text-ink dark:text-white text-center">
            {loadError || "This teacher could not be found."}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setLoading(true);
              loadOfferings();
            }}
            className="mt-5 px-5 h-11 rounded-lg items-center justify-center bg-primary-deep"
          >
            <Text className="text-white font-bold">Try again</Text>
          </TouchableOpacity>
        </View>
      ) : bookedAt ? (
        <Notice
          icon="check-circle"
          title="Your trial class is booked"
          text={`${classLengthName(minutes)} with ${teacher.displayName} on ${formatDayTime(bookedAt)}. You will find it in your live classes, with the link to join.`}
          action="See my live classes"
          onAction={goToClasses}
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
          <View className="px-5 pt-5 flex-row items-center">
            {teacher.avatarUrl ? (
              <Image
                source={{ uri: teacher.avatarUrl.replace("/svg?", "/png?") }}
                className="w-16 h-16 rounded-full bg-sand"
              />
            ) : (
              <View className="w-16 h-16 rounded-full bg-rose-tint dark:bg-rose-night items-center justify-center">
                <Text className="text-2xl font-extrabold text-rose dark:text-rose-light">
                  {teacher.displayName.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View className="flex-1 ml-4">
              <Text className="text-xl font-extrabold text-ink dark:text-white">
                {teacher.displayName}
              </Text>
              {!!teacher.tagline && (
                <Text
                  className="mt-0.5 text-sm text-ink-soft dark:text-night-soft"
                  numberOfLines={2}
                >
                  {teacher.tagline}
                </Text>
              )}
              <TouchableOpacity
                onPress={() => router.push(`/expert/${slug}` as any)}
                className="mt-1"
              >
                <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
                  View profile
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {stage === "off" && (
            <Notice
              icon="calendar"
              title="Not taking 1:1 bookings"
              text={`${teacher.displayName} is not taking 1:1 classes right now. Their courses, tests and notes are on their profile.`}
              action="Open profile"
              onAction={() => router.push(`/expert/${slug}` as any)}
              inline
            />
          )}
          {stage === "trial-booked" && (
            <Notice
              icon="check-circle"
              title="Your trial is booked"
              text={`After your trial you can choose a weekly plan with ${teacher.displayName}.`}
              action="See my live classes"
              onAction={goToClasses}
              inline
            />
          )}
          {stage === "package" && offerings.prices && (
            <LivePlanBuilder
              teacherId={teacher.id}
              teacherName={teacher.displayName}
              teacherSlug={slug ?? ""}
              prices={offerings.prices}
              balance={offerings.balance ?? 0}
              maxClassesPerWeek={offerings.maxClassesPerWeek}
            />
          )}
          {stage === "package-active" && (
            <Notice
              icon="calendar"
              title="You have a plan with this teacher"
              text="Pick times for your paid classes, change the next 4 weeks or turn off autopay."
              action="Manage my plan"
              onAction={() =>
                router.push(`/user/live-plan/${offerings.activePackageId}` as any)
              }
              inline
            />
          )}

          {stage === "trial" && (
            <>
              <View className="px-5 mt-7">
                <Text className="text-lg font-extrabold text-ink dark:text-white">
                  Start with one trial class
                </Text>
                <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">
                  A live video class, joined from the link in your live classes.
                </Text>
                <View className="flex-row gap-3 mt-4">
                  {LENGTHS.map((m) => {
                    const active = m === minutes;
                    return (
                      <TouchableOpacity
                        key={m}
                        onPress={() => {
                          setMinutes(m);
                          setPicked(null);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        className={`flex-1 rounded-xl border p-4 ${
                          active
                            ? "border-primary-deep bg-primary-tint dark:border-primary-light dark:bg-primary-night"
                            : "border-line dark:border-night-line bg-white dark:bg-night-raised"
                        }`}
                      >
                        <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">
                          {classLengthName(m)} - {m} min
                        </Text>
                        <Text className="mt-1 text-xl font-extrabold text-ink dark:text-white">
                          {formatRupees(trialPrice(offerings, m))}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View className="mt-7">
                <Text className="px-5 text-lg font-extrabold text-ink dark:text-white">
                  Pick a time
                </Text>
                {slotsLoading ? (
                  <View className="py-10 items-center">
                    <ActivityIndicator color="#3A9590" />
                  </View>
                ) : days.length === 0 ? (
                  <Text className="px-5 mt-3 text-sm text-ink-soft dark:text-night-soft">
                    No open times in the next 3 weeks. Please check back later.
                  </Text>
                ) : (
                  <>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
                      className="mt-3"
                    >
                      {days.map((d) => {
                        const active = d.key === day;
                        const date = new Date(d.iso);
                        return (
                          <TouchableOpacity
                            key={d.key}
                            onPress={() => {
                              setDay(d.key);
                              setPicked(null);
                            }}
                            style={{ borderRadius: 12 }}
                            className={`w-16 py-2.5 items-center border ${
                              active
                                ? "bg-primary-deep border-primary-deep"
                                : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                            }`}
                          >
                            <Text
                              className={`text-xs font-bold ${active ? "text-white" : "text-ink-soft dark:text-night-soft"}`}
                            >
                              {date.toLocaleDateString("en-IN", { weekday: "short" })}
                            </Text>
                            <Text
                              className={`text-lg font-extrabold ${active ? "text-white" : "text-ink dark:text-white"}`}
                            >
                              {date.getDate()}
                            </Text>
                            <Text
                              className={`text-xs font-bold ${active ? "text-white" : "text-ink-soft dark:text-night-soft"}`}
                            >
                              {date.toLocaleDateString("en-IN", { month: "short" })}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                    <View className="px-5 mt-4 flex-row flex-wrap gap-2">
                      {daySlots.map((s) => {
                        const active = s.startTime === picked;
                        return (
                          <TouchableOpacity
                            key={s.startTime}
                            onPress={() => setPicked(s.startTime)}
                            style={{ width: slotWidth, borderRadius: 8 }}
                            className={`h-11 items-center justify-center border ${
                              active
                                ? "bg-primary-deep border-primary-deep"
                                : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                            }`}
                          >
                            <Text
                              className={`font-bold ${active ? "text-white" : "text-ink dark:text-white"}`}
                            >
                              {formatTime(s.startTime)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                )}
              </View>
            </>
          )}
        </ScrollView>
      )}

      {stage === "trial" && !bookedAt && !loading && (
        <View
        className="absolute bottom-0 left-0 right-0 px-5 pt-3 bg-paper dark:bg-night border-t border-line dark:border-night-line"
        style={{ paddingBottom: insets.bottom + 12 }}
      >
          {fromBalance > 0 && (
            <Text className="mb-2 text-sm text-ink-soft dark:text-night-soft">
              {formatRupees(fromBalance)} comes from your live class balance.
            </Text>
          )}
          <TouchableOpacity
            onPress={book}
            disabled={!picked || booking}
            style={{ borderRadius: 8 }}
            className={`py-3.5 items-center justify-center ${
              !picked || booking ? "bg-line dark:bg-night-raised" : "bg-primary-deep"
            }`}
          >
            {booking ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text
                className={`text-base font-extrabold ${!picked ? "text-ink-soft dark:text-night-soft" : "text-white"}`}
              >
                {!picked
                  ? "Pick a time"
                  : toPay > 0
                    ? `Pay ${formatRupees(toPay)} and book trial`
                    : "Book trial"}
              </Text>
            )}
          </TouchableOpacity>
          {!!picked && (
            <Text className="mt-2 text-xs text-center text-ink-soft dark:text-night-soft">
              {formatDayTime(picked)}
            </Text>
          )}
        </View>
      )}

      {token && (
        <CashfreeCheckout session={session} token={token} onDone={onPaymentDone} />
      )}
    </SafeAreaView>
  );
}

function Notice({
  icon,
  title,
  text,
  action,
  onAction,
  inline,
}: {
  icon: "check-circle" | "calendar" | "repeat";
  title: string;
  text: string;
  action: string;
  onAction: () => void;
  inline?: boolean;
}) {
  return (
    <View
      className={
        inline
          ? "mx-5 mt-7 p-5 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised"
          : "flex-1 items-center justify-center px-8"
      }
    >
      <View className="w-12 h-12 rounded-full bg-primary-tint dark:bg-primary-night items-center justify-center">
        <Feather name={icon} size={22} color="#3A9590" />
      </View>
      <Text className="mt-3 text-lg font-extrabold text-ink dark:text-white">
        {title}
      </Text>
      <Text className="mt-1 text-sm leading-5 text-ink-soft dark:text-night-soft">
        {text}
      </Text>
      <TouchableOpacity
        onPress={onAction}
        className="mt-4 self-start px-5 h-11 rounded-lg items-center justify-center bg-primary-deep"
      >
        <Text className="text-white font-bold">{action}</Text>
      </TouchableOpacity>
    </View>
  );
}
