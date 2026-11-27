import ClassReviewSheet, {
  loadClassRatings,
  type ClassReviewTarget,
} from "@/components/ClassReviewSheet";
import DetailHeader from "@/components/DetailHeader";
import Stars from "@/components/detail/Stars";
import RescheduleSheet from "@/components/RescheduleSheet";
import { useAuth } from "@/context/AuthContext";
import { useNow } from "@/hooks/useNow";
import type {
  LiveBooking,
  MyLiveCourse,
  TimetableEntry,
  LivePackagesPayload as PackagesPayload,
} from "@/types/live";
import {
  formatDayTime,
  formatRupees,
  formatTime,
  liveGet,
  livePost,
} from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// The classroom opens 10 minutes before the start and stays open 30 minutes
// past the end (helpers/liveLessonConfig on the web).
const JOIN_BEFORE_MS = 10 * 60000;
const JOIN_AFTER_MS = 30 * 60000;

const joinOpen = (startIso: string, minutes: number, now: number) => {
  const start = new Date(startIso).getTime();
  return now >= start - JOIN_BEFORE_MS && now <= start + minutes * 60000 + JOIN_AFTER_MS;
};

// The student's live classes: class balance, shortcuts to tutors and live
// courses, weekly plans, upcoming 1:1 and live course classes with Join, Move
// and Cancel, their live courses, and recent past 1:1 classes, which can be
// rated once completed or reported when the teacher missed them.
// Join opens the classroom inside the app (app/user/classroom.tsx); coming
// back from a 1:1 class that has since been completed asks for a rating.
export default function MyLiveClasses() {
  const { token, user } = useAuth();
  const userId = user?.id;
  const now = useNow(30000);

  const [bookings, setBookings] = useState<LiveBooking[]>([]);
  const [past, setPast] = useState<LiveBooking[]>([]);
  const [moving, setMoving] = useState<LiveBooking | null>(null);
  const [reporting, setReporting] = useState<LiveBooking | null>(null);
  const [courses, setCourses] = useState<MyLiveCourse[]>([]);
  const [timetable, setTimetable] = useState<TimetableEntry[]>([]);
  const [packages, setPackages] = useState<PackagesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<LiveBooking | null>(null);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [reviewing, setReviewing] = useState<ClassReviewTarget | null>(null);
  const joinedRef = useRef<{ id: string; endsAt: number } | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    const results = await Promise.allSettled([
      liveGet<{ bookings: LiveBooking[] }>(
        "mentorship/bookings/list?filter=upcoming",
        token,
      ),
      liveGet<{ courses: MyLiveCourse[]; timetable: TimetableEntry[] }>(
        "student/live-courses/list",
        token,
      ),
      liveGet<PackagesPayload>("mentorship/packages/list", token),
      liveGet<{ bookings: LiveBooking[] }>(
        "mentorship/bookings/list?filter=past&limit=20",
        token,
      ),
    ]);
    const [b, c, p, old] = results;
    const given = userId ? await loadClassRatings(userId) : {};
    setRatings(given);
    if (old.status === "fulfilled") {
      const pastList = old.value.bookings ?? [];
      setPast(pastList);
      const joined = joinedRef.current;
      if (joined) {
        const done = pastList.find((x) => x.id === joined.id && x.status === "completed");
        if (done) {
          joinedRef.current = null;
          if (!given[done.id]) setReviewing(reviewTarget(done));
        } else if (Date.now() > joined.endsAt + 60 * 60000) {
          joinedRef.current = null;
        }
      }
    }
    if (b.status === "fulfilled") setBookings(b.value.bookings ?? []);
    if (c.status === "fulfilled") {
      setCourses((c.value.courses ?? []).filter((x) => x.enrollmentStatus === "enrolled"));
      setTimetable(c.value.timetable ?? []);
    }
    if (p.status === "fulfilled") setPackages(p.value);
    if (results.every((r) => r.status === "rejected")) {
      setError("Could not load your live classes. Pull down to try again.");
    }
    setLoading(false);
    setRefreshing(false);
  }, [token, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const join = (kind: "booking" | "group", id: string, endsAt?: number) => {
    if (kind === "booking" && endsAt) joinedRef.current = { id, endsAt };
    router.push({ pathname: "/user/classroom", params: { kind, id } } as any);
  };

  const plans = packages?.packages ?? [];
  const followUps = packages?.trialFollowUps ?? [];
  const balance = packages?.balance ?? 0;

  return (
    <SafeAreaView
      edges={["top", "left", "right", "bottom"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <DetailHeader title="My live classes" />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3A9590" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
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
          {!!error && (
            <View className="mb-4 flex-row items-center rounded-2xl bg-rose-tint dark:bg-rose-night px-4 py-3">
              <Feather name="wifi-off" size={16} color="#9B3559" />
              <Text className="ml-3 flex-1 text-sm font-semibold text-rose dark:text-rose-light">
                {error}
              </Text>
            </View>
          )}

          {balance > 0 && (
            <View className="mb-3 flex-row items-center rounded-[28px] bg-sage-tint dark:bg-night-raised px-5 py-4">
              <View className="w-11 h-11 rounded-2xl bg-white/70 dark:bg-night items-center justify-center">
                <Feather name="credit-card" size={20} color="#1E6B4F" />
              </View>
              <Text className="ml-4 flex-1 text-[16px] font-semibold text-sage dark:text-sage-light">
                Class balance
              </Text>
              <Text className="text-[30px] font-light text-ink dark:text-white">
                {formatRupees(balance)}
              </Text>
            </View>
          )}

          <View className="flex-row" style={{ gap: 12 }}>
            <QuickTile
              icon="users"
              label="Find a tutor"
              tint="bg-peach-tint dark:bg-peach-night"
              color="#B23A1C"
              onPress={() => router.push("/one-on-one" as any)}
            />
            <QuickTile
              icon="play-circle"
              label="Live courses"
              tint="bg-sky-tint dark:bg-sky-night"
              color="#2E598A"
              onPress={() => router.push("/live-courses" as any)}
            />
          </View>

          {followUps.map((f) => (
            <TouchableOpacity
              key={f.bookingId}
              activeOpacity={0.8}
              onPress={() =>
                f.teacherSlug
                  ? router.push(`/tutor/${f.teacherSlug}` as any)
                  : router.push("/one-on-one" as any)
              }
              className="mt-3 flex-row items-center rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised px-4 py-4"
            >
              <IconTile icon="repeat" tint="bg-primary-tint dark:bg-primary-night" color="#1F5C63" />
              <View className="ml-3 flex-1">
                <Text className="text-[15px] font-semibold text-ink dark:text-white" numberOfLines={1}>
                  Continue with {f.teacherName}
                </Text>
                <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                  Choose a weekly plan
                </Text>
              </View>
              <Feather name="chevron-right" size={20} color="#7C8396" />
            </TouchableOpacity>
          ))}

          {plans.length > 0 && (
            <Section title="Weekly plans">
              <View className="rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised overflow-hidden">
                {plans.map((p, i) => {
                  const due = p.status === "past_due" && p.renewal?.status === "failed";
                  const toPick = p.waitingCredits.length;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      activeOpacity={0.7}
                      onPress={() => router.push(`/user/live-plan/${p.id}` as any)}
                      className={`flex-row items-center px-4 py-4 ${i > 0 ? "border-t border-line dark:border-night-line" : ""}`}
                    >
                      <IconTile icon="repeat" tint="bg-primary-tint dark:bg-primary-night" color="#1F5C63" />
                      <View className="ml-3 flex-1">
                        <Text className="text-[15px] font-semibold text-ink dark:text-white" numberOfLines={1}>
                          {p.teacher.displayName}
                        </Text>
                        <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                          {p.classesPerWeek} a week - {p.classMinutes} min
                        </Text>
                      </View>
                      {due ? (
                        <Pill tone="bad" icon="alert-circle" label="Pay now" />
                      ) : toPick > 0 ? (
                        <Pill tone="accent" icon="calendar" label={`${toPick} to book`} />
                      ) : null}
                      <Feather name="chevron-right" size={20} color="#7C8396" style={{ marginLeft: 6 }} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </Section>
          )}

          <Section title="Upcoming">
            {bookings.length === 0 && timetable.length === 0 ? (
              <View className="flex-row items-center rounded-3xl bg-sand dark:bg-night-raised px-4 py-4">
                <IconTile icon="calendar" tint="bg-white dark:bg-night" color="#7C8396" />
                <Text className="ml-3 flex-1 text-[15px] text-ink-soft dark:text-night-soft">
                  No classes booked
                </Text>
              </View>
            ) : (
              <>
                {bookings.map((b) => {
                  const started = new Date(b.scheduledAt).getTime() <= now;
                  return (
                    <ClassCard
                      key={b.id}
                      tag={b.kind === "trial" ? "Trial" : "1:1"}
                      title={b.teacherName}
                      startIso={b.scheduledAt}
                      minutes={b.durationMinutes}
                      now={now}
                      onJoin={() =>
                        join(
                          "booking",
                          b.id,
                          new Date(b.scheduledAt).getTime() + b.durationMinutes * 60000,
                        )
                      }
                      onMove={!started && b.freeChange ? () => setMoving(b) : undefined}
                      onCancel={!started ? () => setCancelling(b) : undefined}
                    />
                  );
                })}
                {timetable.map((t) => (
                  <ClassCard
                    key={t.classId}
                    tag="Course"
                    title={t.title}
                    detail={t.courseTitle}
                    startIso={t.startTime}
                    minutes={t.durationMinutes}
                    now={now}
                    onJoin={() => join("group", t.classId)}
                  />
                ))}
              </>
            )}
          </Section>

          {courses.length > 0 && (
            <Section title="My live courses">
              <View className="rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised overflow-hidden">
                {courses.map((c, i) => (
                  <TouchableOpacity
                    key={c.id}
                    activeOpacity={0.7}
                    onPress={() => router.push(`/live-courses/${c.slug}` as any)}
                    className={`flex-row items-center px-4 py-4 ${i > 0 ? "border-t border-line dark:border-night-line" : ""}`}
                  >
                    <IconTile icon="play-circle" tint="bg-sky-tint dark:bg-sky-night" color="#2E598A" />
                    <View className="ml-3 flex-1">
                      <Text className="text-[15px] font-semibold text-ink dark:text-white" numberOfLines={1}>
                        {c.title}
                      </Text>
                      <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft" numberOfLines={1}>
                        {c.nextClass
                          ? `Next ${formatDayTime(c.nextClass.startTime)}`
                          : `${c.classesAttended}/${c.classesHeld} attended`}
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={20} color="#7C8396" />
                  </TouchableOpacity>
                ))}
              </View>
            </Section>
          )}

          {past.length > 0 && (
            <Section title="Past classes">
              <View className="rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised overflow-hidden">
                {past.map((b, i) => {
                  const status = pastStatus(b);
                  const given = ratings[b.id];
                  return (
                    <View
                      key={b.id}
                      className={`flex-row items-center px-4 py-3.5 ${i > 0 ? "border-t border-line dark:border-night-line" : ""}`}
                    >
                      <DateTile iso={b.scheduledAt} muted />
                      <View className="ml-3 flex-1">
                        <Text className="text-[15px] font-semibold text-ink dark:text-white" numberOfLines={1}>
                          {b.teacherName}
                        </Text>
                        <View className="mt-1 flex-row items-center">
                          <Pill tone={status.tone} label={status.label} />
                          {!!b.issue && (
                            <Pill
                              tone="plain"
                              icon="flag"
                              label={b.issue.resolution ? "Resolved" : "Reported"}
                              style={{ marginLeft: 6 }}
                            />
                          )}
                        </View>
                      </View>
                      {b.status === "completed" && !!given && (
                        <TouchableOpacity
                          onPress={() => setReviewing(reviewTarget(b))}
                          accessibilityLabel={`You rated this class ${given} out of 5. Change rating`}
                          className="ml-2 px-2 h-9 justify-center"
                        >
                          <Stars rating={given} size={13} />
                        </TouchableOpacity>
                      )}
                      {b.status === "completed" && !given && (
                        <TouchableOpacity
                          onPress={() => setReviewing(reviewTarget(b))}
                          accessibilityLabel="Rate this class"
                          className="ml-2 flex-row items-center px-3 h-9 rounded-full bg-primary-tint dark:bg-primary-night"
                        >
                          <Feather name="star" size={14} color="#1F5C63" />
                          <Text className="ml-1.5 text-sm font-semibold text-primary-deep dark:text-primary-light">
                            Rate
                          </Text>
                        </TouchableOpacity>
                      )}
                      {!b.issue && b.canReport && (
                        <TouchableOpacity
                          onPress={() => setReporting(b)}
                          accessibilityLabel="Report a missed class"
                          className="ml-2 flex-row items-center px-3 h-9 rounded-full bg-sand dark:bg-night"
                        >
                          <Feather name="flag" size={14} color="#4A5063" />
                          <Text className="ml-1.5 text-sm font-semibold text-ink dark:text-white">
                            Report
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            </Section>
          )}
        </ScrollView>
      )}

      <RescheduleSheet
        booking={moving}
        token={token}
        onClose={() => setMoving(null)}
        onMoved={() => {
          setMoving(null);
          load();
        }}
      />
      <ClassReviewSheet
        target={reviewing}
        initialRating={reviewing ? (ratings[reviewing.id] ?? 0) : 0}
        onClose={() => setReviewing(null)}
        onRated={(id, rating) => {
          setRatings((r) => ({ ...r, [id]: rating }));
          setReviewing(null);
        }}
      />
      <ReportSheet
        booking={reporting}
        token={token}
        onClose={() => setReporting(null)}
        onReported={() => {
          setReporting(null);
          load();
        }}
      />
      <CancelSheet
        booking={cancelling}
        token={token}
        onClose={() => setCancelling(null)}
        onCancelled={() => {
          setCancelling(null);
          load();
        }}
      />
    </SafeAreaView>
  );
}

type IconName = React.ComponentProps<typeof Feather>["name"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mt-8">
      <Text className="mb-3 px-1 text-[22px] font-bold text-ink dark:text-white">{title}</Text>
      {children}
    </View>
  );
}

function IconTile({ icon, tint, color }: { icon: IconName; tint: string; color: string }) {
  return (
    <View className={`w-11 h-11 rounded-2xl items-center justify-center ${tint}`}>
      <Feather name={icon} size={20} color={color} />
    </View>
  );
}

function QuickTile({
  icon,
  label,
  tint,
  color,
  onPress,
}: {
  icon: IconName;
  label: string;
  tint: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      className="flex-1 flex-row items-center rounded-3xl bg-sand dark:bg-night-raised px-4 py-4"
    >
      <IconTile icon={icon} tint={tint} color={color} />
      <Text className="ml-3 flex-1 text-[15px] font-semibold text-ink dark:text-white" numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

type Tone = "good" | "bad" | "plain" | "accent";

const PILL: Record<Tone, { box: string; text: string; icon: string }> = {
  good: { box: "bg-mint-tint dark:bg-mint-night", text: "text-mint dark:text-mint-light", icon: "#1E6B4F" },
  bad: { box: "bg-rose-tint dark:bg-rose-night", text: "text-rose dark:text-rose-light", icon: "#9B3559" },
  plain: { box: "bg-sand dark:bg-night", text: "text-ink-soft dark:text-night-soft", icon: "#4A5063" },
  accent: {
    box: "bg-primary-tint dark:bg-primary-night",
    text: "text-primary-deep dark:text-primary-light",
    icon: "#1F5C63",
  },
};

function Pill({
  tone,
  label,
  icon,
  style,
}: {
  tone: Tone;
  label: string;
  icon?: IconName;
  style?: { marginLeft?: number };
}) {
  const p = PILL[tone];
  return (
    <View style={style} className={`flex-row items-center self-start px-2 py-0.5 rounded-full ${p.box}`}>
      {!!icon && <Feather name={icon} size={11} color={p.icon} style={{ marginRight: 4 }} />}
      <Text className={`text-xs font-semibold ${p.text}`}>{label}</Text>
    </View>
  );
}

function DateTile({ iso, muted }: { iso: string; muted?: boolean }) {
  const d = new Date(iso);
  const tone = muted ? "bg-sand dark:bg-night" : "bg-peach-tint dark:bg-peach-night";
  const strong = muted ? "text-ink dark:text-white" : "text-peach dark:text-peach-light";
  return (
    <View className={`w-12 py-1.5 rounded-2xl items-center ${tone}`}>
      <Text className={`text-[10px] font-semibold uppercase ${strong}`}>
        {d.toLocaleDateString("en-IN", { month: "short" })}
      </Text>
      <Text className={`text-lg font-bold leading-6 ${strong}`}>{d.getDate()}</Text>
    </View>
  );
}

function ClassCard({
  tag,
  title,
  detail,
  startIso,
  minutes,
  now,
  onJoin,
  onMove,
  onCancel,
}: {
  tag: string;
  title: string;
  detail?: string;
  startIso: string;
  minutes: number;
  now: number;
  onJoin: () => void;
  onMove?: () => void;
  onCancel?: () => void;
}) {
  const start = new Date(startIso).getTime();
  const joinable = joinOpen(startIso, minutes, now);
  const opensAt = new Date(start - JOIN_BEFORE_MS).toISOString();
  const joinLabel = joinable ? "Join now" : now < start ? `Opens ${formatTime(opensAt)}` : "Ended";
  const weekday = new Date(startIso).toLocaleDateString("en-IN", { weekday: "short" });

  return (
    <View className="mb-3 rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4">
      <View className="flex-row items-center">
        <DateTile iso={startIso} />
        <View className="ml-3 flex-1">
          <Text className="text-[15px] font-semibold text-ink dark:text-white" numberOfLines={1}>
            {title}
          </Text>
          <View className="mt-1 flex-row items-center">
            <Feather name="clock" size={12} color="#7C8396" />
            <Text className="ml-1 text-sm text-ink-soft dark:text-night-soft" numberOfLines={1}>
              {weekday} {formatTime(startIso)} - {minutes} min
            </Text>
          </View>
          {!!detail && (
            <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft" numberOfLines={1}>
              {detail}
            </Text>
          )}
        </View>
        <Pill tone="plain" label={tag} />
      </View>
      <View className="mt-4 flex-row items-center" style={{ gap: 8 }}>
        <TouchableOpacity
          onPress={onJoin}
          disabled={!joinable}
          className={`flex-1 h-11 rounded-full flex-row items-center justify-center ${joinable ? "bg-primary-deep" : "bg-sand dark:bg-night"}`}
        >
          <Feather name={joinable ? "video" : "lock"} size={15} color={joinable ? "#FFFFFF" : "#7C8396"} />
          <Text
            numberOfLines={1}
            className={`ml-2 text-sm font-semibold ${joinable ? "text-white" : "text-ink-soft dark:text-night-soft"}`}
          >
            {joinLabel}
          </Text>
        </TouchableOpacity>
        {!!onMove && (
          <TouchableOpacity
            onPress={onMove}
            accessibilityLabel="Move class"
            className="w-11 h-11 rounded-full items-center justify-center border border-line dark:border-night-line"
          >
            <Feather name="calendar" size={17} color="#1F5C63" />
          </TouchableOpacity>
        )}
        {!!onCancel && (
          <TouchableOpacity
            onPress={onCancel}
            accessibilityLabel="Cancel class"
            className="w-11 h-11 rounded-full items-center justify-center border border-line dark:border-night-line"
          >
            <Feather name="x" size={18} color="#B42318" />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function CancelSheet({
  booking,
  token,
  onClose,
  onCancelled,
}: {
  booking: LiveBooking | null;
  token: string | null;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!booking || !token) return;
    if (reason.trim().length < 3) {
      Alert.alert("Add a reason", "Give a short reason for cancelling.");
      return;
    }
    setBusy(true);
    try {
      const result = await livePost<{ credit: string | null }>(
        "mentorship/bookings/cancel",
        { bookingId: booking.id, reason: reason.trim() },
        token,
      );
      const note =
        result.credit === "spent"
          ? "It was too late to cancel without charge, so this class is counted as used."
          : result.credit === "unscheduled"
            ? "The class is back in your plan. Pick a new time from your weekly plan."
            : result.credit === "released"
              ? "Its price is now in your live class balance for your next booking."
              : "The class is cancelled.";
      setReason("");
      Alert.alert("Class cancelled", note);
      onCancelled();
    } catch (e: any) {
      Alert.alert("Could not cancel", e?.message || "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!booking} transparent animationType="fade" onRequestClose={() => !busy && onClose()}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1 justify-end bg-black/50"
      >
        <View className="bg-white dark:bg-night rounded-t-3xl p-6 pb-10">
          <Text className="text-xl font-extrabold text-ink dark:text-white">Cancel this class?</Text>
          {booking && (
            <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">
              {booking.teacherName}, {formatDayTime(booking.scheduledAt)}.{" "}
              {booking.freeChange
                ? "You can still cancel without being charged."
                : "It is too close to the class, so cancelling now counts it as used."}
            </Text>
          )}
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Reason, for the teacher"
            placeholderTextColor="#7C8396"
            editable={!busy}
            multiline
            maxLength={500}
            className="mt-4 min-h-[80px] bg-sand dark:bg-night-raised rounded-xl px-4 py-3 text-ink dark:text-white text-base border border-line dark:border-night-line"
          />
          <View className="flex-row gap-3 mt-5">
            <TouchableOpacity
              onPress={onClose}
              disabled={busy}
              className="flex-1 h-12 rounded-lg items-center justify-center border border-line dark:border-night-line"
            >
              <Text className="font-bold text-ink dark:text-night-soft">Keep class</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={submit}
              disabled={busy}
              className="flex-1 h-12 rounded-lg items-center justify-center bg-red-700"
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="font-extrabold text-white">Cancel class</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const reviewTarget = (b: LiveBooking): ClassReviewTarget => ({
  kind: "booking",
  id: b.id,
  teacherName: b.teacherName,
  startIso: b.scheduledAt,
});

const pastStatus = (b: LiveBooking): { label: string; tone: Tone } => {
  if (b.status === "completed") return { label: "Done", tone: "good" };
  if (b.status === "no_show") {
    return b.noShowParty === "teacher"
      ? { label: "Teacher did not join", tone: "bad" }
      : { label: "Marked as missed", tone: "bad" };
  }
  if (b.status === "cancelled") return { label: "Cancelled", tone: "plain" };
  return { label: "Ended", tone: "plain" };
};

function ReportSheet({
  booking,
  token,
  onClose,
  onReported,
}: {
  booking: LiveBooking | null;
  token: string | null;
  onClose: () => void;
  onReported: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!booking || !token) return;
    if (note.trim().length < 5) {
      Alert.alert("Tell us what happened", "Write a few words about the class.");
      return;
    }
    setBusy(true);
    try {
      await livePost(
        "mentorship/bookings/report",
        { bookingId: booking.id, note: note.trim() },
        token,
      );
      setNote("");
      Alert.alert(
        "Report sent",
        "Testkart will look into it. If the teacher missed the class, it is given back to you.",
      );
      onReported();
    } catch (e: any) {
      Alert.alert("Could not send the report", e?.message || "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!booking} transparent animationType="fade" onRequestClose={() => !busy && onClose()}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1 justify-end bg-black/50"
      >
        <View className="bg-white dark:bg-night rounded-t-3xl p-6 pb-10">
          <Text className="text-xl font-extrabold text-ink dark:text-white">Report a missed class</Text>
          {booking && (
            <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">
              {booking.teacherName}, {formatDayTime(booking.scheduledAt)}. Tell us what happened.
            </Text>
          )}
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="For example: the teacher did not join"
            placeholderTextColor="#7C8396"
            editable={!busy}
            multiline
            maxLength={1000}
            className="mt-4 min-h-[90px] bg-sand dark:bg-night-raised rounded-xl px-4 py-3 text-ink dark:text-white text-base border border-line dark:border-night-line"
          />
          <View className="flex-row gap-3 mt-5">
            <TouchableOpacity
              onPress={onClose}
              disabled={busy}
              className="flex-1 h-12 rounded-lg items-center justify-center border border-line dark:border-night-line"
            >
              <Text className="font-bold text-ink dark:text-night-soft">Close</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={submit}
              disabled={busy}
              className="flex-1 h-12 rounded-lg items-center justify-center bg-primary-deep"
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="font-extrabold text-white">Send report</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
