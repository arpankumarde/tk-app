import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import AppModal from "@/components/AppModal";
import { isPaymentAppUrl, openPaymentApp } from "@/utils/upiIntent";
import { HIDE_WEBVIEW_UA_JS } from "@/utils/paymentWebView";
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  TextInput,
  StatusBar,
  Alert,
  Keyboard,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useRouter } from "expo-router";
import { WebView } from "react-native-webview";
import DetailHeader from "@/components/DetailHeader";
import BottomTabs from "@/components/BottomTabs";
import { useAuth } from "@/context/AuthContext";
import {
  useCartContext,
  CartItem,
  cartItemKey,
  type CheckoutOffers,
} from "@/context/CartContext";
import { useSignInToPay } from "@/context/CheckoutSignInContext";
import type { ShownCart } from "@/utils/guestCheckout";
import { usePurchaseDetailsGate } from "@/context/PurchaseDetailsContext";
import Placeholder from "@/constants/placeholder";
import { KindTint, tintColors } from "@/constants/theme";
import { useWallet } from "@/app/user/_hooks/useWallet";
import { useTcoins } from "@/app/user/_hooks/useTcoins";
import TcoinsCheckoutOption from "@/components/TcoinsCheckoutOption";
import { tcoinsToSpend } from "@/utils/tcoins";
import { buildPayuForm } from "@/utils/payuForm";
import { paymentFailureMessage } from "@/utils/paymentFailure";
import CashfreeCheckout, { type CashfreeOutcome } from "@/components/CashfreeCheckout";
import type { CashfreeSession } from "@/types/live";
import { useAddToCart } from "@/hooks/useAddToCart";
import {
  accessLengthLabel,
  accessPlanPrice,
  formatAccessDate,
  planKey,
} from "@/types/accessPlans";

const Cart = () => {
  const { colorScheme } = useColorScheme();
  const router = useRouter();
  const { token, user, setAuth } = useAuth();
  const {
    cart,
    loading,
    loadFailed,
    notice,
    clearNotice,
    adoptGuestCart,
    removeItem,
    applyPromoCode,
    applyCoupon,
    coupons,
    clearPromo,
    appliedPromoCode,
    appliedPromoCodeId,
    eligibleItemKeys,
    initiatePayment,
    verifyPayment,
    walletPurchase,
    refreshCart,
  } = useCartContext();
  const { balance: walletBalance, refetch: refetchWallet } = useWallet(token);
  const { summary: tcoins, refetch: refetchTcoins } = useTcoins(token);
  const [wantsTcoins, setWantsTcoins] = useState(false);
  const ensurePurchaseDetails = usePurchaseDetailsGate();
  const signInToPay = useSignInToPay();
  const { addToCart: setLinePlan } = useAddToCart();
  const [switchingId, setSwitchingId] = useState<number | null>(null);

  const handleSwitchPlan = async (item: CartItem, planId: number | null) => {
    if (switchingId !== null || (item.accessPlanId ?? null) === planId) return;
    setSwitchingId(item.id);
    const result = await setLinePlan(item.resourceId, item.type, planId, { silent: true });
    setSwitchingId(null);
    if (!result.success) Alert.alert("Could not change the plan", result.message);
  };

  const [promoExpanded, setPromoExpanded] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoMessage, setPromoMessage] = useState<{
    text: string;
    success: boolean;
  } | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [itemToDelete, setItemToDelete] = useState<CartItem | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);
  // Set before the first await, so a quick second tap cannot start another payment.
  const payingRef = useRef(false);
  const [walletSuccess, setWalletSuccess] = useState<{
    orderId?: number;
    amountDeducted: number;
    walletBalanceAfter?: number;
  } | null>(null);
  const [payuData, setPayuData] = useState<Awaited<
    ReturnType<typeof initiatePayment>
  > | null>(null);
  const [webViewVisible, setWebViewVisible] = useState(false);
  const [cashfreeSession, setCashfreeSession] = useState<CashfreeSession | null>(null);

  // Coins cover a share of the order value before any promo code.
  const orderValue = cart.items.reduce((sum, item) => sum + item.price, 0);
  const tcoinsUsed = tcoinsToSpend(
    tcoins,
    orderValue,
    wantsTcoins,
    appliedPromoCode !== null,
  );
  // Tcoins replace every coupon, the automatic teacher offers included.
  const teacherDiscount = tcoinsUsed > 0 ? 0 : cart.teacherDiscount;
  const payable = Math.max(
    0,
    Math.round(
      (cart.total + cart.teacherDiscount - teacherDiscount - tcoinsUsed) * 100,
    ) / 100,
  );
  const offerCodes = cart.teacherOffers.map((o) => o.code).join(", ");

  const nothingToPay = payable <= 0;

  const availableWalletBalance = walletBalance?.availableBalance ?? 0;
  const hasWallet = availableWalletBalance > 0 && !nothingToPay;
  const canPayWithWallet = hasWallet && availableWalletBalance >= payable;

  const handleRemoveItem = (item: CartItem) => {
    setItemToDelete(item);
  };

  const confirmRemove = async () => {
    if (!itemToDelete) return;
    const itemId = itemToDelete.id;
    setItemToDelete(null);
    setRemovingId(itemId);
    setPromoMessage(null);
    await removeItem(itemId);
    setRemovingId(null);
  };

  const handleApplyPromo = async () => {
    if (!promoCode.trim()) return;
    Keyboard.dismiss();
    setPromoLoading(true);
    setPromoMessage(null);
    const result = await applyPromoCode(promoCode.trim());
    setPromoMessage({ text: result.message, success: result.success });
    setPromoLoading(false);
    if (result.success) {
      setPromoExpanded(false);
      setWantsTcoins(false);
    }
  };

  const handlePickCoupon = async (promoCodeId: number) => {
    setPromoLoading(true);
    setPromoMessage(null);
    const result = await applyCoupon(promoCodeId);
    setPromoMessage({ text: result.message, success: result.success });
    setPromoLoading(false);
    if (result.success) {
      setPromoExpanded(false);
      setWantsTcoins(false);
    }
  };

  const usableCoupons = coupons.filter((c) => c.estimate != null && c.estimate > 0);

  const handleClearPromo = () => {
    clearPromo();
    setPromoCode("");
    setPromoMessage(null);
  };

  // Bought items leave the cart and Tcoins or wallet balance may be spent.
  const refreshAfterPaid = async () => {
    setWantsTcoins(false);
    await Promise.all([refreshCart(true), refetchTcoins(), refetchWallet()]);
  };

  useEffect(() => clearNotice, [clearNotice]);

  const startPayment = async (offers?: CheckoutOffers) => {
    if (payingRef.current) return;
    payingRef.current = true;
    setOrderLoading(true);
    const ready = nothingToPay || (await ensurePurchaseDetails());
    const result = ready ? await initiatePayment(tcoinsUsed > 0, offers) : null;
    setOrderLoading(false);
    payingRef.current = false;
    if (!result) return;

    if (!result.success) {
      Alert.alert(
        nothingToPay ? "Could not place your order" : "Payment Failed",
        (result as any).error || "Failed to initiate payment",
      );
      return;
    }

    if (result.gateway === "free") {
      await refreshAfterPaid();
      Alert.alert("Order placed", "Your items are ready in your account.", [
        { text: "OK", onPress: () => router.replace("/user") },
      ]);
      return;
    }

    // The server picks the gateway (admin Settings), so either can come back.
    if (result.gateway === "cashfree") {
      setCashfreeSession(result.cashfree);
      return;
    }
    setPayuData(result);
    setWebViewVisible(true);
  };

  /** Runs right after a sign-in at Pay, for the cart the student was shown. */
  const payAfterSignIn = async (shown: ShownCart) => {
    if (payingRef.current) return;
    payingRef.current = true;
    setOrderLoading(true);
    let offers: CheckoutOffers | null = null;
    try {
      offers = await adoptGuestCart(shown);
    } catch (error) {
      Alert.alert(
        "Payment not started",
        error instanceof Error && error.message && !(error instanceof TypeError)
          ? error.message
          : "Check your connection and try again. Your cart is still saved.",
      );
    }
    payingRef.current = false;
    setOrderLoading(false);
    if (offers) await startPayment(offers);
  };
  const payAfterSignInRef = useRef(payAfterSignIn);
  useEffect(() => {
    payAfterSignInRef.current = payAfterSignIn;
  });

  const handleProceedToPayment = () => {
    clearNotice();
    if (token) {
      void startPayment();
      return;
    }
    const shown: ShownCart = {
      items: cart.items,
      total: payable,
      coupon:
        appliedPromoCode !== null && appliedPromoCodeId !== null
          ? { promoCodeId: appliedPromoCodeId, code: appliedPromoCode }
          : null,
    };
    signInToPay({
      returnTo: "/cart",
      pay: () => payAfterSignInRef.current(shown),
    });
  };

  const handleCashfreeDone = async (outcome: CashfreeOutcome) => {
    setCashfreeSession(null);
    if (outcome.status === "completed") {
      await refreshAfterPaid();
      Alert.alert("Payment Successful", "Your order has been placed!", [
        { text: "OK", onPress: () => router.replace("/user") },
      ]);
    } else if (outcome.status === "pending") {
      Alert.alert("Payment Pending", outcome.message);
    } else {
      Alert.alert("Payment Failed", outcome.message);
    }
  };

  const handleWalletPurchase = async () => {
    if (!canPayWithWallet || payingRef.current) return;
    payingRef.current = true;
    clearNotice();
    setWalletLoading(true);
    const ready = await ensurePurchaseDetails();
    const result = ready ? await walletPurchase(tcoinsUsed > 0) : null;
    setWalletLoading(false);
    payingRef.current = false;
    if (!result) return;

    if (!result.success) {
      Alert.alert(
        "Payment Failed",
        result.error || "Failed to complete wallet purchase",
      );
      return;
    }

    setWantsTcoins(false);
    await Promise.all([refetchWallet(), refetchTcoins()]);

    setWalletSuccess({
      orderId: result.orderId,
      amountDeducted: result.amountDeducted ?? 0,
      walletBalanceAfter: result.walletBalanceAfter,
    });
  };

  const dismissWalletSuccess = () => {
    const orderId = walletSuccess?.orderId;
    setWalletSuccess(null);
    if (orderId) {
      router.replace(`/user/orders/${orderId}` as any);
    } else {
      router.replace("/user");
    }
  };

  const handleDeepLinkResult = async (params: {
    status: string | null;
    orderId: string | null;
    txnid: string | null;
    token: string | null;
    reason: string | null;
  }) => {
    setWebViewVisible(false);
    setPayuData(null);

    if (params.status === "success") {
      // Update auth with the fresh token from payment callback
      if (params.token && user) {
        await setAuth(user, params.token);
      }
      await refreshAfterPaid();
      Alert.alert("Payment Successful", "Your order has been placed!", [
        { text: "OK", onPress: () => router.replace("/user") },
      ]);
    } else if (params.status === "cancelled") {
      Alert.alert(
        "Payment Cancelled",
        "Your payment was cancelled. Your cart is still saved.",
      );
    } else {
      Alert.alert("Payment Failed", paymentFailureMessage(params.reason));
    }
  };

  const handleWebViewClose = async (txnid: string) => {
    setWebViewVisible(false);
    setPayuData(null);

    // Fallback: user manually closed the WebView, verify via API
    const result = await verifyPayment({ txnid });

    if (result.orderStatus === "completed") {
      await refreshAfterPaid();
      Alert.alert(
        "Payment Successful",
        result.message || "Your order has been placed!",
        [{ text: "OK", onPress: () => router.replace("/user") }],
      );
    } else if (result.orderStatus === "pending") {
      Alert.alert(
        "Payment Pending",
        "Your payment is being processed. We'll notify you once confirmed.",
      );
    } else if (result.orderStatus === "failed") {
      Alert.alert(
        "Payment Failed",
        result.message || "Your payment could not be completed.",
      );
    } else {
      Alert.alert(
        "Payment Status Unknown",
        "Please check your orders for status.",
      );
    }
  };

  const itemDiscount = cart.itemDiscount;
  const discountPercent =
    cart.subtotal > 0 ? Math.round((itemDiscount / cart.subtotal) * 100) : 0;

  if (walletSuccess) {
    return (
      <View className="flex-1 bg-paper dark:bg-night">
        <StatusBar
          barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
        />
        <SafeAreaView edges={["top", "left", "right"]} className="flex-1">
          <DetailHeader title="Cart" />
        </SafeAreaView>
        <AppModal
          visible
          transparent
          animationType="fade"
          onRequestClose={dismissWalletSuccess}
        >
          <View className="flex-1 bg-black/50 items-center justify-center px-6">
            <View className="bg-white dark:bg-night-raised rounded-3xl p-6 w-full max-w-sm shadow-2xl overflow-hidden">
              <View className="absolute top-0 right-0 w-24 h-24 bg-green-50 dark:bg-green-900/10 rounded-bl-full opacity-50" />

              <View className="items-center mt-2">
                <View className="w-16 h-16 rounded-full bg-green-50 dark:bg-green-900/20 items-center justify-center mb-5">
                  <Feather name="check-circle" size={30} color="#16a34a" />
                </View>

                <Text className="w-full text-xl font-extrabold text-ink dark:text-white mb-2 text-center">
                  Payment Successful
                </Text>

                <Text className="text-ink-soft dark:text-night-soft text-sm font-bold text-center mb-5 leading-5 px-2">
                  Your order has been placed successfully.
                </Text>

                <View className="w-full bg-sand dark:bg-night-line rounded-2xl p-4 mb-6">
                  <View className="flex-row items-center justify-between mb-2">
                    <Text className="text-sm text-ink-soft dark:text-night-soft font-bold">
                      Amount Deducted
                    </Text>
                    <Text className="text-base text-ink dark:text-white font-extrabold">
                      ₹{walletSuccess.amountDeducted.toFixed(2)}
                    </Text>
                  </View>
                  {walletSuccess.walletBalanceAfter != null && (
                    <View className="flex-row items-center justify-between">
                      <Text className="text-sm text-ink-soft dark:text-night-soft font-bold">
                        Wallet Balance
                      </Text>
                      <Text className="text-base text-ink dark:text-white font-extrabold">
                        ₹{walletSuccess.walletBalanceAfter.toFixed(2)}
                      </Text>
                    </View>
                  )}
                </View>

                <TouchableOpacity
                  className="w-full h-12 rounded-xl items-center justify-center bg-primary-deep shadow-lg"
                  onPress={dismissWalletSuccess}
                >
                  <Text className="text-white font-extrabold">
                    {walletSuccess.orderId ? "View Order" : "Continue"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </AppModal>
      </View>
    );
  }

  if (loading) {
    return (
      <View className="flex-1 bg-paper dark:bg-night">
        <StatusBar
          barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
        />
        <SafeAreaView edges={["top", "left", "right"]} className="flex-1">
          <DetailHeader title="Cart" />
          <View key="loading" className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#3A9590" />
          </View>
        </SafeAreaView>
        <BottomTabs />
      </View>
    );
  }

  if (loadFailed && cart.items.length === 0) {
    return (
      <View className="flex-1 bg-paper dark:bg-night">
        <SafeAreaView edges={["top", "left", "right"]} className="flex-1">
          <DetailHeader title="Cart" />
          <View key="failed" className="flex-1 items-center justify-center px-8">
            <Text className="w-full text-center text-2xl font-extrabold text-ink dark:text-white mb-2">
              Could not load your cart
            </Text>
            <Text className="text-ink-soft dark:text-night-soft text-center text-base mb-8">
              Check your connection and try again. Your items are still saved.
            </Text>
            <TouchableOpacity
              onPress={() => refreshCart()}
              className="bg-primary-deep px-8 py-4 rounded-2xl"
            >
              <Text className="text-white font-extrabold text-base">Try again</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
        <BottomTabs />
      </View>
    );
  }

  if (cart.items.length === 0) {
    return (
      <View className="flex-1 bg-paper dark:bg-night">
        <StatusBar
          barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
        />
        <SafeAreaView edges={["top", "left", "right"]} className="flex-1">
          <DetailHeader title="Cart" />
          <View key="empty" className="flex-1 items-center justify-center px-8">
            {notice && <CartNotice text={notice} onClose={clearNotice} />}
            <View className="w-20 h-20 rounded-full bg-primary-tint dark:bg-night-raised items-center justify-center mb-6">
              <Feather name="shopping-cart" size={36} color="#3A9590" />
            </View>
            <Text className="w-full text-center text-2xl font-extrabold text-ink dark:text-white mb-2">
              Your cart is empty
            </Text>
            <Text className="text-ink-soft dark:text-night-soft text-center text-base mb-8">
              Browse our courses, tests, study materials and bundles to get started.
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(main)/shop" as any)}
              className="bg-primary-deep px-8 py-4 rounded-2xl"
            >
              <Text className="text-white font-extrabold text-base">
                Browse Shop
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
        <BottomTabs />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-sand dark:bg-night">
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <SafeAreaView edges={["top", "left", "right"]} className="flex-1">
        <DetailHeader title="Cart" />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          <View className="px-5 pt-5">
            {/* Title */}
            <View className="flex-row items-baseline mb-5">
              <Text className="text-2xl font-extrabold text-ink dark:text-white">
                Shopping Cart
              </Text>
              <Text className="text-base text-ink-soft dark:text-night-soft ml-2 font-bold">
                ({cart.itemCount} {cart.itemCount === 1 ? "item" : "items"})
              </Text>
            </View>

            {notice && <CartNotice text={notice} onClose={clearNotice} />}
            {loadFailed && (
              <View className="flex-row items-center rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-raised px-4 py-3 mb-5">
                <Text className="flex-1 mr-3 text-sm leading-5 font-bold text-ink dark:text-white">
                  Some of your cart could not be loaded.
                </Text>
                <TouchableOpacity onPress={() => refreshCart()} hitSlop={10}>
                  <Text className="text-sm font-extrabold text-primary-deep dark:text-primary-light">
                    Try again
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Cart Items */}
            <View className="mb-5">
              {cart.items.map((item) => (
                <CartItemCard
                  key={cartItemKey(item)}
                  item={item}
                  onRemove={() => handleRemoveItem(item)}
                  removing={removingId === item.id}
                  colorScheme={colorScheme}
                  promoEligible={eligibleItemKeys.includes(cartItemKey(item))}
                  onSwitchPlan={(planId) => handleSwitchPlan(item, planId)}
                  switching={switchingId === item.id}
                />
              ))}
            </View>

            {/* Order Summary */}
            <View className="bg-white dark:bg-night-raised rounded-2xl p-5 border border-line dark:border-night-line">
              <Text className="text-xl font-extrabold text-ink dark:text-white mb-5">
                Order Summary
              </Text>

              {/* Subtotal */}
              <View className="flex-row items-center justify-between mb-3">
                <Text className="text-base text-ink-soft dark:text-night-soft font-bold">
                  Subtotal
                </Text>
                <Text className="text-base text-ink dark:text-white font-extrabold">
                  ₹{cart.subtotal.toFixed(2)}
                </Text>
              </View>

              {/* Item Discount */}
              {itemDiscount > 0 && (
                <View className="flex-row items-center justify-between mb-3">
                  <View className="flex-row items-center">
                    <Text className="text-base text-green-600 dark:text-green-400 font-bold">
                      Discount
                    </Text>
                    <View className="ml-2 bg-green-100 dark:bg-green-900/30 px-2 py-0.5 rounded-md">
                      <Text className="text-xs font-extrabold text-green-700 dark:text-green-400">
                        {discountPercent}% OFF
                      </Text>
                    </View>
                  </View>
                  <Text className="text-base text-green-600 dark:text-green-400 font-extrabold">
                    -₹{itemDiscount.toFixed(2)}
                  </Text>
                </View>
              )}

              {teacherDiscount > 0 && (
                <View className="flex-row items-center justify-between mb-3">
                  <Text
                    className="flex-1 mr-3 text-base text-green-600 dark:text-green-400 font-bold"
                    numberOfLines={1}
                  >
                    Teacher offer ({offerCodes})
                  </Text>
                  <Text className="text-base text-green-600 dark:text-green-400 font-extrabold">
                    -₹{teacherDiscount.toFixed(2)}
                  </Text>
                </View>
              )}

              {/* Promo Discount */}
              {appliedPromoCode && cart.promoDiscount > 0 && (
                <View className="flex-row items-center justify-between mb-3">
                  <Text className="flex-1 mr-3 text-base text-green-600 dark:text-green-400 font-bold">
                    Promo Code ({appliedPromoCode})
                  </Text>
                  <Text className="text-base text-green-600 dark:text-green-400 font-extrabold">
                    -₹{cart.promoDiscount.toFixed(2)}
                  </Text>
                </View>
              )}

              {tcoinsUsed > 0 && (
                <View className="flex-row items-center justify-between mb-3">
                  <Text className="text-base text-green-600 dark:text-green-400 font-bold">
                    Paid with Tcoins
                  </Text>
                  <Text className="text-base text-green-600 dark:text-green-400 font-extrabold">
                    -₹{tcoinsUsed.toFixed(2)}
                  </Text>
                </View>
              )}

              {tcoinsUsed > 0 && cart.teacherDiscount > 0 && (
                <Text className="text-sm text-ink-soft dark:text-night-soft font-bold mb-3">
                  Tcoins replace the teacher offer {offerCodes}, which saves ₹
                  {cart.teacherDiscount.toFixed(2)}. Untick Tcoins to get it back.
                </Text>
              )}

              {/* Divider */}
              <View className="h-[1px] bg-sand dark:bg-night-line my-4" />

              {/* Total */}
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-lg font-extrabold text-ink dark:text-white">
                  Total Amount
                </Text>
                <Text className="text-2xl font-extrabold text-ink dark:text-white">
                  ₹{payable.toFixed(2)}
                </Text>
              </View>
              <Text className="text-sm text-ink-soft dark:text-night-soft text-right mb-5">
                Inclusive of all taxes
              </Text>

              {/* Promo Code */}
              {appliedPromoCode ? (
                <View className="mb-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-4 py-3 flex-row items-center justify-between">
                  <View className="flex-row items-center">
                    <Feather name="check-circle" size={18} color="#16a34a" />
                    <Text className="ml-2 text-base font-extrabold text-ink dark:text-white">
                      {appliedPromoCode}
                    </Text>
                    <Text className="ml-2 text-base text-green-600 dark:text-green-400 font-bold">
                      - ₹{cart.promoDiscount.toFixed(2)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={handleClearPromo}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Feather name="x" size={20} color="#4A5063" />
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <TouchableOpacity
                    className="flex-row items-center justify-between mb-3"
                    onPress={() => setPromoExpanded(!promoExpanded)}
                  >
                    <View className="flex-row items-center">
                      <Feather name="tag" size={18} color="#3A9590" />
                      <Text className="ml-2 text-primary-deep dark:text-primary-light font-extrabold text-base">
                        {usableCoupons.length > 0
                          ? `${usableCoupons.length} coupon${usableCoupons.length > 1 ? "s" : ""} available`
                          : "Have a Promo Code?"}
                      </Text>
                    </View>
                    <Feather
                      name={promoExpanded ? "chevron-up" : "chevron-down"}
                      size={20}
                      color="#3A9590"
                    />
                  </TouchableOpacity>

                  {promoExpanded && (
                    <View className="mb-4">
                      <View className="flex-row items-center">
                        <TextInput
                          className="flex-1 h-12 border border-line dark:border-night-line rounded-xl px-4 text-ink dark:text-white bg-sand dark:bg-night-line font-bold"
                          placeholder="Enter Promo Code"
                          placeholderTextColor={
                            colorScheme === "dark" ? "#4A5063" : "#9ca3af"
                          }
                          value={promoCode}
                          onChangeText={setPromoCode}
                          autoCapitalize="characters"
                          autoCorrect={false}
                        />
                        <TouchableOpacity
                          className="ml-3 bg-primary-deep h-12 px-6 rounded-xl items-center justify-center"
                          onPress={handleApplyPromo}
                          disabled={promoLoading}
                        >
                          {promoLoading ? (
                            <ActivityIndicator size="small" color="white" />
                          ) : (
                            <Text className="text-white font-extrabold text-base">
                              Apply
                            </Text>
                          )}
                        </TouchableOpacity>
                      </View>
                      {promoMessage && (
                        <Text
                          className={`mt-2 text-sm font-bold ${promoMessage.success ? "text-green-600 dark:text-green-400" : "text-red-500 dark:text-red-400"}`}
                        >
                          {promoMessage.text}
                        </Text>
                      )}
                      {usableCoupons.length > 0 && (
                        <View className="mt-4">
                          <Text className="text-sm font-extrabold text-ink dark:text-white mb-2">
                            Coupons for this cart
                          </Text>
                          {usableCoupons.map((coupon) => (
                            <View
                              key={coupon.promoCodeId}
                              className="flex-row items-center rounded-xl border border-line dark:border-night-line bg-white dark:bg-night px-4 py-3 mb-2"
                            >
                              <View className="flex-1 mr-3">
                                <Text className="text-base font-extrabold text-ink dark:text-white">
                                  {coupon.code}
                                </Text>
                                <Text className="text-xs font-bold text-ink-soft dark:text-night-soft mt-0.5">
                                  {coupon.source === "spin" ? "Spin and Win reward - " : ""}
                                  Save ₹{coupon.estimate!.toFixed(2)}
                                </Text>
                              </View>
                              <TouchableOpacity
                                onPress={() => handlePickCoupon(coupon.promoCodeId)}
                                disabled={promoLoading}
                                className="bg-primary-tint dark:bg-primary-night rounded-lg px-4 py-2"
                              >
                                <Text className="text-sm font-extrabold text-primary-deep dark:text-primary-light">
                                  Apply
                                </Text>
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  )}
                </>
              )}

              {tcoins?.enabled && (
                <TcoinsCheckoutOption
                  summary={tcoins}
                  orderValue={orderValue}
                  amountToPay={payable}
                  checked={wantsTcoins}
                  onToggle={() => setWantsTcoins((on) => !on)}
                  promoApplied={appliedPromoCode !== null}
                  onReplacePromo={() => {
                    handleClearPromo();
                    setWantsTcoins(true);
                  }}
                />
              )}

              {/* Wallet Section - only when there is a balance and something to pay */}
              {hasWallet && (
                <View className="mb-3 rounded-2xl border border-primary-line bg-primary-tint dark:bg-night-raised p-4">
                  <View className="flex-row items-center justify-between mb-3">
                    <View className="flex-row items-center">
                      <View className="w-9 h-9 rounded-full bg-primary-tint dark:bg-primary-night items-center justify-center">
                        <Feather name="credit-card" size={18} color="#3A9590" />
                      </View>
                      <View className="ml-3">
                        <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">
                          Wallet Balance
                        </Text>
                        <Text className="text-lg font-extrabold text-ink dark:text-white">
                          ₹{availableWalletBalance.toFixed(2)}
                        </Text>
                      </View>
                    </View>
                    {canPayWithWallet && (
                      <View className="bg-green-100 dark:bg-green-900/30 px-2.5 py-1 rounded-md">
                        <Text className="text-xs font-extrabold text-green-700 dark:text-green-400">
                          Sufficient
                        </Text>
                      </View>
                    )}
                  </View>

                  {canPayWithWallet ? (
                    <TouchableOpacity
                      className="bg-primary-deep h-12 rounded-xl flex-row items-center justify-center shadow-md"
                      onPress={handleWalletPurchase}
                      disabled={walletLoading}
                    >
                      {walletLoading ? (
                        <ActivityIndicator size="small" color="white" />
                      ) : (
                        <>
                          <Feather name="credit-card" size={16} color="white" />
                          <Text className="text-white font-extrabold text-base ml-2">
                            Pay ₹{payable.toFixed(2)} with Wallet
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  ) : (
                    <View className="flex-row items-start rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 px-3 py-2.5">
                      <Feather
                        name="alert-circle"
                        size={16}
                        color="#d97706"
                        style={{ marginTop: 2 }}
                      />
                      <Text className="ml-2 flex-1 text-sm text-amber-700 dark:text-amber-400 font-bold">
                        Insufficient balance for full payment
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* OR divider — only when wallet is usable */}
              {canPayWithWallet && (
                <View className="flex-row items-center my-2">
                  <View className="flex-1 h-[1px] bg-sand dark:bg-night-line" />
                  <Text className="mx-3 text-xs font-extrabold text-ink-soft dark:text-night-soft">
                    OR
                  </Text>
                  <View className="flex-1 h-[1px] bg-sand dark:bg-night-line" />
                </View>
              )}

              {/* Proceed to Payment */}
              <TouchableOpacity
                className="bg-primary-deep h-14 rounded-2xl flex-row items-center justify-center mt-2 shadow-md"
                onPress={handleProceedToPayment}
                disabled={orderLoading || walletLoading}
              >
                {orderLoading ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <>
                    <Feather name={nothingToPay ? "check" : "lock"} size={18} color="white" />
                    <Text className="text-white font-extrabold text-lg ml-2">
                      {nothingToPay ? "Get it free" : "Proceed to Payment"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
      <BottomTabs />

      {token && (
        <CashfreeCheckout
          session={cashfreeSession}
          token={token}
          purpose="order"
          onDone={handleCashfreeDone}
        />
      )}

      {/* PayU Payment WebView */}
      {payuData && payuData.success && (
        <AppModal
          visible={webViewVisible}
          animationType="slide"
          onRequestClose={() => handleWebViewClose((payuData as any).txnid)}
        >
          <InsetSafeAreaView className="flex-1 bg-paper dark:bg-night">
            <View className="flex-row items-center px-4 py-3 border-b border-line dark:border-night-line">
              <TouchableOpacity
                onPress={() => handleWebViewClose((payuData as any).txnid)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Feather
                  name="x"
                  size={24}
                  color={colorScheme === "dark" ? "#fff" : "#1E2331"}
                />
              </TouchableOpacity>
              <Text className="ml-4 text-base font-extrabold text-ink dark:text-white">
                Complete Payment
              </Text>
            </View>
            <WebView
              source={{
                html: buildPayuForm(payuData as any),
              }}
              injectedJavaScriptBeforeContentLoaded={HIDE_WEBVIEW_UA_JS}
              onShouldStartLoadWithRequest={(request) => {
                const { url } = request;
                // Intercept deep link redirect from payment callback
                if (url.startsWith("testkart://")) {
                  const queryString = url.split("?")[1] || "";
                  const params = new URLSearchParams(queryString);
                  handleDeepLinkResult({
                    status: params.get("status"),
                    orderId: params.get("order_id"),
                    txnid: params.get("txnid"),
                    token: params.get("token"),
                    reason: params.get("reason"),
                  });
                  return false;
                }
                if (isPaymentAppUrl(url)) {
                  openPaymentApp(url);
                  return false;
                }
                return true;
              }}
              setSupportMultipleWindows={false}
              originWhitelist={["*"]}
              startInLoadingState
              renderLoading={() => (
                <View className="flex-1 items-center justify-center">
                  <ActivityIndicator size="large" color="#3A9590" />
                </View>
              )}
            />
          </InsetSafeAreaView>
        </AppModal>
      )}

      {/* Delete Confirmation Modal */}
      <AppModal
        visible={!!itemToDelete}
        transparent
        animationType="fade"
        onRequestClose={() => setItemToDelete(null)}
      >
        <View className="flex-1 bg-black/50 items-center justify-center px-6">
          <View className="bg-white dark:bg-night-raised rounded-3xl p-6 w-full max-w-sm shadow-2xl overflow-hidden">
            {/* Design Element */}
            <View className="absolute top-0 right-0 w-24 h-24 bg-primary-tint dark:bg-night-raised rounded-bl-full opacity-50" />

            <View className="items-center mt-2">
              <View className="w-16 h-16 rounded-full bg-red-50 dark:bg-red-900/20 items-center justify-center mb-5">
                <Feather name="trash-2" size={28} color="#EF4444" />
              </View>

              <Text className="w-full text-xl font-extrabold text-ink dark:text-white mb-2 text-center">
                Remove from Cart?
              </Text>

              <Text className="text-ink-soft dark:text-night-soft text-sm font-bold text-center mb-8 leading-5 px-2">
                Are you sure you want to remove{"\n"}
                <Text className="text-ink dark:text-night-soft">
                  {itemToDelete?.title}
                </Text>
                {"\n"}from your shopping cart?
              </Text>

              <View className="flex-row gap-x-3 w-full">
                <TouchableOpacity
                  className="flex-1 h-12 rounded-xl items-center justify-center bg-sand dark:bg-night-line"
                  onPress={() => setItemToDelete(null)}
                >
                  <Text className="text-ink-soft dark:text-night-soft font-bold">
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-1 h-12 rounded-xl items-center justify-center bg-red-500 shadow-lg shadow-red-500/30"
                  onPress={confirmRemove}
                >
                  <Text className="text-white font-extrabold">Remove</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </AppModal>
    </View>
  );
};

const CartNotice = ({ text, onClose }: { text: string; onClose: () => void }) => {
  const { colorScheme } = useColorScheme();
  const color = colorScheme === "dark" ? "#86D0CA" : "#1F5C63";
  return (
    <View
      accessibilityLiveRegion="polite"
      className="w-full flex-row items-start rounded-2xl border border-primary-line bg-primary-tint dark:bg-primary-night px-4 py-3 mb-5"
    >
      <Feather name="info" size={18} color={color} style={{ marginTop: 1 }} />
      <Text className="mx-3 flex-1 text-sm leading-5 font-bold text-ink dark:text-white">
        {text}
      </Text>
      <TouchableOpacity
        onPress={onClose}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
      >
        <Feather name="x" size={18} color={color} />
      </TouchableOpacity>
    </View>
  );
};

const CartItemCard = ({
  item,
  onRemove,
  removing,
  colorScheme,
  promoEligible,
  onSwitchPlan,
  switching,
}: {
  item: CartItem;
  onRemove: () => void;
  removing: boolean;
  colorScheme: string | undefined;
  promoEligible: boolean;
  onSwitchPlan: (planId: number | null) => void;
  switching: boolean;
}) => {
  const hasDiscount = item.originalPrice > item.price;
  const softIcon = colorScheme === "dark" ? "#A9B0C2" : "#4A5063";
  const currentKey = item.accessPlanId === null ? "main" : String(item.accessPlanId);

  return (
    <View className="bg-white dark:bg-night-raised rounded-2xl p-4 mb-3 border border-line dark:border-night-line">
      <View className="flex-row items-start">
        {/* Thumbnail */}
        <Image
          source={{
            uri:
              item.thumbnailUrl && item.thumbnailUrl !== ""
                ? item.thumbnailUrl
                : item.type === "course"
                  ? Placeholder.COURSE
                  : item.type === "test"
                    ? Placeholder.TEST
                    : item.type === "bundle"
                      ? Placeholder.BUNDLE
                      : Placeholder.NOTE,
          }}
          className="w-24 aspect-video rounded-xl bg-sand dark:bg-night"
          resizeMode="cover"
        />

        {/* Info */}
        <View className="flex-1 ml-3">
          <Text
            className="text-[15px] leading-5 font-extrabold text-ink dark:text-white"
            numberOfLines={6}
          >
            {item.title}
          </Text>
          {item.teacherName ? (
            <Text
              className="text-sm text-ink-soft dark:text-night-soft mt-1 font-bold"
              numberOfLines={1}
            >
              by {item.teacherName}
            </Text>
          ) : null}
          <View className="flex-row flex-wrap gap-x-2">
            {item.type === "digitalProduct" && (
              <View className="mt-2 rounded-md bg-sand dark:bg-night-line px-2 py-0.5">
                <Text className="text-xs font-bold text-ink-soft dark:text-night-soft">
                  Study Notes
                </Text>
              </View>
            )}
            {item.type === "bundle" && (
              <View className="mt-2 rounded-md bg-sky-tint dark:bg-sky-night px-2 py-0.5">
                <Text
                  className="text-xs font-bold"
                  style={{ color: tintColors(KindTint.bundle, colorScheme).fg }}
                >
                  {item.itemCount
                    ? `Bundle of ${item.itemCount} ${item.itemCount === 1 ? "item" : "items"}`
                    : "Bundle"}
                </Text>
              </View>
            )}
            {promoEligible && (
              <View className="mt-2 flex-row items-center rounded-md border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 px-2 py-0.5">
                <Feather name="tag" size={12} color="#16a34a" />
                <Text className="ml-1 text-xs font-extrabold text-green-700 dark:text-green-400">
                  Offer Applied
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {item.plans.length > 1 ? (
        <View className="mt-3">
          <View className="flex-row items-center mb-2">
            <Text className="text-xs font-bold text-ink-soft dark:text-night-soft">Access period</Text>
            {switching ? <ActivityIndicator size="small" color="#3A9590" className="ml-2" /> : null}
          </View>
          <View className="flex-row flex-wrap gap-2">
            {item.plans.map((plan) => {
              const checked = planKey(plan) === currentKey;
              return (
                <TouchableOpacity
                  key={planKey(plan)}
                  onPress={() => onSwitchPlan(plan.id)}
                  disabled={switching}
                  accessibilityRole="radio"
                  accessibilityState={{ checked }}
                  className={`rounded-full border px-3 py-1.5 ${
                    checked
                      ? "border-primary-deep bg-primary-tint dark:border-primary-light dark:bg-primary-night"
                      : "border-line dark:border-night-line"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      checked ? "text-primary-deep dark:text-primary-light" : "text-ink dark:text-white"
                    }`}
                  >
                    {accessLengthLabel(plan.months)} - ₹{accessPlanPrice(plan).toFixed(2)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : item.accessMonths !== null ? (
        <View className="mt-3 flex-row items-center">
          <Feather name="calendar" size={13} color={softIcon} />
          <Text className="ml-1.5 text-xs font-semibold text-ink-soft dark:text-night-soft">
            Access for {accessLengthLabel(item.accessMonths)}
          </Text>
        </View>
      ) : null}
      {item.renewsUntil ? (
        <View className="mt-2 flex-row items-center">
          <Feather name="calendar" size={13} color={softIcon} />
          <Text className="ml-1.5 flex-1 text-xs text-ink-soft dark:text-night-soft">
            Adds to your access, which runs until {formatAccessDate(item.renewsUntil)}
          </Text>
        </View>
      ) : null}

      {/* Remove & price */}
      <View className="mt-3 flex-row items-center justify-between border-t border-line dark:border-night-line pt-3">
        <TouchableOpacity
          onPress={onRemove}
          disabled={removing}
          className="flex-row items-center"
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.title}`}
        >
          {removing ? (
            <ActivityIndicator size="small" color={softIcon} />
          ) : (
            <Feather name="trash-2" size={16} color={softIcon} />
          )}
          <Text className="ml-1.5 text-sm font-bold text-ink-soft dark:text-night-soft">
            Remove
          </Text>
        </TouchableOpacity>
        <View className="ml-3 flex-1 flex-row flex-wrap items-baseline justify-end gap-x-2">
          {hasDiscount && (
            <Text className="text-sm text-ink-soft dark:text-night-soft line-through">
              ₹{item.originalPrice.toFixed(2)}
            </Text>
          )}
          <Text className="text-lg font-extrabold text-ink dark:text-white">
            ₹{item.price.toFixed(2)}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default Cart;
