import {
  View,
  Text,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Alert,
  RefreshControl,
  TouchableOpacity,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from "react-native";
import { useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/context/AuthContext";
import Feather, {
  type FeatherIconName,
} from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import DetailHeader from "@/components/DetailHeader";
import BottomTabs from "@/components/BottomTabs";
import { useWallet } from "../_hooks/useWallet";
import type { WalletTabHandle } from "../types";
import WalletTransaction from "./_components/WalletTransaction";
import WalletBank from "./_components/WalletBank";
import WalletWithdrawl from "./_components/WalletWithdrawl";
import TcoinsCard from "./_components/TcoinsCard";
import AffiliateCreditCard from "./_components/AffiliateCreditCard";
import { useAffiliateRewards } from "../_hooks/useAffiliateRewards";
import { useTcoins } from "../_hooks/useTcoins";
import { WalletArcs } from "@/components/AccountArt";
import { themeColors } from "@/constants/theme";
import type { TcoinsSummary } from "@/utils/tcoins";

type WalletTab = "transactions" | "bank" | "withdrawal";

const TABS: {
  key: WalletTab;
  label: string;
  icon: FeatherIconName;
}[] = [
  { key: "transactions", label: "Transactions", icon: "list" },
  { key: "bank", label: "Bank details", icon: "credit-card" },
  { key: "withdrawal", label: "Withdrawal", icon: "download" },
];

const WALNUT = "#3B2A21";
const WALNUT_SOFT = "#D6C3B0";

function showTcoinRules(t: TcoinsSummary) {
  Alert.alert(
    "How T-coins work",
    `1 T-coin = ₹1. Pay up to ${t.redeemPercent}% of an order with them (at most ${t.maxRedeem}), and get ${t.cashbackPercent}% back on what you pay (up to ${t.maxCashback} per order). T-coins can't be withdrawn or used with a promo code.`,
  );
}

function formatCurrency(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export default function WalletScreen() {
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const {
    balance,
    transactions,
    loading,
    loadingMore,
    hasMore,
    refetch,
    loadMore,
  } = useWallet(token);
  const { summary: tcoins, refetch: refetchTcoins } = useTcoins(token);
  const { rewards, refetch: refetchRewards } = useAffiliateRewards(token);
  const [activeTab, setActiveTab] = useState<WalletTab>("transactions");
  const [refreshing, setRefreshing] = useState(false);
  const tabRef = useRef<WalletTabHandle>(null);
  const scrollRef = useRef<ScrollView>(null);
  const tabsTop = useRef(0);

  const availableBalance = balance?.availableBalance ?? 0;

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetch(),
      refetchTcoins(),
      refetchRewards(),
      tabRef.current?.refresh(),
    ]);
    setRefreshing(false);
  };

  const openWithdrawal = () => {
    setActiveTab("withdrawal");
    scrollRef.current?.scrollTo({ y: tabsTop.current, animated: true });
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (activeTab !== "transactions" || !hasMore || loadingMore) return;
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const distanceFromBottom =
      contentSize.height - (contentOffset.y + layoutMeasurement.height);
    if (distanceFromBottom < 200) loadMore();
  };

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <DetailHeader title="Wallet" />

      <ScrollView
        ref={scrollRef}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
        onScroll={handleScroll}
        scrollEventThrottle={100}
      >
        {loading && !balance ? (
          <View className="py-20 items-center justify-center">
            <ActivityIndicator color="#3A9590" size="large" />
          </View>
        ) : (
          <>
            {tcoins?.enabled ? (
              <View className="px-4 pt-5 pb-6">
                <TcoinsCard summary={tcoins} onHowItWorks={() => showTcoinRules(tcoins)} />

                <TouchableOpacity
                  onPress={openWithdrawal}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  className="mt-4 rounded-2xl bg-white dark:bg-night-raised border border-line dark:border-night-line p-4"
                >
                  <View className="flex-row items-center">
                    <View className="w-9 h-9 rounded-full bg-sand dark:bg-night items-center justify-center">
                      <Feather name="credit-card" size={16} color={c.inkSoft} />
                    </View>
                    <View className="flex-1 ml-3">
                      <Text className="text-xs text-ink-soft dark:text-night-soft">Cash balance</Text>
                      <Text className="text-xl font-extrabold text-ink dark:text-white">
                        {formatCurrency(availableBalance)}
                      </Text>
                    </View>
                    <Text className="text-xs font-bold text-primary-deep dark:text-primary-light">Withdraw</Text>
                    <Feather name="chevron-right" size={16} color={c.inkSoft} />
                  </View>
                  <View className="mt-3 pt-3 border-t border-line dark:border-night-line flex-row">
                    {[
                      { label: "Credited", value: balance?.totalCredits ?? 0 },
                      { label: "Spent", value: balance?.totalPurchased ?? 0 },
                      { label: "Withdrawn", value: balance?.totalWithdrawn ?? 0 },
                    ].map((stat) => (
                      <View key={stat.label} className="flex-1">
                        <Text className="text-[11px] text-ink-soft dark:text-night-soft">{stat.label}</Text>
                        <Text className="mt-0.5 text-sm font-bold text-ink dark:text-white">
                          {formatCurrency(stat.value)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </TouchableOpacity>
              </View>
            ) : (
              <View className="px-4 pt-5 pb-6">
                <View
                  className="rounded-[28px] overflow-hidden"
                  style={{ backgroundColor: WALNUT }}
                >
                  <View className="absolute right-0 top-0">
                    <WalletArcs />
                  </View>
                  <View className="px-5 pt-5 flex-row items-start justify-between">
                    <Text className="text-sm" style={{ color: WALNUT_SOFT }}>
                      Wallet balance
                    </Text>
                  </View>
                  <Text className="px-5 mt-1 text-[44px] font-bold text-white">
                    {formatCurrency(availableBalance)}
                  </Text>

                  <View
                    className="mx-5 mt-5 border-t border-dashed"
                    style={{ borderColor: "#6B5240" }}
                  />

                  <View className="flex-row px-5 pt-4 pb-5">
                    {[
                      { label: "Credited", value: balance?.totalCredits ?? 0 },
                      { label: "Spent", value: balance?.totalPurchased ?? 0 },
                      { label: "Withdrawn", value: balance?.totalWithdrawn ?? 0 },
                    ].map((stat, i) => (
                      <View
                        key={stat.label}
                        className={`flex-1 ${i > 0 ? "pl-4" : ""}`}
                        style={
                          i > 0
                            ? { borderLeftWidth: 1, borderLeftColor: "#6B5240" }
                            : undefined
                        }
                      >
                        <Text className="text-xs" style={{ color: WALNUT_SOFT }}>
                          {stat.label}
                        </Text>
                        <Text className="mt-1 text-base font-semibold text-white">
                          {formatCurrency(stat.value)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            )}

            {rewards && (rewards.credited > 0 || rewards.pending > 0) ? (
              <AffiliateCreditCard rewards={rewards} />
            ) : null}

            <View
              className="px-4 mb-4"
              onLayout={(e) => {
                tabsTop.current = e.nativeEvent.layout.y;
              }}
            >
              <View className="flex-row bg-sand dark:bg-night-raised rounded-2xl p-1">
                {TABS.map((tab) => {
                  const isActive = activeTab === tab.key;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      activeOpacity={0.8}
                      onPress={() => setActiveTab(tab.key)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: isActive }}
                      className={`flex-1 h-10 flex-row items-center justify-center rounded-xl ${
                        isActive ? "bg-white dark:bg-night-line" : ""
                      }`}
                    >
                      <Feather
                        name={tab.icon}
                        size={14}
                        color={isActive ? c.ink : c.inkSoft}
                      />
                      <Text
                        className={`ml-1.5 text-xs ${
                          isActive
                            ? "font-bold text-ink dark:text-white"
                            : "font-semibold text-ink-soft dark:text-night-soft"
                        }`}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Tab Content */}
            <View className="px-4">
              {activeTab === "transactions" && (
                <WalletTransaction
                  transactions={transactions}
                  loadingMore={loadingMore}
                  hasMore={hasMore}
                />
              )}

              {activeTab === "bank" && (
                <WalletBank
                  ref={tabRef}
                  token={token}
                  availableBalance={availableBalance}
                  colorScheme={colorScheme}
                />
              )}

              {activeTab === "withdrawal" && (
                <WalletWithdrawl
                  ref={tabRef}
                  token={token}
                  availableBalance={availableBalance}
                  colorScheme={colorScheme}
                  onWithdrawalCreated={refetch}
                />
              )}
            </View>
          </>
        )}
      </ScrollView>

      <BottomTabs />
    </SafeAreaView>
  );
}
