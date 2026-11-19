import DetailHeader from "@/components/DetailHeader";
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
  classLengthName,
  formatDayTime,
  formatRupees,
  liveGet,
  livePost,
} from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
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

// The student's live classes: weekly plans, upcoming 1:1 classes (trial or
// plan) with Join, Move and Cancel, the classes of their live courses, and
// recent past 1:1 classes, where a class the teacher missed can be reported.
// Join opens the classroom inside the app (app/user/classroom.tsx).
export default function MyLiveClasses() {
  const { token } = useAuth();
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
    if (old.status === "fulfilled") setPast(old.value.bookings ?? []);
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
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const join = (kind: "booking" | "group", id: string) =>
    router.push({ pathname: "/user/classroom", params: { kind, id } } as any);

  const plans = packages?.packages ?? [];
  const followUps = packages?.trialFollowUps ?? [];
  const empty =
    bookings.length === 0 &&
    timetable.length === 0 &&
    courses.length === 0 &&
    plans.length === 0 &&
    followUps.length === 0;

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <DetailHeader title="My live classes" />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3A9590" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40, flexGrow: 1 }}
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
            <Text className="mb-4 text-sm font-bold text-red-700 dark:text-red-400">
              {error}
            </Text>
          )}

          <Text className="text-sm leading-5 text-ink-soft dark:text-night-soft">
            Join opens 10 minutes before a class starts. Allow the camera and
            microphone when the class asks.
          </Text>

          {followUps.map((f) => (
            <Callout
              key={f.bookingId}
              icon="repeat"
              title={`Keep learning with ${f.teacherName}`}
              text="Your trial is done. Choose a weekly plan to keep going."
              action="Choose a plan"
              onAction={() =>
                f.teacherSlug
                  ? router.push(`/tutor/${f.teacherSlug}` as any)
                  : router.push("/one-on-one" as any)
              }
            />
          ))}

          {(packages?.packages ?? []).length > 0 && (
            <Section title="Weekly plans">
              {packages!.packages.map((p) => {
                const due = p.status === "past_due" && p.renewal?.status === "failed";
                const toPick = p.waitingCredits.length;
                return (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => router.push(`/user/live-plan/${p.id}` as any)}
                    className="mb-3 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
                  >
                    <View className="flex-row items-center">
                      <Text className="flex-1 font-extrabold text-ink dark:text-white">
                        {p.teacher.displayName}
                      </Text>
                      <Feather name="chevron-right" size={18} color="#7C8396" />
                    </View>
                    <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                      {p.classesPerWeek} a week, {p.classMinutes} min
                    </Text>
                    {due ? (
                      <Text className="mt-1 text-sm font-bold text-rose dark:text-rose-light">
                        Payment due - open to pay and keep your class times
                      </Text>
                    ) : toPick > 0 ? (
                      <Text className="mt-1 text-sm font-bold text-primary-deep dark:text-primary-light">
                        {toPick} paid class{toPick > 1 ? "es" : ""} to book - pick times
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </Section>
          )}

          {!!packages && packages.balance > 0 && (
            <Text className="mt-4 text-sm font-bold text-ink dark:text-night-soft">
              Live class balance: {formatRupees(packages.balance)}
            </Text>
          )}

          {bookings.length > 0 && (
            <Section title="1:1 classes">
              {bookings.map((b) => {
                const open = joinOpen(b.scheduledAt, b.durationMinutes, now);
                const started = new Date(b.scheduledAt).getTime() <= now;
                return (
                  <ClassCard
                    key={b.id}
                    tag={b.kind === "trial" ? "Trial" : "1:1"}
                    title={`${classLengthName(b.durationMinutes)} with ${b.teacherName}`}
                    when={`${formatDayTime(b.scheduledAt)} - ${b.durationMinutes} min`}
                    joinable={open}
                    onJoin={() => join("booking", b.id)}
                    move={!started && b.freeChange ? () => setMoving(b) : undefined}
                    secondary={!started ? "Cancel" : undefined}
                    onSecondary={() => setCancelling(b)}
                  />
                );
              })}
            </Section>
          )}

          {timetable.length > 0 && (
            <Section title="Live course classes">
              {timetable.map((t) => (
                <ClassCard
                  key={t.classId}
                  tag="Live course"
                  title={t.title}
                  subtitle={t.courseTitle}
                  when={`${formatDayTime(t.startTime)} - ${t.durationMinutes} min`}
                  joinable={joinOpen(t.startTime, t.durationMinutes, now)}
                  onJoin={() => join("group", t.classId)}
                />
              ))}
            </Section>
          )}

          {past.length > 0 && (
            <Section title="Past 1:1 classes">
              {past.map((b) => (
                <View
                  key={b.id}
                  className="mb-3 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
                >
                  <Text className="font-extrabold text-ink dark:text-white" numberOfLines={1}>
                    {classLengthName(b.durationMinutes)} with {b.teacherName}
                  </Text>
                  <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                    {formatDayTime(b.scheduledAt)} - {pastStatus(b)}
                  </Text>
                  {b.issue ? (
                    <Text className="mt-2 text-sm font-bold text-ink dark:text-night-soft">
                      {b.issue.resolution
                        ? `Report resolved: ${b.issue.resolution}`
                        : "Reported - Testkart is looking into it"}
                    </Text>
                  ) : b.canReport ? (
                    <TouchableOpacity onPress={() => setReporting(b)} className="mt-2 self-start">
                      <Text className="font-bold text-primary-deep dark:text-primary-light">
                        Teacher did not take this class? Report it
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </Section>
          )}

          {courses.length > 0 && (
            <Section title="My live courses">
              {courses.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => router.push(`/live-courses/${c.slug}` as any)}
                  className="mb-3 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
                >
                  <Text className="font-extrabold text-ink dark:text-white" numberOfLines={2}>
                    {c.title}
                  </Text>
                  <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                    {c.teacher.name} - {c.classesAttended} of {c.classesHeld} classes attended
                  </Text>
                  {c.nextClass && (
                    <Text className="mt-1 text-sm font-bold text-ink dark:text-night-soft">
                      Next: {formatDayTime(c.nextClass.startTime)}
                    </Text>
                  )}
                </TouchableOpacity>
              ))}
            </Section>
          )}

          {empty && !error && (
            <View className="flex-1 items-center justify-center py-12">
              <View className="w-14 h-14 rounded-full bg-primary-tint dark:bg-primary-night items-center justify-center">
                <Feather name="video" size={24} color="#3A9590" />
              </View>
              <Text className="mt-4 text-lg font-extrabold text-ink dark:text-white">
                No live classes yet
              </Text>
              <Text className="mt-1 text-sm text-center text-ink-soft dark:text-night-soft">
                Book a 1:1 trial with a tutor or join a live course.
              </Text>
              <View className="flex-row gap-3 mt-5">
                <TouchableOpacity
                  onPress={() => router.push("/one-on-one" as any)}
                  className="px-5 h-11 rounded-lg items-center justify-center bg-primary-deep"
                >
                  <Text className="text-white font-bold">Find a tutor</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => router.push("/live-courses" as any)}
                  className="px-5 h-11 rounded-lg items-center justify-center border border-line dark:border-night-line"
                >
                  <Text className="text-ink dark:text-night-soft font-bold">
                    Live courses
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mt-7">
      <Text className="mb-3 text-lg font-extrabold text-ink dark:text-white">{title}</Text>
      {children}
    </View>
  );
}

function Callout({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: "repeat" | "calendar";
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <View className="mt-4 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4">
      <View className="flex-row items-center">
        <Feather name={icon} size={16} color="#3A9590" />
        <Text className="ml-2 font-extrabold text-ink dark:text-white flex-1">{title}</Text>
      </View>
      <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">{text}</Text>
      <TouchableOpacity onPress={onAction} className="mt-3 self-start">
        <Text className="font-bold text-primary-deep dark:text-primary-light">{action}</Text>
      </TouchableOpacity>
    </View>
  );
}

function ClassCard({
  tag,
  title,
  subtitle,
  when,
  joinable,
  onJoin,
  move,
  secondary,
  onSecondary,
}: {
  tag: string;
  title: string;
  subtitle?: string;
  when: string;
  joinable: boolean;
  onJoin: () => void;
  move?: () => void;
  secondary?: string;
  onSecondary?: () => void;
}) {
  return (
    <View className="mb-3 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4">
      <View className="self-start px-2 py-0.5 rounded-md bg-peach-tint dark:bg-peach-night">
        <Text className="text-[11px] font-extrabold uppercase tracking-wide text-peach dark:text-peach-light">
          {tag}
        </Text>
      </View>
      <Text className="mt-2 font-extrabold text-ink dark:text-white" numberOfLines={2}>
        {title}
      </Text>
      {!!subtitle && (
        <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft" numberOfLines={1}>
          {subtitle}
        </Text>
      )}
      <Text className="mt-1 text-sm font-bold text-ink dark:text-night-soft">{when}</Text>
      <View className="mt-3 flex-row items-center gap-3">
        <TouchableOpacity
          onPress={onJoin}
          disabled={!joinable}
          className={`px-4 h-10 rounded-lg items-center justify-center ${joinable ? "bg-primary-deep" : "bg-sand dark:bg-night"}`}
        >
          <Text
            className={`font-bold ${joinable ? "text-white" : "text-ink-soft dark:text-night-soft"}`}
          >
            {joinable ? "Join class" : "Join opens 10 min before"}
          </Text>
        </TouchableOpacity>
        {!!move && (
          <TouchableOpacity onPress={move} className="px-3 h-10 justify-center">
            <Text className="font-bold text-primary-deep dark:text-primary-light">Move</Text>
          </TouchableOpacity>
        )}
        {!!secondary && (
          <TouchableOpacity onPress={onSecondary} className="px-3 h-10 justify-center">
            <Text className="font-bold text-red-700 dark:text-red-400">{secondary}</Text>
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
            ? "The class is back in your plan. Pick a new time on the website."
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

const pastStatus = (b: LiveBooking) => {
  if (b.status === "completed") return "Done";
  if (b.status === "no_show") {
    return b.noShowParty === "teacher" ? "Teacher did not join" : "Marked as missed";
  }
  if (b.status === "cancelled") return "Cancelled";
  return "Ended";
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
