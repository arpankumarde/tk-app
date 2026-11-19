import CashfreeCheckout, { type CashfreeOutcome } from "@/components/CashfreeCheckout";
import DetailHeader from "@/components/DetailHeader";
import LivePlanScheduler from "@/components/LivePlanScheduler";
import { useAuth } from "@/context/AuthContext";
import type { CashfreeSession, LivePackagesPayload } from "@/types/live";
import {
  classLengthName,
  formatDay,
  formatDayTime,
  formatRupees,
  liveGet,
  livePost,
} from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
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

// One weekly 1:1 plan: pick times for its paid classes, pay a renewal whose
// autopay failed, change the next 4 weeks, or cancel. Mirrors the web's
// LivePackagesPanel package card.
export default function LivePlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const [data, setData] = useState<LivePackagesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [session, setSession] = useState<CashfreeSession | null>(null);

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

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night">
        <DetailHeader title="Weekly plan" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3A9590" />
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

  return (
    <SafeAreaView edges={["top", "left", "right"]} className="flex-1 bg-paper dark:bg-night">
      <DetailHeader title="Weekly plan" />
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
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
        <View className="flex-row items-start">
          <View className="flex-1">
            <Text className="text-2xl font-extrabold text-ink dark:text-white">
              {pkg.teacher.displayName}
            </Text>
            <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">
              {pkg.classesPerWeek} a week, {classLengthName(pkg.classMinutes).toLowerCase()} ({pkg.classMinutes} min),{" "}
              {formatRupees(pkg.pricePerClass)} a class
            </Text>
          </View>
          <View
            className={`px-2.5 py-1 rounded-md ${due ? "bg-rose-tint dark:bg-rose-night" : "bg-mint-tint dark:bg-mint-night"}`}
          >
            <Text
              className={`text-xs font-extrabold ${due ? "text-rose dark:text-rose-light" : "text-mint dark:text-mint-light"}`}
            >
              {due ? "Payment due" : "Active"}
            </Text>
          </View>
        </View>

        {due && (
          <View className="mt-4 rounded-xl border border-rose-blob dark:border-night-line bg-rose-tint dark:bg-rose-night p-4">
            <View className="flex-row">
              <Feather name="alert-triangle" size={16} color="#9B3559" style={{ marginTop: 2 }} />
              <Text className="ml-2 flex-1 text-sm leading-5 text-ink dark:text-white">
                Autopay did not go through{due.failureReason ? ` (${due.failureReason})` : ""}. Pay{" "}
                {formatRupees(due.amount)}
                {due.graceUntil ? ` by ${formatDay(due.graceUntil)}` : ""} to keep your class times.
              </Text>
            </View>
            <TouchableOpacity
              onPress={payNow}
              disabled={busy === "pay"}
              className="mt-3 self-start px-5 h-10 rounded-lg items-center justify-center bg-primary-deep"
            >
              {busy === "pay" ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="font-bold text-white">Pay now</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        <View className="mt-4 flex-row gap-2">
          <Stat label="Booked" value={String(pkg.upcoming.length)} />
          <Stat label="To schedule" value={String(waiting)} />
          <Stat label="Done" value={String(pkg.heldCount)} />
          <Stat
            label={pkg.autoRenew ? "Renews" : "Ends"}
            value={pkg.cycle ? formatDay(pkg.cycle.endsAt).replace(/^\w+, /, "") : "-"}
          />
        </View>

        {waiting > 0 && (
          <View className="mt-6 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4">
            <LivePlanScheduler key={waiting} pkg={pkg} token={token} onBooked={() => load()} />
            <TouchableOpacity onPress={moveToBalance} disabled={!!busy} className="mt-4 self-center">
              <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">
                Move one class to my balance instead
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {pkg.upcoming.length > 0 && (
          <View className="mt-6">
            <Text className="mb-2 text-lg font-extrabold text-ink dark:text-white">Booked classes</Text>
            {pkg.upcoming.map((b) => (
              <View
                key={b.bookingId}
                className="mb-2 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4"
              >
                <Text className="font-bold text-ink dark:text-white">{formatDayTime(b.scheduledAt)}</Text>
                <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
                  {b.durationMinutes} min
                  {b.freeChange ? " - can still be cancelled free" : ""}
                </Text>
              </View>
            ))}
            <TouchableOpacity onPress={() => router.push("/user/live-teaching" as any)} className="mt-1">
              <Text className="font-bold text-primary-deep dark:text-primary-light">
                Join or cancel classes in My live classes
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View className="mt-7 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised">
          <View className="flex-row items-center justify-between p-4 border-b border-line dark:border-night-line">
            <View className="flex-1 pr-3">
              <Text className="font-bold text-ink dark:text-white">Renew by autopay</Text>
              <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">
                {pkg.autoRenew
                  ? `Every 4 weeks${pkg.cycle ? `, next on ${formatDay(pkg.cycle.endsAt)}` : ""}.`
                  : "The plan ends with these 4 weeks."}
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
          <View className="p-4 border-b border-line dark:border-night-line">
            <Text className="font-bold text-ink dark:text-white">Classes a week, next 4 weeks</Text>
            <View className="mt-3 flex-row gap-2">
              {perWeekOptions.map((n) => {
                const on = n === nextPerWeek;
                return (
                  <TouchableOpacity
                    key={n}
                    disabled={!pkg.autoRenew || busy === "save" || on}
                    onPress={() => save({ nextClassesPerWeek: n }, "Saved for your next 4 weeks.")}
                    className={`flex-1 h-10 rounded-lg items-center justify-center border ${
                      on
                        ? "bg-primary-deep border-primary-deep"
                        : pkg.autoRenew
                          ? "bg-white dark:bg-night border-line dark:border-night-line"
                          : "bg-sand dark:bg-night border-line dark:border-night-line"
                    }`}
                  >
                    <Text className={`font-bold ${on ? "text-white" : "text-ink dark:text-white"}`}>{n}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {!pkg.autoRenew && (
              <Text className="mt-2 text-xs text-ink-soft dark:text-night-soft">
                Turn on autopay renewal to change the next 4 weeks.
              </Text>
            )}
          </View>
          <TouchableOpacity onPress={cancelPlan} disabled={!!busy} className="p-4">
            <Text className="font-bold text-red-700 dark:text-red-400">Cancel plan</Text>
          </TouchableOpacity>
        </View>

        {!!data && data.balance > 0 && (
          <Text className="mt-4 text-sm text-ink-soft dark:text-night-soft">
            Live class balance: {formatRupees(data.balance)}
          </Text>
        )}
      </ScrollView>

      <CashfreeCheckout session={session} token={token} onDone={onPaid} />
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised py-3 items-center">
      <Text className="text-lg font-extrabold text-ink dark:text-white">{value}</Text>
      <Text className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-soft dark:text-night-soft">
        {label}
      </Text>
    </View>
  );
}
