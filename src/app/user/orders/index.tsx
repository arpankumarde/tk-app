import { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import DetailHeader from "@/components/DetailHeader";
import BottomTabs from "@/components/BottomTabs";
import { router, type Href } from "expo-router";
import { OrderSummary } from "../types";
import { formatAmount } from "@/utils/money";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
// Orders rendered at first; Show more reveals the rest of the already-loaded list.
const VISIBLE_STEP = 15;

const statusColors: Record<
  string,
  { bg: string; text: string; label: string }
> = {
  completed: {
    bg: "bg-mint-tint dark:bg-mint-night",
    text: "text-mint dark:text-mint-light",
    label: "Completed",
  },
  pending: {
    bg: "bg-butter-tint dark:bg-butter-night",
    text: "text-butter dark:text-butter-light",
    label: "Pending",
  },
  cancelled: {
    bg: "bg-rose-tint dark:bg-rose-night",
    text: "text-rose dark:text-rose-light",
    label: "Cancelled",
  },
  failed: {
    bg: "bg-rose-tint dark:bg-rose-night",
    text: "text-rose dark:text-rose-light",
    label: "Failed",
  },
  refunded: {
    bg: "bg-sand dark:bg-night-raised",
    text: "text-ink dark:text-night-soft",
    label: "Refunded",
  },
};

const getStatusStyle = (status: string) =>
  statusColors[status.toLowerCase()] || {
    bg: "bg-sand dark:bg-night-raised",
    text: "text-ink-soft dark:text-night-soft",
    label: status,
  };

const formatDate = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export default function OrdersScreen() {
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [visibleCount, setVisibleCount] = useState(VISIBLE_STEP);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrders = useCallback(
    async (refresh = false) => {
      if (!token) return;

      try {
        if (refresh) setRefreshing(true);
        else setLoading(true);
        setError(null);

        // The server returns the whole order history in one response.
        const response = await fetch(`${BASE_URL}/_api/orders/list`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) throw new Error("Failed to fetch orders");

        const data = await response.json();
        const payload = data.json || data;
        setOrders(payload.orders || []);
      } catch (err) {
        console.error("Error fetching orders:", err);
        setError("Could not load your orders. Check your connection and try again.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const visibleOrders = orders.slice(0, visibleCount);
  const hiddenCount = orders.length - visibleOrders.length;

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <DetailHeader title="Orders" />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchOrders(true)}
            colors={["#3A9590"]}
            tintColor="#3A9590"
          />
        }
      >
        <View className="h-5" />

        <View className="px-6">
          {loading ? (
            <View className="py-20 items-center justify-center">
              <ActivityIndicator color="#3A9590" size="large" />
            </View>
          ) : error ? (
            <View className="bg-sand dark:bg-night-raised px-6 py-10 rounded-3xl items-center">
              <Feather name="wifi-off" size={36} color="#A9B0C2" />
              <Text className="text-ink dark:text-white font-bold mt-3 text-base text-center">
                {error}
              </Text>
              <TouchableOpacity
                onPress={() => fetchOrders()}
                className="bg-primary-deep px-6 py-3 rounded-xl mt-4"
              >
                <Text className="text-white font-extrabold text-sm">
                  Try again
                </Text>
              </TouchableOpacity>
            </View>
          ) : orders.length > 0 ? (
            <>
              {visibleOrders.map((order) => {
                const style = getStatusStyle(order.status);
                const fallbackTitle = `Order #${order.id}`;
                const title = order.title || fallbackTitle;
                const meta = [
                  title !== fallbackTitle ? fallbackTitle : null,
                  formatDate(order.createdAt),
                  order.itemCount > 0
                    ? `${order.itemCount} item${order.itemCount !== 1 ? "s" : ""}`
                    : null,
                ]
                  .filter(Boolean)
                  .join("  ·  ");

                return (
                  <TouchableOpacity
                    key={order.id}
                    onPress={() =>
                      router.push({
                        pathname: "/user/orders/[id]",
                        params: { id: String(order.id) },
                      })
                    }
                    className="bg-white dark:bg-night rounded-3xl border border-line dark:border-night-line shadow-sm mb-4 overflow-hidden"
                  >
                    <View className="p-4">
                      <View className="flex-row items-start justify-between">
                        <Text
                          numberOfLines={2}
                          className="text-ink dark:text-white font-extrabold text-base flex-1 mr-3"
                        >
                          {title}
                        </Text>
                        <View
                          className={`${style.bg} px-3 py-1 rounded-full mt-0.5`}
                        >
                          <Text
                            className={`${style.text} font-extrabold text-[10px] uppercase`}
                          >
                            {style.label}
                          </Text>
                        </View>
                      </View>

                      <Text className="text-ink-soft dark:text-night-soft font-bold text-xs mt-2">
                        {meta}
                      </Text>

                      <View className="flex-row items-center justify-between mt-3 pt-3 border-t border-line dark:border-night-line">
                        <Text className="text-ink dark:text-white font-extrabold text-base">
                          {formatAmount(order.totalAmount)}
                        </Text>
                        <View className="flex-row items-center">
                          <Text className="text-primary-deep dark:text-primary-light font-extrabold text-xs mr-1">
                            View details
                          </Text>
                          <Feather
                            name="chevron-right"
                            size={16}
                            color={
                              colorScheme === "dark" ? "#86D0CA" : "#1F5C63"
                            }
                          />
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}

              {hiddenCount > 0 && (
                <TouchableOpacity
                  onPress={() => setVisibleCount((c) => c + VISIBLE_STEP)}
                  className="bg-primary-tint dark:bg-primary-night p-4 rounded-2xl items-center mb-4"
                >
                  <Text className="text-primary-deep dark:text-primary-light font-extrabold text-sm">
                    Show {Math.min(hiddenCount, VISIBLE_STEP)} more
                  </Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            <View className="bg-sand dark:bg-night-raised px-6 py-10 rounded-3xl items-center">
              <Feather name="shopping-bag" size={40} color="#A9B0C2" />
              <Text className="text-ink dark:text-white font-bold mt-3 text-base">
                No orders yet
              </Text>
              <Text className="text-ink-soft dark:text-night-soft text-sm mt-1 text-center">
                Mock tests, courses and study notes you buy will show up here.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(main)" as Href)}
                className="bg-primary-deep px-6 py-3 rounded-xl mt-4"
              >
                <Text className="text-white font-extrabold text-sm">
                  Start exploring
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View className="h-10" />
      </ScrollView>

      <BottomTabs />
    </SafeAreaView>
  );
}
