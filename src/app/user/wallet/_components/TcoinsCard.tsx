import Blob from "@/components/Blob";
import { tintColors } from "@/constants/theme";
import type { TcoinsSummary } from "@/utils/tcoins";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Text, TouchableOpacity, View } from "react-native";

const coins = (n: number) => Math.floor(n).toLocaleString("en-IN");

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export const CoinBadge = ({ size = 44 }: { size?: number }) => (
  <View
    className="items-center justify-center rounded-full"
    style={{
      width: size,
      height: size,
      backgroundColor: "#F4DFA3",
      borderWidth: 2,
      borderColor: "#D9A93F",
    }}
  >
    <View
      className="items-center justify-center rounded-full"
      style={{ width: size - 12, height: size - 12, borderWidth: 1.5, borderColor: "#C9952E" }}
    >
      <Text style={{ color: "#8F4E0E", fontSize: size * 0.36, fontWeight: "800" }}>T</Text>
    </View>
  </View>
);

// The student's T-coins: the headline of the wallet, ahead of the cash balance.
export default function TcoinsCard({
  summary,
  onHowItWorks,
}: {
  summary: TcoinsSummary;
  onHowItWorks: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const butter = tintColors("butter", colorScheme);
  const mint = tintColors("mint", colorScheme);
  // Failed and cancelled orders never moved any coins, so they are left out.
  const recent = summary.history
    .filter(
      (h) =>
        (h.status === "completed" || h.status === "pending") &&
        (h.tcoinsCashback > 0 || h.tcoinsRedeemed > 0),
    )
    .slice(0, 3);

  return (
    <View>
      <View className="rounded-[28px] overflow-hidden" style={{ backgroundColor: butter.bg }}>
        <View style={{ position: "absolute", top: -34, right: -30 }}>
          <Blob size={130} variant={1} color={butter.blob} />
        </View>
        <View style={{ position: "absolute", top: 70, right: 58 }}>
          <Blob size={46} variant={3} color={tintColors("peach", colorScheme).blob} />
        </View>

        <View className="px-5 pt-5 flex-row items-center">
          <CoinBadge />
          <View className="ml-3 flex-1">
            <Text className="text-[13px] font-extrabold" style={{ color: butter.fg }}>
              Your T-coins
            </Text>
            <Text className="text-xs text-ink-soft dark:text-night-soft">1 T-coin = ₹1 off</Text>
          </View>
        </View>

        <View className="px-5 mt-3 flex-row items-end">
          <Text className="text-[52px] leading-[58px] font-extrabold text-ink dark:text-white">
            {coins(summary.balance)}
          </Text>
          <Text className="ml-2 mb-2.5 text-base font-bold" style={{ color: butter.fg }}>
            T-coins
          </Text>
        </View>
        <Text className="px-5 text-sm text-ink-soft dark:text-night-soft">
          {summary.balance > 0
            ? `Worth up to ₹${coins(summary.balance)} off your next orders`
            : "Buy any course, test or notes to start earning"}
        </Text>
        {summary.pendingCashback > 0 ? (
          <View
            className="mx-5 mt-3 self-start flex-row items-center rounded-full px-3 py-1.5"
            style={{ backgroundColor: mint.bg }}
          >
            <Feather name="clock" size={12} color={mint.fg} />
            <Text className="ml-1.5 text-xs font-bold" style={{ color: mint.fg }}>
              +{coins(summary.pendingCashback)} on the way once your payment clears
            </Text>
          </View>
        ) : null}

        <View className="mx-4 mt-4 flex-row" style={{ gap: 8 }}>
          {[
            {
              icon: "gift" as const,
              title: `Earn ${summary.cashbackPercent}% back`,
              body: `On what you pay, up to ${coins(summary.maxCashback)} an order`,
            },
            {
              icon: "shopping-bag" as const,
              title: `Pay ${summary.redeemPercent}% with coins`,
              body: `Of any order, up to ${coins(summary.maxRedeem)} coins`,
            },
          ].map((r) => (
            <TouchableOpacity
              key={r.title}
              onPress={onHowItWorks}
              activeOpacity={0.8}
              accessibilityHint="Shows how T-coins work"
              className="flex-1 rounded-2xl bg-white dark:bg-night-raised p-3"
            >
              <Feather name={r.icon} size={16} color={butter.fg} />
              <Text className="mt-1.5 text-[13px] font-extrabold text-ink dark:text-white">{r.title}</Text>
              <Text className="mt-0.5 text-[11px] leading-[15px] text-ink-soft dark:text-night-soft">
                {r.body}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View className="px-5 pt-4 pb-5 flex-row items-center justify-between">
          <Text className="text-xs text-ink-soft dark:text-night-soft">
            Earned {coins(summary.totalEarned)} · Used {coins(summary.totalSpent)}
          </Text>
          <TouchableOpacity onPress={onHowItWorks} className="flex-row items-center">
            <Feather name="info" size={13} color={butter.fg} />
            <Text className="ml-1 text-xs font-bold" style={{ color: butter.fg }}>
              How it works
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {recent.length > 0 ? (
        <Text className="mt-5 mb-2 px-1 text-sm font-extrabold text-ink dark:text-white">
          Recent T-coin activity
        </Text>
      ) : null}
      {recent.length > 0 ? (
        <View className="rounded-2xl bg-white dark:bg-night-raised border border-line dark:border-night-line px-4">
          {recent.map((h, i) => (
            <TouchableOpacity
              key={`${h.orderId}-${i}`}
              onPress={() =>
                router.push({
                  pathname: "/user/orders/[id]",
                  params: { id: String(h.orderId) },
                })
              }
              activeOpacity={0.7}
              accessibilityHint="Opens the order"
              className={`flex-row items-center py-3 ${i > 0 ? "border-t border-line dark:border-night-line" : ""}`}
            >
              <View className="flex-1 pr-3">
                <Text numberOfLines={1} className="text-[13px] font-bold text-ink dark:text-white">
                  {h.title}
                </Text>
                <Text className="text-[11px] text-ink-soft dark:text-night-soft">
                  {shortDate(h.createdAt)}
                  {h.status === "pending" ? " · pending" : ""}
                </Text>
              </View>
              <View className="items-end">
                {h.tcoinsCashback > 0 ? (
                  <Text className="text-[13px] font-extrabold text-mint dark:text-mint-light">
                    +{coins(h.tcoinsCashback)}
                  </Text>
                ) : null}
                {h.tcoinsRedeemed > 0 ? (
                  <Text className="text-[13px] font-extrabold text-ink-soft dark:text-night-soft">
                    -{coins(h.tcoinsRedeemed)}
                  </Text>
                ) : null}
              </View>
              <Feather name="chevron-right" size={16} color="#7C8396" style={{ marginLeft: 6 }} />
            </TouchableOpacity>
          ))}
        </View>
      ) : summary.balance === 0 ? (
        <TouchableOpacity
          onPress={() => router.push("/(main)" as any)}
          activeOpacity={0.85}
          className="mt-3 h-12 rounded-2xl bg-primary-deep flex-row items-center justify-center"
        >
          <Text className="text-white font-bold">Find something to learn</Text>
          <Feather name="arrow-right" size={16} color="#FFFFFF" style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
