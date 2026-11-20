import CashfreeCheckout, { type CashfreeOutcome } from "@/components/CashfreeCheckout";
import DetailHeader from "@/components/DetailHeader";
import LivePlanScheduler, {
  type ScheduleResult,
  type SchedulerHandle,
  type SchedulerSelection,
} from "@/components/LivePlanScheduler";
import { useAuth } from "@/context/AuthContext";
import type { CashfreeSession, LivePackagesPayload } from "@/types/live";
import {
  formatDay,
  formatDayTime,
  formatRupees,
  liveGet,
  livePost,
} from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const PACKAGE_MAX_CLASSES_PER_WEEK = 6;
// A plan paid a moment ago can take a few seconds to show as active.
const NEW_PLAN_CHECKS = 5;
const NEW_PLAN_CHECK_GAP_MS = 4000;

type Notice = { tone: "good" | "warn"; title: string; text: string; allBooked: boolean };

const bookedText = (times: string[]) =>
  times
    .slice()
    .sort()
    .map((t) => formatDayTime(t))
    .join("\n");

// One weekly 1:1 plan: pick times for its paid classes, pay a renewal whose
// autopay failed, change the next 4 weeks, or cancel. Mirrors the web's
// LivePackagesPanel package card. Picked times are booked from the sticky bar
// at the bottom, and the result shows as a notice at the top of the page.
export default function LivePlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const [data, setData] = useState<LivePackagesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [session, setSession] = useState<CashfreeSession | null>(null);
  const [selection, setSelection] = useState<SchedulerSelection | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [checks, setChecks] = useState(0);
  const scheduler = useRef<SchedulerHandle>(null);
  const scroll = useRef<ScrollView>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const next = await liveGet<LivePackagesPayload>("mentorship/packages/list", token);
      setData(next);
      setError(null);
    } catch (e: any) {
      setError(e?.message || "Could not load your plan.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const pkg = data?.packages.find((p) => p.id === id) ?? null;
  const waitingForPlan = !loading && !!data && !pkg && checks < NEW_PLAN_CHECKS;

  useEffect(() => {
    if (!waitingForPlan) return;
    const timer = setTimeout(() => {
      setChecks((n) => n + 1);
      load();
    }, NEW_PLAN_CHECK_GAP_MS);
    return () => clearTimeout(timer);
  }, [waitingForPlan, checks, load]);

  const onBooked = (r: ScheduleResult) => {
    const n = r.booked.length;
    const lines = [bookedText(r.booked)];
    if (r.skipped.length > 0) {
      const k = r.skipped.length;
      lines.push(
        `${k} time${k === 1 ? " was" : "s were"} just taken by someone else. Pick ${k === 1 ? "another" : "others"} below.`,
      );
    } else if (r.waiting > 0) {
      lines.push(
        `${r.waiting} paid class${r.waiting === 1 ? " still needs" : "es still need"} a time.`,
      );
    }
    setNotice({
      tone: n > 0 ? "good" : "warn",
      title:
        n === 0
          ? "Those times were just taken"
          : r.waiting === 0
            ? "All your classes are booked"
            : `${n} class${n === 1 ? "" : "es"} booked`,
      text: lines.filter(Boolean).join("\n\n"),
      allBooked: r.waiting === 0,
    });
    scroll.current?.scrollTo({ y: 0, animated: true });
    load();
  };

  const run = async (key: string, fn: () => Promise<string | null>) => {
    setBusy(key);
    try {
      const message = await fn();
      if (message) Alert.alert("Done", message);
      await load();
    } catch (e: any) {
      Alert.alert("Could not save", e?.message || "Please try again.");
    } finally {
      setBusy(null);
    }
  };

  if (loading || waitingForPlan) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night">
        <DetailHeader title="Weekly plan" />
        <View className="flex-1 items-center justify-center px-8">
          <ActivityIndicator size="large" color="#3A9590" />
          {waitingForPlan && (
            <Text className="mt-4 text-base font-bold text-ink dark:text-white text-center">
              Setting up your plan...
            </Text>
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (!pkg || !token) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night">
        <DetailHeader title="Weekly plan" />
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-base font-bold text-ink dark:text-white text-center">
            {error ||
              "This plan is not active. If you just paid, your bank may still be confirming autopay; check again in a minute."}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setLoading(true);
              setChecks(0);
              load();
            }}
            className="mt-5 px-5 h-11 rounded-lg items-center justify-center bg-primary-deep"
          >
            <Text className="text-white font-bold">Check again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const waiting = pkg.waitingCredits.length;
  const due = pkg.status === "past_due" && pkg.renewal?.status === "failed" ? pkg.renewal : null;
  const nextPerWeek = pkg.nextClassesPerWeek ?? pkg.classesPerWeek;
  const perWeekOptions = Array.from(
    { length: Math.min(Math.max(pkg.maxClassesPerWeek, pkg.classesPerWeek), PACKAGE_MAX_CLASSES_PER_WEEK) },
    (_, i) => i + 1,
  );

  const payNow = () =>
    run("pay", async () => {
      const r = await livePost<{ kind: "checkout"; session: CashfreeSession } | { kind: "completed" }>(
        "mentorship/packages/pay-now",
        { packageId: pkg.id },
        token,
      );
      if (r.kind === "completed") return "Paid from your balance. Your classes are booked.";
      setSession(r.session);
      return null;
    });

  const onPaid = (outcome: CashfreeOutcome) => {
    setSession(null);
    Alert.alert(
      outcome.status === "completed"
        ? "Payment done"
        : outcome.status === "pending"
          ? "Payment being confirmed"
          : "Payment not completed",
      outcome.status === "completed" ? "Your plan continues and your class times are kept." : outcome.message,
    );
    load();
  };

  const save = (input: { autoRenew?: boolean; nextClassesPerWeek?: number }, done: string) =>
    run("save", async () => {
      await livePost("mentorship/packages/update", { packageId: pkg.id, ...input }, token);
      return done;
    });

  const moveToBalance = () =>
    Alert.alert(
      "Move one class to your balance?",
      "One paid class leaves this plan and its price goes to your live class balance, to use with any teacher.",
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Move to balance",
          onPress: () =>
            run("release", async () => {
              const r = await livePost<{ released: number }>(
                "mentorship/credits/release",
                { creditId: pkg.waitingCredits[0].id },
                token,
              );
              return `${formatRupees(r.released)} moved to your live class balance.`;
            }),
        },
      ],
    );

  const cancelPlan = () =>
    Alert.alert(
      `Cancel your plan with ${pkg.teacher.displayName}?`,
      "Classes more than 6 hours away are cancelled and their money goes to your live class balance, to use with any teacher. Classes within 6 hours still go ahead. Autopay stops.",
      [
        { text: "Keep plan", style: "cancel" },
        {
          text: "Cancel plan",
          style: "destructive",
          onPress: () =>
            run("cancel", async () => {
              const r = await livePost<{ released: number }>(
                "mentorship/packages/cancel",
                { packageId: pkg.id },
                token,
              );
              router.replace("/user/live-teaching" as any);
              return r.released > 0
                ? `Plan cancelled. ${formatRupees(r.released)} is in your live class balance.`
                : "Plan cancelled.";
            }),
        },
      ],
    );

  const picked = selection?.count ?? 0;
  const ends = pkg.cycle ? formatDay(pkg.cycle.endsAt).replace(/^\w+, /, "") : "-";

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} className="flex-1 bg-paper dark:bg-night">
      <DetailHeader title="Weekly plan" />
      <ScrollView
        ref={scroll}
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
        <View className="rounded-[28px] bg-sage-tint dark:bg-night-raised">
          <View className="flex-row items-center px-5 pt-5">
            <View className="w-12 h-12 rounded-2xl bg-white dark:bg-night items-center justify-center">
              <Text className="text-lg font-bold text-sage dark:text-sage-light">
                {pkg.teacher.displayName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View className="ml-4 flex-1">
              <Text className="text-[22px] font-bold text-ink dark:text-white" numberOfLines={1}>
                {pkg.teacher.displayName}
              </Text>
              <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                {pkg.classesPerWeek} a week - {pkg.classMinutes} min - {formatRupees(pkg.pricePerClass)}
              </Text>
            </View>
            <View
              className={`px-2.5 py-1 rounded-full ${due ? "bg-rose-tint dark:bg-rose-night" : "bg-white dark:bg-night"}`}
            >
              <Text
                className={`text-xs font-semibold ${due ? "text-rose dark:text-rose-light" : "text-sage dark:text-sage-light"}`}
              >
                {due ? "Payment due" : "Active"}
              </Text>
            </View>
          </View>
          <View className="mx-5 mt-4 border-t border-dashed border-mint-blob dark:border-night-line" />
          <View className="flex-row px-2 py-4">
            <Stat label="Booked" value={String(pkg.upcoming.length)} />
            <Stat label="To book" value={String(waiting)} highlight={waiting > 0} />
            <Stat label="Done" value={String(pkg.heldCount)} />
            <Stat label={pkg.autoRenew ? "Renews" : "Ends"} value={ends} />
          </View>
        </View>

        {!!notice && (
          <View
            className={`mt-4 rounded-3xl p-4 ${
              notice.tone === "good" ? "bg-mint-tint dark:bg-mint-night" : "bg-butter-tint dark:bg-butter-night"
            }`}
          >
            <View className="flex-row items-start">
              <Feather
                name={notice.tone === "good" ? "check-circle" : "alert-circle"}
                size={20}
                color={notice.tone === "good" ? "#1E6B4F" : "#8F4E0E"}
              />
              <View className="ml-3 flex-1">
                <Text className="text-[15px] font-semibold text-ink dark:text-white">{notice.title}</Text>
                {!!notice.text && (
                  <Text className="mt-1 text-sm leading-5 text-ink-soft dark:text-night-soft">{notice.text}</Text>
                )}
              </View>
              <TouchableOpacity
                onPress={() => setNotice(null)}
                accessibilityLabel="Dismiss"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Feather name="x" size={18} color="#4A5063" />
              </TouchableOpacity>
            </View>
            {notice.allBooked && (
              <TouchableOpacity
                onPress={() => router.push("/user/live-teaching" as any)}
                className="mt-3 self-start flex-row items-center px-4 h-10 rounded-full bg-primary-deep"
              >
                <Feather name="video" size={15} color="#FFFFFF" />
                <Text className="ml-2 font-semibold text-white">My live classes</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {due && (
          <View className="mt-4 flex-row items-center rounded-3xl bg-rose-tint dark:bg-rose-night p-4">
            <Feather name="alert-triangle" size={20} color="#9B3559" />
            <View className="ml-3 flex-1">
              <Text className="text-[15px] font-semibold text-ink dark:text-white">
                Autopay failed - {formatRupees(due.amount)}
              </Text>
              {!!due.graceUntil && (
                <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                  Pay by {formatDay(due.graceUntil)} to keep your times
                </Text>
              )}
            </View>
            <TouchableOpacity
              onPress={payNow}
              disabled={busy === "pay"}
              className="ml-3 px-4 h-10 rounded-full items-center justify-center bg-primary-deep"
            >
              {busy === "pay" ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="font-semibold text-white">Pay now</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {waiting > 0 && (
          <View className="mt-4 rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4">
            <LivePlanScheduler
              key={waiting}
              ref={scheduler}
              pkg={pkg}
              token={token}
              onSelection={setSelection}
              onBooked={onBooked}
            />
          </View>
        )}

        {pkg.upcoming.length > 0 && (
          <>
            <Text className="mt-8 mb-3 px-1 text-[22px] font-bold text-ink dark:text-white">Booked</Text>
            <View className="rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised overflow-hidden">
              {pkg.upcoming.map((b, i) => (
                <View
                  key={b.bookingId}
                  className={`flex-row items-center px-4 py-3.5 ${i > 0 ? "border-t border-line dark:border-night-line" : ""}`}
                >
                  <View className="w-11 h-11 rounded-2xl bg-peach-tint dark:bg-peach-night items-center justify-center">
                    <Feather name="calendar" size={18} color="#B23A1C" />
                  </View>
                  <Text className="ml-3 flex-1 text-[15px] font-semibold text-ink dark:text-white">
                    {formatDayTime(b.scheduledAt)}
                  </Text>
                  <Text className="text-sm text-ink-soft dark:text-night-soft">{b.durationMinutes} min</Text>
                </View>
              ))}
              <TouchableOpacity
                onPress={() => router.push("/user/live-teaching" as any)}
                className="flex-row items-center px-4 py-3.5 border-t border-line dark:border-night-line"
              >
                <Feather name="video" size={18} color="#1F5C63" />
                <Text className="ml-3 flex-1 text-[15px] font-semibold text-primary-deep dark:text-primary-light">
                  Join, move or cancel
                </Text>
                <Feather name="chevron-right" size={20} color="#7C8396" />
              </TouchableOpacity>
            </View>
          </>
        )}

        <Text className="mt-8 mb-3 px-1 text-[22px] font-bold text-ink dark:text-white">Settings</Text>
        <View className="rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised overflow-hidden">
          <View className="flex-row items-center px-4 py-3.5">
            <Feather name="refresh-cw" size={19} color="#21283B" />
            <View className="ml-4 flex-1">
              <Text className="text-[15px] font-semibold text-ink dark:text-white">Autopay</Text>
              <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">
                {pkg.autoRenew ? `Renews ${ends}` : `Ends ${ends}`}
              </Text>
            </View>
            <Switch
              value={pkg.autoRenew}
              disabled={busy === "save"}
              onValueChange={(v) =>
                save({ autoRenew: v }, v ? "Autopay renewal is on." : "Autopay renewal is off.")
              }
              trackColor={{ true: "#1F5C63", false: "#C9CDD6" }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View className="px-4 py-3.5 border-t border-line dark:border-night-line">
            <View className="flex-row items-center">
              <Feather name="layers" size={19} color="#21283B" />
              <Text className="ml-4 flex-1 text-[15px] font-semibold text-ink dark:text-white">
                Classes a week
              </Text>
              <Text className="text-xs text-ink-soft dark:text-night-soft">From next renewal</Text>
            </View>
            <View className="mt-3 ml-9 flex-row" style={{ gap: 8 }}>
              {perWeekOptions.map((n) => {
                const on = n === nextPerWeek;
                return (
                  <TouchableOpacity
                    key={n}
                    disabled={!pkg.autoRenew || busy === "save" || on}
                    onPress={() => save({ nextClassesPerWeek: n }, "Saved for your next 4 weeks.")}
                    className={`w-10 h-10 rounded-full items-center justify-center ${
                      on ? "bg-primary-deep" : "bg-sand dark:bg-night"
                    } ${!pkg.autoRenew && !on ? "opacity-50" : ""}`}
                  >
                    <Text className={`font-semibold ${on ? "text-white" : "text-ink dark:text-white"}`}>{n}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          {waiting > 0 && (
            <SettingRow icon="corner-up-left" label="Move a class to balance" onPress={moveToBalance} disabled={!!busy} />
          )}
          <SettingRow icon="x-circle" label="Cancel plan" onPress={cancelPlan} disabled={!!busy} danger />
        </View>
      </ScrollView>

      {waiting > 0 && (
        <View className="px-4 pt-3 pb-3 border-t border-line dark:border-night-line bg-white dark:bg-night-raised">
          <View className="flex-row items-center">
            <View className="flex-1 pr-3">
              <Text className="text-[15px] font-semibold text-ink dark:text-white">
                {picked} of {waiting} picked
              </Text>
              <View className="mt-2 h-1.5 rounded-full bg-sand dark:bg-night overflow-hidden">
                <View
                  className="h-full rounded-full bg-primary-deep"
                  style={{ width: `${Math.min(100, (picked / waiting) * 100)}%` }}
                />
              </View>
            </View>
            <TouchableOpacity
              onPress={() => scheduler.current?.book()}
              disabled={!picked || selection?.booking}
              className={`flex-row items-center px-5 h-12 rounded-full ${picked ? "bg-primary-deep" : "bg-sand dark:bg-night"}`}
            >
              {selection?.booking ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Feather name="check" size={17} color={picked ? "#FFFFFF" : "#7C8396"} />
                  <Text
                    className={`ml-2 text-base font-semibold ${picked ? "text-white" : "text-ink-soft dark:text-night-soft"}`}
                  >
                    {picked ? `Book ${picked}` : "Book"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      <CashfreeCheckout session={session} token={token} onDone={onPaid} />
    </SafeAreaView>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View className="flex-1 items-center px-1">
      <Text
        numberOfLines={1}
        className={`text-[20px] font-semibold ${highlight ? "text-primary-deep dark:text-primary-light" : "text-ink dark:text-white"}`}
      >
        {value}
      </Text>
      <Text numberOfLines={1} className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">
        {label}
      </Text>
    </View>
  );
}

function SettingRow({
  icon,
  label,
  onPress,
  disabled,
  danger,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      className="flex-row items-center px-4 py-4 border-t border-line dark:border-night-line"
    >
      <Feather name={icon} size={19} color={danger ? "#B42318" : "#21283B"} />
      <Text
        className={`ml-4 flex-1 text-[15px] font-semibold ${danger ? "text-[#B42318] dark:text-[#F97066]" : "text-ink dark:text-white"}`}
      >
        {label}
      </Text>
      <Feather name="chevron-right" size={20} color="#7C8396" />
    </TouchableOpacity>
  );
}
