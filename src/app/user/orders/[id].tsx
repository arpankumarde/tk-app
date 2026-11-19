import {
  View,
  Text,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Image,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, router } from "expo-router";
import { useOrderDetails } from "../_hooks/useOrders";
import Placeholder from "@/constants/placeholder";
import { OrderItemType, OrderStatus } from "../types";

const statusColors: Record<
  OrderStatus,
  { bg: string; text: string; label: string }
> = {
  completed: {
    bg: "bg-green-50 dark:bg-green-900/20",
    text: "text-green-600 dark:text-green-400",
    label: "Completed",
  },
  pending: {
    bg: "bg-yellow-50 dark:bg-yellow-900/20",
    text: "text-yellow-600 dark:text-yellow-400",
    label: "Pending",
  },
  cancelled: {
    bg: "bg-red-50 dark:bg-red-900/20",
    text: "text-red-600 dark:text-red-400",
    label: "Cancelled",
  },
  failed: {
    bg: "bg-red-50 dark:bg-red-900/20",
    text: "text-red-600 dark:text-red-400",
    label: "Failed",
  },
  refunded: {
    bg: "bg-sand dark:bg-night-raised",
    text: "text-ink dark:text-night-soft",
    label: "Refunded",
  },
};

const getStatusStyle = (status: OrderStatus) =>
  statusColors[status] || {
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
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getPlaceholder = (itemType: OrderItemType) => {
  switch (itemType) {
    case "course":
      return Placeholder.COURSE;
    case "test":
      return Placeholder.TEST;
    case "product":
      return Placeholder.NOTE;
    case "bundle":
      return Placeholder.BUNDLE;
    default:
      return null;
  }
};

export default function OrderDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();
  const { order, loading, error } = useOrderDetails(token, Number(id));

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator color="#3A9590" size="large" />
      </SafeAreaView>
    );
  }

  if (error || !order) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night">
        <StatusBar
          barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
        />
        <View className="flex-row items-center px-6 py-4">
          <TouchableOpacity
            onPress={() => router.back()}
            className="w-10 h-10 rounded-full bg-sand dark:bg-night-raised items-center justify-center mr-3"
          >
            <Feather
              name="chevron-left"
              size={22}
              color={colorScheme === "dark" ? "#fff" : "#1E2331"}
            />
          </TouchableOpacity>
          <Text className="text-xl font-extrabold text-ink dark:text-white">
            Order Details
          </Text>
        </View>
        <View className="flex-1 items-center justify-center px-6">
          <Feather name="alert-circle" size={48} color="#A9B0C2" />
          <Text className="text-ink dark:text-white font-bold mt-3 text-base text-center">
            {error || "Order not found"}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const style = getStatusStyle(order.status);

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night">
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />

      {/* Header */}
      <View className="flex-row items-center px-6 py-4">
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-10 h-10 rounded-full bg-sand dark:bg-night-raised items-center justify-center mr-3"
        >
          <Feather
            name="chevron-left"
            size={22}
            color={colorScheme === "dark" ? "#fff" : "#1E2331"}
          />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-xl font-extrabold text-ink dark:text-white">
            Order #{order.id}
          </Text>
          <Text className="text-ink-soft dark:text-night-soft font-bold text-xs">
            {formatDate(order.createdAt)}
          </Text>
        </View>
        <View className={`${style.bg} px-3 py-1.5 rounded-full`}>
          <Text className={`${style.text} font-extrabold text-xs uppercase`}>
            {style.label}
          </Text>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {/* Items */}
        <View className="px-6 mt-2">
          <Text className="text-lg font-extrabold text-ink dark:text-white mb-3">
            Items ({order.items?.length || 0})
          </Text>

          <View className="bg-white dark:bg-night rounded-3xl border border-line dark:border-night-line overflow-hidden">
            {order.items?.map((item, index) => (
              <View
                key={item.orderItemId}
                className={`flex-row items-center p-4 ${index !== order.items.length - 1 ? "border-b border-line dark:border-night-line" : ""}`}
              >
                {item.thumbnailUrl || getPlaceholder(item.itemType) ? (
                  <Image
                    source={{
                      uri: item.thumbnailUrl || getPlaceholder(item.itemType)!,
                    }}
                    className="w-24 aspect-video rounded-xl mr-3 bg-sand dark:bg-night"
                    resizeMode="cover"
                  />
                ) : (
                  <View className="w-24 aspect-video rounded-xl bg-sand dark:bg-night-raised mr-3 items-center justify-center">
                    <Feather name="package" size={20} color="#7C8396" />
                  </View>
                )}

                <View className="flex-1">
                  <Text
                    className="text-ink dark:text-white font-extrabold text-base"
                    numberOfLines={2}
                  >
                    {item.title}
                  </Text>
                  <View className="bg-sand dark:bg-night-raised px-2 py-0.5 rounded-full self-start mt-1">
                    <Text className="text-ink-soft dark:text-night-soft font-bold text-[10px] uppercase">
                      {item.itemType}
                    </Text>
                  </View>
                </View>

                <Text className="text-ink dark:text-white font-extrabold text-base ml-2">
                  ₹{item.priceAtPurchase}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Payment Summary */}
        <View className="px-6 mt-6">
          <Text className="text-lg font-extrabold text-ink dark:text-white mb-3">
            Payment Summary
          </Text>

          <View className="bg-white dark:bg-night rounded-3xl border border-line dark:border-night-line p-5">
            {order.paymentFailure?.message && (
              <View className="flex-row items-start mb-3 pb-3 border-b border-line dark:border-night-line">
                <Feather
                  name="alert-circle"
                  size={16}
                  color={colorScheme === "dark" ? "#F87171" : "#DC2626"}
                  style={{ marginTop: 2 }}
                />
                <View className="flex-1 ml-2">
                  <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                    Reason
                  </Text>
                  <Text className="text-ink dark:text-night-soft font-bold text-sm mt-0.5">
                    {order.paymentFailure.message}
                  </Text>
                </View>
              </View>
            )}
            {order.status === "refunded" && (
              <View className="flex-row items-start mb-3 pb-3 border-b border-line dark:border-night-line">
                <Feather
                  name="rotate-ccw"
                  size={16}
                  color={colorScheme === "dark" ? "#A9B0C2" : "#2F3546"}
                  style={{ marginTop: 2 }}
                />
                <View className="flex-1 ml-2">
                  <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                    {order.refund?.refundedAt
                      ? `Refunded on ${new Date(order.refund.refundedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
                      : "Refunded"}
                  </Text>
                  {order.refund?.reason ? (
                    <Text className="text-ink dark:text-night-soft font-bold text-sm mt-0.5">
                      {order.refund.reason}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}
            {order.paymentTransactionId && (
              <View className="flex-row items-center justify-between mb-3">
                <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                  Transaction ID
                </Text>
                <Text
                  className="text-ink dark:text-night-soft font-bold text-sm"
                  numberOfLines={1}
                >
                  {order.paymentTransactionId}
                </Text>
              </View>
            )}

            <View className="flex-row items-center justify-between pt-3 border-t border-line dark:border-night-line">
              <Text className="text-ink dark:text-white font-extrabold text-base">
                Total
              </Text>
              <Text className="text-primary-deep dark:text-primary-light font-extrabold text-xl">
                ₹{order.totalAmount}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
