import CashfreeCheckout, { type CashfreeOutcome } from "@/components/CashfreeCheckout";
import { useAuth } from "@/context/AuthContext";
import { useLiveBookingGate } from "@/hooks/useLiveBookingGate";
import { usePurchaseDetailsGate } from "@/context/PurchaseDetailsContext";
import type { LivePrices, MandateSession } from "@/types/live";
import { classLengthName, formatRupees, livePost } from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from "react-native";

// helpers/liveLessonConfig and helpers/livePricing on the web.
const PACKAGE_WEEKS = 4;
const PACKAGE_MAX_CLASSES_PER_WEEK = 6;
const LENGTHS = [25, 50] as const;

const classPrice = (p: LivePrices, minutes: number) =>
  minutes <= 30 ? p.classShort : p.classFull;

// Pick classes a week and length, then set up autopay and pay the first 4
// weeks. Times are picked right after, on the plan screen.
export default function LivePlanBuilder({
  teacherId,
  teacherName,
  teacherSlug,
  prices,
  balance,
  maxClassesPerWeek,
}: {
  teacherId: number;
  teacherName: string;
  teacherSlug: string;
  prices: LivePrices;
  balance: number;
  maxClassesPerWeek: number;
}) {
  const { token } = useAuth();
  const ensureCanBook = useLiveBookingGate();
  const ensurePurchaseDetails = usePurchaseDetailsGate();
  const options = Array.from(
    { length: Math.max(0, Math.min(maxClassesPerWeek, PACKAGE_MAX_CLASSES_PER_WEEK)) },
    (_, i) => i + 1,
  );
  const [perWeek, setPerWeek] = useState(Math.min(2, Math.max(1, options.length)));
  const [minutes, setMinutes] = useState<number>(LENGTHS[LENGTHS.length - 1]);
  const [starting, setStarting] = useState(false);
  const [mandate, setMandate] = useState<MandateSession | null>(null);

  if (options.length === 0) {
    return (
      <View className="mx-5 mt-7 p-5 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised">
        <Text className="text-lg font-extrabold text-ink dark:text-white">
          No open hours right now
        </Text>
        <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">
          {teacherName} has not set any open hours for 1:1 classes. Please check back later.
        </Text>
      </View>
    );
  }

  const count = perWeek * PACKAGE_WEEKS;
  const price = classPrice(prices, minutes);
  const total = price * count;
  const fromBalance = Math.min(Math.max(balance, 0), total);
  const toPay = total - fromBalance;
  const mandateMax = price * PACKAGE_MAX_CLASSES_PER_WEEK * PACKAGE_WEEKS;

  const start = async () => {
    if (!(await ensureCanBook(`/tutor/${teacherSlug}`))) return;
    if (!(await ensurePurchaseDetails())) return;
    setStarting(true);
    try {
      const session = await livePost<MandateSession>(
        "mentorship/packages/checkout",
        { teacherId, classesPerWeek: perWeek, classMinutes: minutes },
        token!,
      );
      setMandate(session);
    } catch (e: any) {
      Alert.alert("Could not start the plan", e?.message || "Please try again.");
    } finally {
      setStarting(false);
    }
  };

  const onDone = (outcome: CashfreeOutcome) => {
    const packageId = mandate?.packageId;
    setMandate(null);
    if (outcome.status === "completed") {
      if (packageId) router.replace(`/user/live-plan/${packageId}` as any);
      return;
    }
    Alert.alert(
      outcome.status === "pending" ? "Autopay being confirmed" : "Plan not started",
      outcome.message,
      outcome.status === "pending"
        ? [{ text: "OK", onPress: () => router.push("/user/live-teaching" as any) }]
        : undefined,
    );
  };

  return (
    <View className="px-5 mt-7">
      <Text className="text-lg font-extrabold text-ink dark:text-white">
        Choose a weekly plan
      </Text>
      <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">
        {count} classes over 4 weeks, renewed by autopay. Pick your class times
        right after paying.
      </Text>

      <Text className="mt-5 mb-2 text-sm font-extrabold text-ink dark:text-white">
        Classes a week
      </Text>
      <View className="flex-row gap-2">
        {options.map((n) => {
          const on = n === perWeek;
          return (
            <TouchableOpacity
              key={n}
              onPress={() => setPerWeek(n)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              className={`flex-1 h-12 rounded-lg items-center justify-center border ${
                on
                  ? "bg-primary-deep border-primary-deep"
                  : "bg-white dark:bg-night-raised border-line dark:border-night-line"
              }`}
            >
              <Text className={`text-base font-extrabold ${on ? "text-white" : "text-ink dark:text-white"}`}>
                {n}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {options.length < PACKAGE_MAX_CLASSES_PER_WEEK && (
        <Text className="mt-2 text-xs text-ink-soft dark:text-night-soft">
          {teacherName} teaches on {options.length} day{options.length > 1 ? "s" : ""} a
          week, one class a day.
        </Text>
      )}

      <Text className="mt-5 mb-2 text-sm font-extrabold text-ink dark:text-white">
        Class length
      </Text>
      <View className="flex-row gap-3">
        {LENGTHS.map((m) => {
          const on = m === minutes;
          return (
            <TouchableOpacity
              key={m}
              onPress={() => setMinutes(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              className={`flex-1 rounded-xl border p-4 ${
                on
                  ? "border-primary-deep bg-primary-tint dark:border-primary-light dark:bg-primary-night"
                  : "border-line dark:border-night-line bg-white dark:bg-night-raised"
              }`}
            >
              <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">
                {classLengthName(m)} - {m} min
              </Text>
              <Text className="mt-1 text-lg font-extrabold text-ink dark:text-white">
                {formatRupees(classPrice(prices, m))}
                <Text className="text-sm font-bold text-ink-soft dark:text-night-soft"> a class</Text>
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View className="mt-5 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4">
        <Row label={`${count} classes over 4 weeks`} value={`${count} x ${formatRupees(price)}`} />
        {fromBalance > 0 && (
          <Row label="From your live class balance" value={`- ${formatRupees(fromBalance)}`} />
        )}
        <View className="mt-2 pt-2 border-t border-line dark:border-night-line">
          <Row label="Pay now" value={formatRupees(toPay)} strong />
        </View>
        <Text className="mt-2 text-xs leading-4 text-ink-soft dark:text-night-soft">
          Renews every 4 weeks for {formatRupees(total)} by autopay, at this price.
          Autopay limit {formatRupees(mandateMax)}.
        </Text>
      </View>

      <TouchableOpacity
        onPress={start}
        disabled={starting}
        className={`mt-5 py-3.5 rounded-lg items-center justify-center ${
          starting ? "bg-line dark:bg-night-raised" : "bg-primary-deep"
        }`}
      >
        {starting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text className="text-base font-extrabold text-white">
            {toPay > 0 ? `Pay ${formatRupees(toPay)} and set up autopay` : "Set up autopay"}
          </Text>
        )}
      </TouchableOpacity>
      <View className="mt-3 flex-row">
        <Feather name="shield" size={14} color="#3A9590" style={{ marginTop: 2 }} />
        <Text className="ml-2 flex-1 text-xs leading-4 text-ink-soft dark:text-night-soft">
          Cancel or move a class up to 6 hours before. Cancelled classes stay in
          your plan or go to your live class balance. Turn off autopay any time.
        </Text>
      </View>

      {token && <CashfreeCheckout mandate={mandate} token={token} onDone={onDone} />}
    </View>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row justify-between py-1">
      <Text
        className={`text-sm ${strong ? "font-extrabold text-ink dark:text-white" : "text-ink-soft dark:text-night-soft"}`}
      >
        {label}
      </Text>
      <Text
        className={`text-sm ${strong ? "font-extrabold text-ink dark:text-white" : "font-bold text-ink dark:text-night-soft"}`}
      >
        {value}
      </Text>
    </View>
  );
}
