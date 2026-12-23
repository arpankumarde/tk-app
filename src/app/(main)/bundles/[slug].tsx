import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import AppModal from "@/components/AppModal";
import { KindTint, tintColors, type TintName } from "@/constants/theme";
import { isPaymentAppUrl, openPaymentApp } from "@/utils/upiIntent";
import { HIDE_WEBVIEW_UA_JS } from "@/utils/paymentWebView";
import BottomTabs from "@/components/BottomTabs";
import { bundleSavings } from "@/components/BundleCard";
import DetailHeader from "@/components/DetailHeader";
import DetailHero from "@/components/detail/DetailHero";
import DetailSection from "@/components/detail/DetailSection";
import DisclaimerNote from "@/components/detail/DisclaimerNote";
import ExpandableRichText from "@/components/detail/ExpandableRichText";
import GlanceGrid from "@/components/detail/GlanceGrid";
import HowItWorks from "@/components/detail/HowItWorks";
import PriceBar from "@/components/detail/PriceBar";
import { AccessPlanPicker, AccessUntil } from "@/components/AccessPlanPicker";
import { useItemAccessPlans } from "@/hooks/useItemAccessPlans";
import { accessPlanDiscount, accessPlanPrice, type AccessState } from "@/types/accessPlans";
import TeacherCard from "@/components/detail/TeacherCard";
import { useAuth } from "@/context/AuthContext";
import { useSignInToPay } from "@/context/CheckoutSignInContext";
import { usePurchaseDetailsGate } from "@/context/PurchaseDetailsContext";
import { useCartContext } from "@/context/CartContext";
import { useBuildShareUrl } from "@/hooks/useBuildShareUrl";
import { trackBuyClick, trackStorefrontEvent, useTrackView } from "@/utils/analytics";
import {
  useBundleCheckout,
  type PromoPreview,
} from "@/hooks/useBundleCheckout";
import type { BundleDetails, BundleItem, BundleItemType } from "@/types/bundle";
import { buildPayuForm } from "@/utils/payuForm";
import CashfreeCheckout, { type CashfreeOutcome } from "@/components/CashfreeCheckout";
import type { CashfreeSession } from "@/types/live";
import { cashfreeReturnOrderId, verifyCashfreeOrder } from "@/utils/cashfreeReturn";
import { paymentFailureMessage } from "@/utils/paymentFailure";
import { tcoinsToSpend } from "@/utils/tcoins";
import { useTcoins } from "@/app/user/_hooks/useTcoins";
import TcoinsCheckoutOption from "@/components/TcoinsCheckoutOption";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Image,
  Linking,
  ScrollView,
  Share,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

type CheckoutSource =
  { html: string } | { uri: string; headers?: Record<string, string> };

const PAYU_CALLBACK_URL = `${BASE_URL}/_api/payment/payu/callback`;
const PAYU_HOST = /^https:\/\/([^/]+\.)?payu\.in\//;
// Used only when PayU handed back and the callback page named no order.
const ENROLMENT_CHECKS = 4;
const ENROLMENT_CHECK_GAP_MS = 2500;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The order the PayU callback page names when it sends the browser back to the site. */
const returnedOrderId = (url: string): number | null => {
  const match = /[?&]order_id=(\d+)/.exec(url) ?? /\/order\/(\d+)/.exec(url);
  return match ? Number(match[1]) : null;
};

const ITEM_META: Record<
  BundleItemType,
  { label: string; icon: "book-open" | "file-text" | "file"; tint: TintName }
> = {
  course: { label: "Course", icon: "book-open", tint: KindTint.course },
  test: { label: "Mock test", icon: "file-text", tint: KindTint.test },
  digital_product: { label: "Study notes", icon: "file", tint: KindTint.note },
};

const formatInr = (amount: number) =>
  Math.round(amount).toLocaleString("en-IN");

const itemMetaLine = (item: BundleItem) => {
  if (item.type === "course") {
    return [item.level, item.language].filter(Boolean).join(" · ");
  }
  if (item.type === "test") {
    return [
      item.totalQuestions ? `${item.totalQuestions} questions` : null,
      item.durationMinutes ? `${item.durationMinutes} min` : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return item.pageCount ? `${item.pageCount} pages` : "";
};

const itemRoute = (item: BundleItem) => {
  if (!item.slug) return null;
  if (item.type === "course") return `/course/${item.slug}`;
  if (item.type === "test") return `/tests/${item.slug}`;
  return `/product/${item.slug}`;
};

const BundleDetailsScreen = () => {
  const { slug } = useLocalSearchParams();
  const slugStr = Array.isArray(slug) ? slug[0] : (slug as string);
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const kindFg = tintColors(KindTint.bundle, colorScheme).fg;
  const { token, user, setAuth } = useAuth();
  const ensurePurchaseDetails = usePurchaseDetailsGate();
  const signInToPay = useSignInToPay();
  const buildShareUrl = useBuildShareUrl();
  // Payment verification is shared with the cart flow — same PayU transaction
  // endpoint, keyed by txnid.
  const { verifyPayment } = useCartContext();
  const {
    purchase,
    purchasing,
    validatePromo,
    validatingPromo,
    buildRedirectSource,
    checkItemAccess,
    findPendingOrder,
  } = useBundleCheckout();

  const [bundle, setBundle] = useState<BundleDetails | null>(null);
  useTrackView("bundle", bundle?.id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [promoExpanded, setPromoExpanded] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promo, setPromo] = useState<PromoPreview | null>(null);
  const accessPlans = useItemAccessPlans(
    "course_bundle",
    bundle && bundle.price > 0 ? bundle.id : null,
  );
  const planChoice = accessPlans.multiple ? accessPlans.plan : null;
  const salePrice = bundle ? (planChoice ? accessPlanPrice(planChoice) : bundle.price) : 0;
  // A promo was priced against the previous plan.
  const choosePlan = (planId: number | null) => {
    accessPlans.choose(planId);
    setPromo(null);
  };
  const planAccess = { ...accessPlans, choose: choosePlan };
  const { summary: tcoins } = useTcoins(token);
  const [wantsTcoins, setWantsTcoins] = useState(false);
  const tcoinsUsed = bundle
    ? tcoinsToSpend(tcoins, salePrice, wantsTcoins, !!promo?.valid)
    : 0;

  const [checkoutSource, setCheckoutSource] = useState<CheckoutSource | null>(
    null,
  );
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [cashfreeSession, setCashfreeSession] = useState<CashfreeSession | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [checkingAccount, setCheckingAccount] = useState(false);
  const finishingRef = useRef(false);
  // The promo checkout page mints its own transaction, so we only hold a txnid
  // on the direct-purchase path.
  const txnidRef = useRef<string | null>(null);
  // Set when the student already had (time-limited) access before this checkout:
  // the enrolled list cannot tell a renewal apart, so the fallback compares end dates.
  const priorAccessRef = useRef<AccessState | null>(null);
  // PayU has posted its answer to the server callback in this checkout.
  const callbackSeenRef = useRef(false);
  // The checkout page went on to PayU (it can open Cashfree instead).
  const payuOpenedRef = useRef(false);

  const loadedSlugRef = useRef<string | null>(null);

  /** Resolves to null when it could not be read. A bundle already on screen stays there while it is read again. */
  const fetchBundle = useCallback(async (): Promise<BundleDetails | null> => {
    if (!slugStr) return null;
    const reading = loadedSlugRef.current === slugStr;
    try {
      if (!reading) setLoading(true);
      setError(null);
      const response = await fetch(
        `${BASE_URL}/_api/bundles/details?slug=${encodeURIComponent(slugStr)}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
      );
      const data = await response.json().catch(() => null);
      const payload = data?.json || data;

      if (!response.ok || !payload?.id) {
        throw new Error(
          typeof payload?.error === "string"
            ? payload.error
            : "This bundle is no longer available.",
        );
      }

      loadedSlugRef.current = slugStr;
      setBundle(payload as BundleDetails);
      return payload as BundleDetails;
    } catch (err: any) {
      console.error("Error fetching bundle details:", err);
      if (!reading) setError(err?.message || "Failed to load this bundle");
      return null;
    } finally {
      setLoading(false);
    }
  }, [slugStr, token]);

  useEffect(() => {
    fetchBundle();
  }, [fetchBundle]);

  const refreshAccess = accessPlans.refresh;
  const markEnrolled = useCallback(() => {
    setBundle((prev) => (prev ? { ...prev, isEnrolled: true } : prev));
    refreshAccess();
  }, [refreshAccess]);

  const openCheckout = (
    source: CheckoutSource,
    txnid: string | null,
    access: AccessState = accessPlans.access,
  ) => {
    finishingRef.current = false;
    callbackSeenRef.current = false;
    payuOpenedRef.current = false;
    txnidRef.current = txnid;
    priorAccessRef.current = access.owned ? access : null;
    setCheckoutSource(source);
    setCheckoutVisible(true);
  };

  const closeCheckout = () => {
    setCheckoutVisible(false);
    setCheckoutSource(null);
  };

  const goToMyBundles = () => router.replace("/user/bundles" as any);

  /** Payment callback redirected back into the app — same shape as the cart. */
  const handleDeepLinkResult = async (params: {
    status: string | null;
    orderId: string | null;
    txnid: string | null;
    token: string | null;
    reason: string | null;
  }) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    closeCheckout();

    if (params.status === "success") {
      // Refresh auth with the token issued by the payment callback.
      if (params.token && user) {
        await setAuth(user, params.token);
      }
      markEnrolled();
      Alert.alert("Payment Successful", "Your bundle is ready!", [
        { text: "OK", onPress: goToMyBundles },
      ]);
    } else if (params.status === "cancelled") {
      Alert.alert("Payment Cancelled", "Your payment was cancelled.");
    } else {
      Alert.alert("Payment Failed", paymentFailureMessage(params.reason));
    }
  };

  /** Whether the bundle is paid for, read from the student's own access. */
  const readPaid = async () => {
    const prior = priorAccessRef.current;
    if (prior) {
      const fresh = await accessPlans.refresh();
      return !!fresh?.active && (fresh.lifetime || fresh.expiresAt !== prior.expiresAt);
    }
    return !!(bundle && (await checkItemAccess(bundle.id)).enrolled);
  };

  /**
   * Fallback when no deep link comes back - either the user closed the WebView
   * or PayU landed on the server callback page. Verify against the API, exactly
   * like the cart does. `orderId` is the order the callback page named, on the
   * checkout page path, which has no txnid.
   */
  const handleWebViewClose = async (orderId: number | null = null) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    closeCheckout();

    const txnid = txnidRef.current;
    const orderRef = txnid ? { txnid } : orderId != null ? { orderId } : null;

    // The checkout page owns its transaction, so with no order named there is
    // only the bundle's own enrollment state to read. After PayU has handed
    // back the server may still be finishing the order, so read it a few times.
    if (!orderRef) {
      setVerifying(true);
      // PayU's answer may never have reached the server (the sheet closed
      // after a UPI payment made in another app, say), and nothing else
      // completes a PayU order. Verifying the page's order does, if it is paid.
      if (payuOpenedRef.current && bundle) {
        const pendingId = await findPendingOrder(bundle.title);
        if (pendingId != null) await verifyPayment({ orderId: pendingId });
      }
      const checks = callbackSeenRef.current ? ENROLMENT_CHECKS : 1;
      let paid = false;
      for (let i = 0; i < checks && !paid; i++) {
        if (i > 0) await wait(ENROLMENT_CHECK_GAP_MS);
        paid = await readPaid();
      }
      setVerifying(false);

      if (paid) {
        markEnrolled();
        Alert.alert("Payment Successful", "Your bundle is ready!", [
          { text: "OK", onPress: goToMyBundles },
        ]);
      } else {
        Alert.alert(
          "Payment Status Unknown",
          "Please check your orders for status.",
        );
      }
      return;
    }

    setVerifying(true);
    const result = await verifyPayment(orderRef);
    setVerifying(false);

    if (result.orderStatus === "completed") {
      markEnrolled();
      Alert.alert(
        "Payment Successful",
        result.message || "Your bundle is ready!",
        [{ text: "OK", onPress: goToMyBundles }],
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

  const showCashfreeOutcome = (outcome: CashfreeOutcome) => {
    if (outcome.status === "completed") {
      markEnrolled();
      Alert.alert("Payment Successful", "Your bundle is ready!", [
        { text: "OK", onPress: goToMyBundles },
      ]);
    } else {
      Alert.alert(outcome.status === "pending" ? "Payment Pending" : "Payment Failed", outcome.message);
    }
  };

  const handleCashfreeDone = (outcome: CashfreeOutcome) => {
    setCashfreeSession(null);
    showCashfreeOutcome(outcome);
  };

  /** The promo checkout page went to Cashfree and came back to the site's return. */
  const handleCashfreeReturn = async (orderId: number) => {
    if (finishingRef.current || !token) return;
    finishingRef.current = true;
    closeCheckout();
    setVerifying(true);
    try {
      const result = await verifyCashfreeOrder(orderId, token);
      showCashfreeOutcome(
        result.orderStatus === "completed"
          ? { status: "completed" }
          : result.orderStatus === "pending"
            ? { status: "pending", message: "Your payment is still being confirmed. Check your orders in a minute." }
            : { status: "failed", message: result.message || "Your payment could not be completed." },
      );
    } catch (e: any) {
      showCashfreeOutcome({ status: "pending", message: e?.message || "Could not check the payment. Check your orders in a minute." });
    } finally {
      setVerifying(false);
    }
  };

  const claimFreeBundle = async () => {
    if (!bundle) return;
    setClaiming(true);
    // The free-bundle branch server-side skips the per-item fan-out, so verify
    // the contained items actually unlocked instead of assuming they did.
    const access = await checkItemAccess(bundle.id);
    setClaiming(false);
    markEnrolled();
    Alert.alert(
      "Bundle Added",
      access.lockedCount > 0
        ? `You're enrolled in this bundle. ${access.lockedCount} of its items haven't unlocked yet - they usually appear within a few minutes. Contact support if they don't.`
        : "You now have access to everything in this bundle.",
      [
        { text: "Continue Browsing", style: "cancel" },
        { text: "My Bundles", onPress: goToMyBundles },
      ],
    );
  };

  const startCheckout = async (
    promoCodeId: number | null,
    access?: AccessState,
  ) => {
    if (!bundle) return;
    if (bundle.price > 0 && !(await ensurePurchaseDetails())) return;

    // A promo code or a non-main access plan only goes through the redirect checkout page.
    const planId = accessPlans.planId ?? null;
    if (promoCodeId != null || planId != null) {
      openCheckout(
        buildRedirectSource(bundle.id, promoCodeId, { planId, useTcoins: tcoinsUsed > 0 }),
        null,
        access,
      );
      return;
    }

    const outcome = await purchase(bundle.id, tcoinsUsed > 0);

    if (outcome.status === "alreadyEnrolled") {
      markEnrolled();
      Alert.alert(
        "Already Yours",
        "You already own this bundle. Find it under My Bundles.",
        [
          { text: "Continue Browsing", style: "cancel" },
          { text: "My Bundles", onPress: goToMyBundles },
        ],
      );
      return;
    }

    if (outcome.status === "error") {
      Alert.alert("Purchase Failed", outcome.message);
      return;
    }

    if (outcome.status === "free") {
      await claimFreeBundle();
      return;
    }

    // The server picks the gateway (admin Settings), so either can come back.
    if (outcome.status === "cashfree") {
      setCashfreeSession(outcome.session);
      return;
    }

    openCheckout(
      { html: buildPayuForm(outcome.paymentData) },
      outcome.paymentData.txnid,
      access,
    );
  };

  /**
   * Runs right after a sign-in at Buy. The account may own the bundle or have
   * used the code, so payment starts only for what the student was shown.
   */
  const payAfterSignIn = async (shown: {
    bundlePrice: number;
    promo: PromoPreview | null;
  }) => {
    setCheckingAccount(true);
    try {
      const [fresh, access] = await Promise.all([
        fetchBundle(),
        accessPlans.refresh(),
      ]);
      if (!fresh) {
        Alert.alert(
          "Payment not started",
          "Check your connection and try again.",
        );
        return;
      }
      if (fresh.isEnrolled) {
        setPromo(null);
        Alert.alert(
          "Already Yours",
          "This account already has this bundle, so there is nothing to pay.",
          [
            { text: "Continue Browsing", style: "cancel" },
            { text: "My Bundles", onPress: goToMyBundles },
          ],
        );
        return;
      }
      if (fresh.price !== shown.bundlePrice) {
        setPromo(null);
        Alert.alert(
          "The price has changed",
          "Check the new price, then tap Buy bundle again.",
        );
        return;
      }
      if (shown.promo) {
        const code = promoCode.trim().toUpperCase();
        const checked = await validatePromo(fresh.id, salePrice, code);
        setPromo(checked);
        if (!checked.valid) {
          Alert.alert(
            `${code} was removed`,
            `${checked.message}\n\nYour total is now ₹${formatInr(salePrice)}.`,
          );
          return;
        }
        if (Math.abs(checked.discountAmount - shown.promo.discountAmount) >= 0.01) {
          Alert.alert(
            "Your total has changed",
            `${code} now saves ₹${formatInr(checked.discountAmount)}. Your total is ₹${formatInr(Math.max(0, salePrice - checked.discountAmount))}.`,
          );
          return;
        }
        await startCheckout(checked.promoCodeId, access ?? undefined);
        return;
      }
      await startCheckout(null, access ?? undefined);
    } finally {
      setCheckingAccount(false);
    }
  };
  const payAfterSignInRef = useRef(payAfterSignIn);
  useEffect(() => {
    payAfterSignInRef.current = payAfterSignIn;
  });

  const handleBuy = async () => {
    if (!bundle) return;

    if (!bundle.isEnrolled) {
      trackBuyClick("bundle", bundle.id, bundle.price > 0 ? "buy_now" : "enroll_free", token);
    }
    if (!token) {
      const returnTo = `/bundles/${slugStr}`;
      if (bundle.price > 0) {
        const shown = { bundlePrice: bundle.price, promo: promo?.valid ? promo : null };
        signInToPay({ returnTo, pay: () => payAfterSignInRef.current(shown) });
      } else {
        router.push({ pathname: "/login", params: { returnTo } } as any);
      }
      return;
    }

    if (bundle.isEnrolled) {
      router.push("/user/bundles" as any);
      return;
    }

    await startCheckout(promo?.valid ? promo.promoCodeId : null);
  };

  const handleRenew = async (planId: number | null) => {
    if (!bundle || !token) return;
    if (!(await ensurePurchaseDetails())) return;
    openCheckout(buildRedirectSource(bundle.id, null, { planId }), null);
  };

  const handleApplyPromo = async () => {
    if (!bundle || !promoCode.trim()) return;
    Keyboard.dismiss();
    const preview = await validatePromo(
      bundle.id,
      salePrice,
      promoCode.trim(),
    );
    setPromo(preview);
    if (preview.valid) {
      setPromoExpanded(false);
      setWantsTcoins(false);
    }
  };

  const clearPromo = () => {
    setPromo(null);
    setPromoCode("");
  };

  const handleShare = async () => {
    if (!bundle) return;
    try {
      trackStorefrontEvent("share", "bundle", bundle.id, token);
      await Share.share({
        message: `Check out this bundle: ${bundle.title}\n${buildShareUrl(
          `${BASE_URL}/bundles/${bundle.slug}`,
        )}`,
      });
    } catch (err: any) {
      console.error("Error sharing bundle:", err?.message);
    }
  };

  if (loading) {
    return (
      <View key="loading" className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </View>
    );
  }

  if (error || !bundle) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center px-10">
        <Feather name="package" size={44} color="#A9B0C2" />
        <Text className="w-full text-xl font-bold text-ink dark:text-white mt-4 mb-2 text-center">
          Bundle not available
        </Text>
        <Text className="text-ink-soft dark:text-night-soft text-center mb-6">
          {error || "This bundle may have been unpublished."}
        </Text>
        <View className="flex-row">
          <TouchableOpacity
            onPress={fetchBundle}
            className="border border-line dark:border-night-line px-6 py-3 rounded-lg mr-3"
          >
            <Text className="text-primary-deep dark:text-primary-light font-bold">Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push("/bundles" as any)}
            className="bg-primary-deep px-6 py-3 rounded-lg"
          >
            <Text className="text-white font-bold">Browse Bundles</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const { savings, percent } = bundleSavings(
    bundle.price,
    bundle.originalPrice,
  );
  const discountPercent = Math.round(bundle.discountPercentage ?? percent);
  const isFree = (bundle.price ?? 0) === 0;
  const payable = Math.max(
    0,
    Math.round(
      (salePrice - (promo?.valid ? promo.discountAmount : 0) - tcoinsUsed) *
        100,
    ) / 100,
  );
  const items = [...(bundle.items || [])].sort(
    (a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0),
  );
  const counts = items.reduce(
    (acc, item) => {
      acc[item.type] = (acc[item.type] || 0) + 1;
      return acc;
    },
    {} as Record<BundleItemType, number>,
  );
  const busy = purchasing || claiming || verifying || checkingAccount;

  const separately = Math.max(bundle.originalPrice || 0, 0);
  const teacherName = bundle.teacher?.displayName || "Educator";

  return (
    <View className="flex-1 bg-paper dark:bg-night">
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <SafeAreaView edges={["top", "left", "right"]} className="flex-1">
        <DetailHeader title="Bundle" onShare={handleShare} />
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <DetailHero
            tint={KindTint.bundle}
            kindLabel="Bundle"
            chips={[
              { icon: "layers", label: `${items.length} ${items.length === 1 ? "item" : "items"}` },
              discountPercent > 0 && savings > 0
                ? { icon: "tag", label: `${discountPercent}% off` }
                : null,
            ]}
            title={bundle.title}
            imageUrl={bundle.thumbnailUrl}
            coverKind="bundle"
            coverSeed={bundle.id}
            coverStat={`${items.length} ${items.length === 1 ? "item" : "items"} inside`}
            teacherName={teacherName}
            teacherSlug={bundle.teacher?.slug}
            teacherVerified={bundle.teacher?.isVerified}
          />

          {bundle.isEnrolled && (
            <View className="mx-5 mt-3 rounded-xl bg-sky-tint dark:bg-sky-night px-4 py-3 flex-row items-center">
              <Feather name="check-circle" size={18} color={kindFg} />
              <Text className="ml-2 flex-1 text-sm font-bold" style={{ color: kindFg }}>
                You own this bundle. Everything inside is unlocked.
              </Text>
            </View>
          )}

          {bundle.isEnrolled && !isFree && (
            <AccessUntil
              access={planAccess}
              onExtend={handleRenew}
              pending={busy}
              className="mx-5 mt-3"
            />
          )}

          {!bundle.isEnrolled && !isFree && (
            <AccessPlanPicker access={planAccess} className="mx-5 mt-4" />
          )}

          <View className="px-5 mt-6 mb-9">
            <GlanceGrid
              tint={KindTint.bundle}
              items={[
                { icon: "book-open", value: counts.course ? String(counts.course) : "", label: counts.course === 1 ? "Course" : "Courses" },
                { icon: "file-text", value: counts.test ? String(counts.test) : "", label: "Mock test series" },
                { icon: "file", value: counts.digital_product ? String(counts.digital_product) : "", label: "Study notes" },
                { icon: "tag", value: savings > 0 ? `₹${formatInr(savings)}` : "", label: "You save" },
              ]}
            />
          </View>

          {!bundle.isEnrolled && !isFree && (
            <DetailSection title="Price">
              <View className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4">
                {separately > salePrice && (
                  <View className="flex-row justify-between mb-2">
                    <Text className="text-sm text-ink-soft dark:text-night-soft">Bought separately</Text>
                    <Text className="text-sm text-ink-soft dark:text-night-soft line-through">
                      ₹{formatInr(separately)}
                    </Text>
                  </View>
                )}
                <View className="flex-row justify-between mb-2">
                  <Text className="text-sm text-ink dark:text-white">Bundle price</Text>
                  <Text className="text-sm font-bold text-ink dark:text-white">₹{formatInr(salePrice)}</Text>
                </View>
                {promo?.valid && (
                  <View className="flex-row justify-between mb-2">
                    <Text className="text-sm text-ink dark:text-white">Promo {promoCode.trim().toUpperCase()}</Text>
                    <Text className="text-sm font-bold text-mint dark:text-mint-light">
                      -₹{formatInr(promo.discountAmount)}
                    </Text>
                  </View>
                )}
                {tcoinsUsed > 0 && (
                  <View className="flex-row justify-between mb-2">
                    <Text className="text-sm text-ink dark:text-white">T-coins</Text>
                    <Text className="text-sm font-bold text-mint dark:text-mint-light">
                      -₹{formatInr(tcoinsUsed)}
                    </Text>
                  </View>
                )}
                <View className="h-px bg-line dark:bg-night-line my-2" />
                <View className="flex-row justify-between items-baseline">
                  <Text className="text-base font-extrabold text-ink dark:text-white">You pay</Text>
                  <Text className="text-xl font-extrabold text-ink dark:text-white">₹{formatInr(payable)}</Text>
                </View>

                <View className="mt-4">
                  {promo?.valid ? (
                    <View className="rounded-xl bg-mint-tint dark:bg-mint-night px-4 py-3 flex-row items-center justify-between">
                      <View className="flex-row items-center flex-1 mr-2">
                        <Feather name="check-circle" size={16} color={colorScheme === "dark" ? "#8FD3B6" : "#1E6B4F"} />
                        <Text className="ml-2 text-sm font-bold text-mint dark:text-mint-light" numberOfLines={1}>
                          {promoCode.trim().toUpperCase()} applied
                        </Text>
                      </View>
                      <TouchableOpacity onPress={clearPromo} hitSlop={8} accessibilityLabel="Remove promo code">
                        <Feather name="x" size={18} color={colorScheme === "dark" ? "#8FD3B6" : "#1E6B4F"} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      <TouchableOpacity
                        className="flex-row items-center justify-between py-1"
                        onPress={() => setPromoExpanded(!promoExpanded)}
                      >
                        <View className="flex-row items-center">
                          <Feather name="tag" size={16} color="#3A9590" />
                          <Text className="ml-2 text-primary-deep dark:text-primary-light font-bold text-sm">
                            Have a promo code?
                          </Text>
                        </View>
                        <Feather name={promoExpanded ? "chevron-up" : "chevron-down"} size={18} color="#3A9590" />
                      </TouchableOpacity>

                      {promoExpanded && (
                        <View className="mt-3 flex-row items-center">
                          <TextInput
                            className="flex-1 h-12 border border-line dark:border-night-line rounded-xl px-4 text-ink dark:text-white bg-sand dark:bg-night font-bold"
                            placeholder="Enter promo code"
                            placeholderTextColor={colorScheme === "dark" ? "#A9B0C2" : "#7C8396"}
                            value={promoCode}
                            onChangeText={setPromoCode}
                            autoCapitalize="characters"
                            autoCorrect={false}
                          />
                          <TouchableOpacity
                            className="ml-3 bg-primary-deep h-12 px-6 rounded-xl items-center justify-center"
                            onPress={handleApplyPromo}
                            disabled={validatingPromo}
                          >
                            {validatingPromo ? (
                              <ActivityIndicator size="small" color="white" />
                            ) : (
                              <Text className="text-white font-bold text-base">Apply</Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
                  )}

                  {promo && !promo.valid && (
                    <Text className="mt-2 text-sm font-bold text-rose dark:text-rose-light">
                      {promo.message}
                    </Text>
                  )}

                  {tcoins?.enabled && (
                    <View className="mt-4">
                      <TcoinsCheckoutOption
                        summary={tcoins}
                        orderValue={salePrice}
                        amountToPay={payable}
                        checked={wantsTcoins}
                        onToggle={() => setWantsTcoins((on) => !on)}
                        promoApplied={!!promo?.valid}
                        onReplacePromo={() => {
                          clearPromo();
                          setWantsTcoins(true);
                        }}
                      />
                    </View>
                  )}
                </View>
              </View>
            </DetailSection>
          )}

          <DetailSection
            title="What is included"
            subtitle={
              separately > bundle.price
                ? `${items.length} ${items.length === 1 ? "item" : "items"} worth ₹${formatInr(separately)} if bought one by one`
                : `${items.length} ${items.length === 1 ? "item" : "items"}`
            }
          >
            {items.map((item) => {
              const meta = ITEM_META[item.type] || ITEM_META.course;
              const route = itemRoute(item);
              const metaLine = itemMetaLine(item);
              const tint = tintColors(meta.tint, colorScheme);
              return (
                <TouchableOpacity
                  key={`${item.type}-${item.id}`}
                  activeOpacity={route ? 0.7 : 1}
                  disabled={!route}
                  onPress={() => route && router.push(route as any)}
                  className="flex-row items-center bg-paper dark:bg-night-raised border border-line dark:border-night-line rounded-2xl p-3 mb-2.5"
                >
                  {item.thumbnailUrl ? (
                    <Image source={{ uri: item.thumbnailUrl }} className="w-16 h-12 rounded-lg bg-sand mr-3" />
                  ) : (
                    <View className="w-16 h-12 rounded-lg items-center justify-center mr-3" style={{ backgroundColor: tint.bg }}>
                      <Feather name={meta.icon} size={18} color={tint.fg} />
                    </View>
                  )}
                  <View className="flex-1">
                    <Text className="text-ink dark:text-white font-bold text-[15px] leading-5" numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text className="text-ink-soft dark:text-night-soft text-xs mt-1" numberOfLines={1}>
                      {[meta.label, metaLine].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                  <View className="items-end ml-2">
                    {item.price > 0 && (
                      <Text className="text-ink-soft dark:text-night-soft text-xs line-through">
                        ₹{formatInr(item.price)}
                      </Text>
                    )}
                    {route && <Feather name="chevron-right" size={16} color="#3A9590" />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </DetailSection>

          {bundle.description?.trim() ? (
            <DetailSection title="About this bundle">
              <ExpandableRichText content={bundle.description} />
            </DetailSection>
          ) : null}

          <DetailSection title="How it works">
            <HowItWorks
              tint={KindTint.bundle}
              steps={[
                {
                  icon: "shopping-bag",
                  title: isFree
                    ? "Claim it free"
                    : accessPlans.plans.some((p) => p.months !== null)
                      ? "Pick a period and pay"
                      : "Pay once for everything",
                  body: isFree
                    ? "Sign in and claim the bundle in one tap."
                    : "One payment unlocks every course, test series and note listed above.",
                },
                {
                  icon: "unlock",
                  title: "Everything unlocks together",
                  body: "Each item shows up in its own place: My courses, My tests and My study notes.",
                },
                {
                  icon: "trending-up",
                  title: "Learn, practise, revise",
                  body: "Study from the course, test yourself with the mocks and revise with the notes.",
                },
              ]}
            />
          </DetailSection>

          <DetailSection title="Your educator">
            <TeacherCard
              name={teacherName}
              slug={bundle.teacher?.slug}
              avatarUrl={bundle.teacher?.profilePicture}
              verified={bundle.teacher?.isVerified}
            />
          </DetailSection>

          <DisclaimerNote text={bundle.disclaimer} />
          <View className="h-6" />
        </ScrollView>
      </SafeAreaView>

      <PriceBar
        price={isFree ? 0 : payable}
        listPrice={
          isFree
            ? null
            : planChoice
              ? accessPlanDiscount(planChoice) !== null && !promo?.valid && tcoinsUsed === 0
                ? planChoice.price
                : null
              : separately > payable
                ? separately
                : null
        }
        note={bundle.isEnrolled ? "You own this bundle" : `${items.length} items included`}
      >
        <TouchableOpacity
          onPress={handleBuy}
          disabled={busy}
          className={`${bundle.isEnrolled || isFree ? "bg-mint" : "bg-primary-deep"} h-12 px-6 min-w-[140px] rounded-xl items-center justify-center disabled:opacity-60`}
        >
          {busy ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white text-base font-extrabold">
              {bundle.isEnrolled ? "My bundles" : isFree ? "Get bundle" : "Buy bundle"}
            </Text>
          )}
        </TouchableOpacity>
      </PriceBar>

      <BottomTabs />

      {token && (
        <CashfreeCheckout
          session={cashfreeSession}
          token={token}
          purpose="order"
          onDone={handleCashfreeDone}
        />
      )}

      {/* PayU checkout WebView, or the promo checkout page (PayU or Cashfree) */}
      {checkoutSource && (
        <AppModal
          visible={checkoutVisible}
          animationType="slide"
          onRequestClose={() => handleWebViewClose()}
        >
          <InsetSafeAreaView className="flex-1 bg-paper dark:bg-night">
            <View className="flex-row items-center px-4 py-3 border-b border-line dark:border-night-line">
              <TouchableOpacity
                onPress={() => handleWebViewClose()}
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
              source={checkoutSource}
              onShouldStartLoadWithRequest={(request) => {
                const { url } = request;
                // The promo checkout page went to Cashfree and is coming back.
                const cashfreeOrderId = cashfreeReturnOrderId(url);
                if (cashfreeOrderId !== null) {
                  handleCashfreeReturn(cashfreeOrderId);
                  return false;
                }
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
              onNavigationStateChange={(navState) => {
                // Bundle purchases don't carry a deep link back, so PayU lands
                // on the server callback instead - that's the end of the
                // payment leg.
                const url = navState.url ?? "";
                if (PAYU_HOST.test(url)) payuOpenedRef.current = true;
                const atCallback = url.startsWith(PAYU_CALLBACK_URL);
                if (txnidRef.current) {
                  // Verified by txnid, which completes the order by itself.
                  if (atCallback) handleWebViewClose();
                  return;
                }
                // The checkout page has no txnid, so the callback is what
                // completes its order: let it finish, then verify the order
                // it names when it sends the page back to the site.
                if (atCallback) {
                  callbackSeenRef.current = true;
                } else if (
                  callbackSeenRef.current &&
                  url.startsWith(`${BASE_URL}/`)
                ) {
                  handleWebViewClose(returnedOrderId(url));
                }
              }}
              onHttpError={({ nativeEvent }) => {
                // The redirect checkout page is the web app's own route; if it
                // won't accept our Bearer token there's no mobile path that
                // redeems a promo code or sells another plan. With a promo,
                // offer the plain price instead.
                if (
                  !nativeEvent.url?.includes("/payu/bundle-redirect") ||
                  (nativeEvent.statusCode !== 401 &&
                    nativeEvent.statusCode !== 403)
                ) {
                  return;
                }
                finishingRef.current = true;
                setCheckoutVisible(false);
                setCheckoutSource(null);
                if (!promo?.valid) {
                  Alert.alert(
                    "Checkout Unavailable",
                    "This checkout can't open in the app right now. Please try again in a while.",
                  );
                  return;
                }
                Alert.alert(
                  "Promo Code Unavailable",
                  "This promo code can't be applied from the app right now. Remove it to continue at the bundle price.",
                  [
                    { text: "Not now", style: "cancel" },
                    { text: "Remove code", onPress: clearPromo },
                  ],
                );
              }}
              // Card/netbanking flows redirect through bank 3-D Secure domains,
              // so the payment WebView can't be pinned to a fixed origin list.
              setSupportMultipleWindows={false}
              injectedJavaScriptBeforeContentLoaded={HIDE_WEBVIEW_UA_JS}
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

      {/* Verifying overlay */}
      {verifying && (
        <View className="absolute inset-0 bg-black/50 items-center justify-center px-10">
          <View className="bg-white dark:bg-night-raised rounded-xl px-8 py-10 items-center w-full max-w-sm">
            <ActivityIndicator size="large" color="#3A9590" />
            <Text className="text-ink dark:text-white font-extrabold text-base mt-5 text-center">
              Verifying payment
            </Text>
            <Text className="text-ink-soft dark:text-night-soft text-sm font-medium mt-2 text-center">
              This takes a few seconds. Please don&apos;t close the app.
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

export default BundleDetailsScreen;
