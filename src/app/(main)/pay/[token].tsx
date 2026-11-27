import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import DetailHeader from "@/components/DetailHeader";
import PayuSheet from "@/components/PayuSheet";
import { formatAmount } from "@/utils/money";
import { clientHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

type PayLinkStatus = "open" | "paid" | "expired" | "nothing_to_pay";

interface PayLinkInfo {
  status: PayLinkStatus;
  studentName: string;
  maskedPhone: string | null;
  items: { title: string; kind: "test" | "course" | "digitalProduct"; price: number }[];
  listTotal: number;
  discount: number;
  amount: number;
  expiresAt: string;
}

const KIND_LABEL: Record<PayLinkInfo["items"][number]["kind"], string> = {
  test: "Test series",
  course: "Course",
  digitalProduct: "Study notes",
};

const CLOSED: Record<Exclude<PayLinkStatus, "open">, { icon: FeatherIconName; title: string; body: string }> = {
  paid: { icon: "check-circle", title: "Paid", body: "This order is paid. The items are in the student's account." },
  expired: { icon: "clock", title: "Link expired", body: "Ask Testkart support for a new payment link." },
  nothing_to_pay: { icon: "info", title: "Nothing to pay", body: "The student already has everything in this link." },
};

/**
 * A payment link Testkart sends a student (testkart.in/pay/<token>). Anyone with
 * the link can pay; paying never signs the payer in. PayU runs from the server's
 * pay-link/redirect page, and the link's status is read again afterwards.
 */
export default function PayLinkScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [info, setInfo] = useState<PayLinkInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/_api/pay-link/info?token=${encodeURIComponent(token ?? "")}`);
      const data = await res.json().catch(() => null);
      const payload = data?.json || data;
      if (!res.ok || !payload || payload.error) {
        setError(typeof payload?.error === "string" ? payload.error : "Could not load this link.");
      } else {
        setInfo(payload as PayLinkInfo);
      }
    } catch {
      setError("Could not load this link. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const closed = info && info.status !== "open" ? CLOSED[info.status] : null;

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} className="flex-1 bg-paper dark:bg-night">
      <DetailHeader title="Payment link" />
      {loading && !info ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3A9590" />
        </View>
      ) : error || !info ? (
        <View className="flex-1 items-center justify-center px-8">
          <Feather name="alert-circle" size={40} color="#A9B0C2" />
          <Text className="mt-3 text-base font-bold text-ink dark:text-white text-center">{error}</Text>
          <TouchableOpacity onPress={load} className="mt-5 bg-primary-deep rounded-2xl px-6 py-3">
            <Text className="text-white font-extrabold">Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 24 }}>
          <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">For</Text>
          <Text className="text-2xl font-extrabold text-ink dark:text-white">{info.studentName}</Text>
          {info.maskedPhone ? (
            <Text className="text-sm font-bold text-ink-soft dark:text-night-soft mt-0.5">{info.maskedPhone}</Text>
          ) : null}

          <View className="mt-6 bg-white dark:bg-night-raised rounded-2xl border border-line dark:border-night-line p-5">
            {info.items.map((item, index) => (
              <View
                key={`${item.kind}-${index}`}
                className={`flex-row items-start justify-between ${index > 0 ? "mt-4" : ""}`}
              >
                <View className="flex-1 mr-3">
                  <Text className="text-base font-bold text-ink dark:text-white">{item.title}</Text>
                  <Text className="text-xs font-bold text-ink-soft dark:text-night-soft mt-0.5">
                    {KIND_LABEL[item.kind]}
                  </Text>
                </View>
                <Text className="text-base font-bold text-ink dark:text-white">{formatAmount(item.price)}</Text>
              </View>
            ))}
            {info.discount > 0 && (
              <View className="flex-row justify-between mt-4 pt-4 border-t border-line dark:border-night-line">
                <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">Discount</Text>
                <Text className="text-sm font-bold text-mint dark:text-mint-light">-{formatAmount(info.discount)}</Text>
              </View>
            )}
            <View className="flex-row justify-between mt-4 pt-4 border-t border-line dark:border-night-line">
              <Text className="text-base font-extrabold text-ink dark:text-white">To pay</Text>
              <Text className="text-xl font-extrabold text-primary-deep dark:text-primary-light">
                {formatAmount(info.amount)}
              </Text>
            </View>
          </View>

          {closed ? (
            <View className="mt-6 flex-row items-start rounded-2xl border border-line dark:border-night-line bg-sand dark:bg-night-raised p-4">
              <Feather name={closed.icon} size={18} color="#1F5C63" style={{ marginTop: 1 }} />
              <View className="flex-1 ml-3">
                <Text className="text-base font-extrabold text-ink dark:text-white">{closed.title}</Text>
                <Text className="text-sm font-bold text-ink-soft dark:text-night-soft mt-0.5">{closed.body}</Text>
              </View>
            </View>
          ) : (
            <>
              <TouchableOpacity
                onPress={() => setPaying(true)}
                activeOpacity={0.85}
                className="mt-6 bg-primary-deep rounded-2xl py-4 items-center"
              >
                <Text className="text-white font-extrabold text-base">Pay {formatAmount(info.amount)}</Text>
              </TouchableOpacity>
              <Text className="mt-3 text-xs font-bold text-ink-soft dark:text-night-soft text-center">
                Link valid until{" "}
                {new Date(info.expiresAt).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </Text>
            </>
          )}

          <TouchableOpacity onPress={() => router.replace("/")} className="mt-6 items-center py-2">
            <Text className="text-base font-bold text-primary-deep dark:text-primary-light">Go to home</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      <PayuSheet
        source={
          paying
            ? {
                uri: `${BASE_URL}/_api/pay-link/redirect?token=${encodeURIComponent(token ?? "")}`,
                headers: clientHeaders(),
              }
            : null
        }
        onDone={() => {
          setPaying(false);
          load();
        }}
      />
    </SafeAreaView>
  );
}
