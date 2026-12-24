import { KindTint, tintColors, type TintName } from "@/constants/theme";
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
import { accessPlanDiscount, accessPlanPrice } from "@/types/accessPlans";
import TeacherCard from "@/components/detail/TeacherCard";
import { useAuth } from "@/context/AuthContext";
import { useBuildShareUrl } from "@/hooks/useBuildShareUrl";
import { trackBuyClick, trackStorefrontEvent, useTrackView } from "@/utils/analytics";
import { useAddToCart } from "@/hooks/useAddToCart";
import { useFreeBundle } from "@/hooks/useFreeBundle";
import type { BundleDetails, BundleItem, BundleItemType } from "@/types/bundle";
import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Share,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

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
  const { token } = useAuth();
  const buildShareUrl = useBuildShareUrl();
  const { addToCart, adding } = useAddToCart();
  const { claim, claiming, checkItemAccess } = useFreeBundle();

  const [bundle, setBundle] = useState<BundleDetails | null>(null);
  useTrackView("bundle", bundle?.id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const accessPlans = useItemAccessPlans(
    "course_bundle",
    bundle && bundle.price > 0 ? bundle.id : null,
  );
  const planChoice = accessPlans.multiple ? accessPlans.plan : null;
  const salePrice = bundle ? (planChoice ? accessPlanPrice(planChoice) : bundle.price) : 0;
  const [checkingItems, setCheckingItems] = useState(false);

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

  const goToMyBundles = () => router.replace("/user/bundles" as any);

  const confirmFreeBundle = async () => {
    if (!bundle) return;
    setCheckingItems(true);
    // The free-bundle branch server-side skips the per-item fan-out, so verify
    // the contained items actually unlocked instead of assuming they did.
    const access = await checkItemAccess(bundle.id);
    setCheckingItems(false);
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

  const claimFreeBundle = async () => {
    if (!bundle) return;
    trackBuyClick("bundle", bundle.id, "enroll_free", token);
    if (!token) {
      router.push({ pathname: "/login", params: { returnTo: `/bundles/${slugStr}` } } as any);
      return;
    }

    const outcome = await claim(bundle.id);
    if (outcome.status === "free") {
      await confirmFreeBundle();
    } else if (outcome.status === "alreadyEnrolled") {
      markEnrolled();
      Alert.alert(
        "Already Yours",
        "You already own this bundle. Find it under My Bundles.",
        [
          { text: "Continue Browsing", style: "cancel" },
          { text: "My Bundles", onPress: goToMyBundles },
        ],
      );
    } else {
      Alert.alert("Could not add this bundle", outcome.message);
    }
  };

  const buyPlan = async (planId: number | null | undefined) => {
    if (!bundle) return;
    const result = await addToCart(bundle.id, "bundle", planId);
    if (result.success) router.push("/cart");
    else Alert.alert("Could not add to cart", result.message);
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
  const busy = adding || claiming || checkingItems;
  const ctaLabel = bundle.isEnrolled ? "My bundles" : isFree ? "Get bundle" : "Add to cart";
  const onCta = bundle.isEnrolled
    ? () => router.push("/user/bundles" as any)
    : isFree
      ? claimFreeBundle
      : () => buyPlan(accessPlans.planId);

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
              access={accessPlans}
              onExtend={buyPlan}
              pending={busy}
              className="mx-5 mt-3"
            />
          )}

          {!bundle.isEnrolled && !isFree && (
            <AccessPlanPicker access={accessPlans} className="mx-5 mt-4" />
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

          {!bundle.isEnrolled && !isFree && separately > salePrice && (
            <DetailSection title="Price">
              <View className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4">
                <View className="flex-row justify-between mb-2">
                  <Text className="text-sm text-ink-soft dark:text-night-soft">Bought separately</Text>
                  <Text className="text-sm text-ink-soft dark:text-night-soft line-through">
                    ₹{formatInr(separately)}
                  </Text>
                </View>
                <View className="flex-row justify-between items-baseline">
                  <Text className="text-base font-extrabold text-ink dark:text-white">Bundle price</Text>
                  <Text className="text-xl font-extrabold text-ink dark:text-white">₹{formatInr(salePrice)}</Text>
                </View>
                <Text className="mt-2 text-xs text-ink-soft dark:text-night-soft">
                  Promo codes and T-coins can be used in the cart.
                </Text>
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
        price={isFree ? 0 : salePrice}
        listPrice={
          isFree
            ? null
            : planChoice
              ? accessPlanDiscount(planChoice) !== null
                ? planChoice.price
                : null
              : separately > salePrice
                ? separately
                : null
        }
        note={bundle.isEnrolled ? "You own this bundle" : `${items.length} items included`}
      >
        <TouchableOpacity
          onPress={onCta}
          disabled={busy}
          className={`${bundle.isEnrolled || isFree ? "bg-mint" : "bg-primary-deep"} h-12 px-6 min-w-[140px] rounded-xl items-center justify-center disabled:opacity-60`}
        >
          {busy ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white text-base font-extrabold">
              {ctaLabel}
            </Text>
          )}
        </TouchableOpacity>
      </PriceBar>

      <BottomTabs />
    </View>
  );
};

export default BundleDetailsScreen;
