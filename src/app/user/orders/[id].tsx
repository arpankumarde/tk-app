import { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Image,
  TouchableOpacity,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useOrderDetails } from "../_hooks/useOrders";
import { useOrderInvoice } from "../_hooks/useOrderInvoice";
import Placeholder from "@/constants/placeholder";
import { KindTint, tintColors } from "@/constants/theme";
import { formatAmount } from "@/utils/money";
import ReviewSheet, { ReviewTarget } from "@/components/detail/ReviewSheet";
import PayuSheet from "@/components/PayuSheet";
import CashfreeCheckout from "@/components/CashfreeCheckout";
import { canRetryOrder, useRetryPayment } from "../_hooks/useRetryPayment";
import { OrderItem, OrderItemType, OrderStatus } from "../types";

const statusColors: Record<
  OrderStatus,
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

const itemTypeLabel: Record<OrderItemType, string> = {
  test: "Test series",
  course: "Course",
  product: "Study notes",
  bundle: "Bundle",
};

const itemKind = (itemType: OrderItemType) => {
  switch (itemType) {
    case "course":
      return KindTint.course;
    case "product":
      return KindTint.note;
    case "bundle":
      return KindTint.bundle;
    default:
      return KindTint.test;
  }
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

const reviewTargetFor = (item: OrderItem): ReviewTarget | null => {
  if (item.itemType === "test" && item.mockTestId)
    return { mockTestId: item.mockTestId };
  if (item.itemType === "course" && item.courseId)
    return { courseId: item.courseId };
  if (item.itemType === "product" && item.digitalProductId)
    return { digitalProductId: item.digitalProductId };
  return null;
};

export default function OrderDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token, user } = useAuth();
  const { colorScheme } = useColorScheme();
  const { order, loading, error, refetch } = useOrderDetails(token, Number(id));
  const retry = useRetryPayment(order, refetch);
  const { download, downloading } = useOrderInvoice(Number(id));

  const [copied, setCopied] = useState(false);
  const [reviewing, setReviewing] = useState<{
    target: ReviewTarget;
    title: string;
    key: number;
  } | null>(null);

  const copyTransactionId = async (transactionId: string) => {
    try {
      await Clipboard.setStringAsync(transactionId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard failures are not worth an alert.
    }
  };

  const openSupport = () => {
    const supportUrl = process.env.EXPO_PUBLIC_SUPPORT_URL;
    if (!supportUrl) return;
    let message = `Hello, I need help with my order #${id}.`;
    if (user?.displayName) message += ` I'm ${user.displayName}.`;
    Linking.openURL(`${supportUrl}?text=${encodeURIComponent(message)}`).catch(
      () => {},
    );
  };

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
  const completed = order.status === "completed";
  const totalAmount = Number(order.totalAmount);
  const discount = order.discountAmount ?? 0;
  const subtotal = order.subtotal ?? (Number.isFinite(totalAmount) ? totalAmount + discount : null);
  const invoiceAvailable = completed && Number.isFinite(totalAmount) && totalAmount > 0;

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
        {(order.items?.length || 0) > 0 && (
        <View className="px-6 mt-2">
          <Text className="text-lg font-extrabold text-ink dark:text-white mb-3">
            Items ({order.items.length})
          </Text>

          <View className="bg-white dark:bg-night rounded-3xl border border-line dark:border-night-line overflow-hidden">
            {order.items.map((item, index) => {
              const kind = tintColors(itemKind(item.itemType), colorScheme);
              const target = completed ? reviewTargetFor(item) : null;
              const bundleSlug =
                item.itemType === "bundle" ? item.bundleSlug : null;

              const body = (
                <View
                  className={`p-4 ${index !== order.items.length - 1 ? "border-b border-line dark:border-night-line" : ""}`}
                >
                  <View className="flex-row items-center">
                    {item.thumbnailUrl || getPlaceholder(item.itemType) ? (
                      <Image
                        source={{
                          uri:
                            item.thumbnailUrl ||
                            getPlaceholder(item.itemType)!,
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
                      <View className="flex-row items-center mt-1.5">
                        <View
                          className="px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: kind.bg }}
                        >
                          <Text
                            className="font-bold text-[10px] uppercase"
                            style={{ color: kind.fg }}
                          >
                            {itemTypeLabel[item.itemType] || item.itemType}
                          </Text>
                        </View>
                        {bundleSlug ? (
                          <Feather
                            name="chevron-right"
                            size={14}
                            color="#A9B0C2"
                            style={{ marginLeft: 6 }}
                          />
                        ) : null}
                      </View>
                    </View>

                    <Text className="text-ink dark:text-white font-extrabold text-base ml-2">
                      {formatAmount(item.priceAtPurchase)}
                    </Text>
                  </View>

                  {target && (
                    <TouchableOpacity
                      onPress={() =>
                        setReviewing({
                          target,
                          title: item.title,
                          key: item.orderItemId,
                        })
                      }
                      className="flex-row items-center self-start mt-3 bg-primary-tint dark:bg-primary-night px-3.5 py-2 rounded-full"
                    >
                      <Feather
                        name="star"
                        size={13}
                        color={colorScheme === "dark" ? "#86D0CA" : "#1F5C63"}
                      />
                      <Text className="text-primary-deep dark:text-primary-light font-extrabold text-xs ml-1.5">
                        Rate and review
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );

              return bundleSlug ? (
                <TouchableOpacity
                  key={item.orderItemId}
                  onPress={() =>
                    router.push(`/bundles/${bundleSlug}` as any)
                  }
                >
                  {body}
                </TouchableOpacity>
              ) : (
                <View key={item.orderItemId}>{body}</View>
              );
            })}
          </View>
        </View>
        )}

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

            {discount > 0 && subtotal != null && (
              <>
                <View className="flex-row items-center justify-between mb-3">
                  <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                    Item total
                  </Text>
                  <Text className="text-ink dark:text-night-soft font-bold text-sm">
                    {formatAmount(subtotal)}
                  </Text>
                </View>
                <View className="flex-row items-center justify-between mb-3">
                  <View className="flex-row items-center flex-1 mr-2">
                    <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                      Discount
                    </Text>
                    {order.promoCode ? (
                      <View className="bg-mint-tint dark:bg-mint-night px-2 py-0.5 rounded-full ml-2">
                        <Text className="text-mint dark:text-mint-light font-bold text-[10px] uppercase">
                          {order.promoCode}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text className="text-mint dark:text-mint-light font-bold text-sm">
                    -{formatAmount(discount)}
                  </Text>
                </View>
              </>
            )}

            {order.paymentTransactionId && (
              <View className="mb-3">
                <Text className="text-ink-soft dark:text-night-soft font-bold text-xs uppercase tracking-widest mb-1">
                  Transaction ID
                </Text>
                <TouchableOpacity
                  onPress={() => copyTransactionId(order.paymentTransactionId!)}
                  className="flex-row items-center"
                >
                  <Text
                    className="text-ink dark:text-night-soft font-bold text-sm mr-2 shrink"
                    numberOfLines={1}
                  >
                    {order.paymentTransactionId}
                  </Text>
                  <Feather
                    name={copied ? "check" : "copy"}
                    size={14}
                    color={
                      copied
                        ? colorScheme === "dark"
                          ? "#8FD3B6"
                          : "#1E6B4F"
                        : "#A9B0C2"
                    }
                  />
                </TouchableOpacity>
              </View>
            )}

            <View className="flex-row items-center justify-between pt-3 border-t border-line dark:border-night-line">
              <Text className="text-ink dark:text-white font-extrabold text-base">
                Total
              </Text>
              <Text className="text-primary-deep dark:text-primary-light font-extrabold text-xl">
                {formatAmount(order.totalAmount)}
              </Text>
            </View>
          </View>
        </View>

        {/* Actions */}
        <View className="px-6 mt-6">
          {canRetryOrder(order) && (
            <TouchableOpacity
              onPress={retry.retry}
              disabled={retry.busy || retry.verifying}
              activeOpacity={0.85}
              className="flex-row items-center justify-center bg-primary-deep rounded-2xl py-4 mb-3"
              style={{ opacity: retry.busy || retry.verifying ? 0.7 : 1 }}
            >
              {retry.busy || retry.verifying ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Feather name="refresh-cw" size={18} color="#fff" />
                  <Text className="text-white font-extrabold text-base ml-2">
                    Retry payment
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
          {retry.verifying && (
            <Text className="text-center text-sm font-bold text-ink-soft dark:text-night-soft mb-3">
              Checking your payment...
            </Text>
          )}
          {invoiceAvailable && (
            <TouchableOpacity
              onPress={download}
              disabled={downloading}
              className="flex-row items-center bg-white dark:bg-night rounded-2xl border border-line dark:border-night-line p-4 mb-3"
            >
              <View className="w-10 h-10 rounded-xl bg-primary-tint dark:bg-primary-night items-center justify-center mr-4">
                {downloading ? (
                  <ActivityIndicator size="small" color="#3A9590" />
                ) : (
                  <Feather
                    name="file-text"
                    size={18}
                    color={colorScheme === "dark" ? "#86D0CA" : "#1F5C63"}
                  />
                )}
              </View>
              <View className="flex-1">
                <Text className="text-ink dark:text-white font-extrabold text-[15px]">
                  {downloading ? "Preparing invoice..." : "Download invoice"}
                </Text>
                <Text className="text-xs text-ink-soft dark:text-night-soft mt-0.5">
                  Tax invoice PDF for this order
                </Text>
              </View>
              <Feather name="download" size={18} color="#A9B0C2" />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={openSupport}
            className="flex-row items-center bg-white dark:bg-night rounded-2xl border border-line dark:border-night-line p-4"
          >
            <View className="w-10 h-10 rounded-xl bg-sky-tint dark:bg-night-raised items-center justify-center mr-4">
              <Feather name="message-circle" size={18} color="#2E598A" />
            </View>
            <View className="flex-1">
              <Text className="text-ink dark:text-white font-extrabold text-[15px]">
                Need help with this order?
              </Text>
              <Text className="text-xs text-ink-soft dark:text-night-soft mt-0.5">
                Chat with support on WhatsApp
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color="#A9B0C2" />
          </TouchableOpacity>
        </View>
      </ScrollView>

      <PayuSheet source={retry.payuSource} onDone={retry.onPayuDone} />
      {retry.token && (
        <CashfreeCheckout
          session={retry.cashfreeSession}
          token={retry.token}
          purpose="order"
          onDone={retry.onCashfreeDone}
        />
      )}

      {reviewing && (
        <ReviewSheet
          key={reviewing.key}
          visible
          onClose={() => setReviewing(null)}
          target={reviewing.target}
          itemTitle={reviewing.title}
          onSubmitted={() => {}}
        />
      )}
    </SafeAreaView>
  );
}
