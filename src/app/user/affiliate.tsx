import BottomTabs from "@/components/BottomTabs";
import DetailHeader from "@/components/DetailHeader";
import { tintColors, type TintName } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import {
  AFFILIATE_RATE_PERCENT,
  affiliateMoney,
  type AffiliateDashboard,
  type AffiliateKind,
  type AffiliateLink,
  type AffiliateProduct,
  type AffiliateReward,
} from "@/types/affiliate";
import { LiveApiError, liveGet, livePost } from "@/utils/liveApi";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import * as Clipboard from "expo-clipboard";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAffiliateRewards } from "./_hooks/useAffiliateRewards";

type Tab = "explore" | "links" | "rewards";
type KindFilter = "all" | AffiliateKind;

const TABS: { key: Tab; label: string }[] = [
  { key: "explore", label: "Products" },
  { key: "links", label: "My links" },
  { key: "rewards", label: "Rewards" },
];

const KIND_LABEL: Record<KindFilter, string> = {
  all: "All products",
  course: "Courses",
  notes: "Study notes",
  test: "Mock tests",
  bundle: "Bundles",
  "live-course": "Live courses",
};

const KIND_LOOK: Record<AffiliateKind, { icon: FeatherIconName; tint: TintName }> = {
  course: { icon: "play-circle", tint: "lavender" },
  notes: { icon: "file-text", tint: "butter" },
  test: { icon: "clipboard", tint: "mint" },
  bundle: { icon: "package", tint: "sky" },
  "live-course": { icon: "video", tint: "peach" },
};

const STEPS = [
  "Pick a paid course, note or test that suits the person. You do not need to buy it yourself.",
  "Share your link and tell them you may earn a reward.",
  "If they buy that product within 30 days of opening your link, the order counts. They need to buy where the link opened: the Testkart website or the latest version of the app. Your own purchases do not count.",
  "Your reward is credited 7 days after the payment, or 7 days after a live course ends, unless a refund is requested.",
];

const STATUS_LABEL: Record<AffiliateReward["status"], string> = {
  pending: "Approved",
  credited: "Credited",
  reversed: "Reversed",
};

const Empty = ({ children }: { children: string }) => (
  <Text className="py-10 text-center text-sm leading-6 text-ink-soft dark:text-night-soft">
    {children}
  </Text>
);

const RetryCard = ({ onPress }: { onPress: () => void }) => (
  <View className="my-6 items-center rounded-2xl bg-sand p-5 dark:bg-night-raised">
    <Text className="font-semibold text-ink dark:text-white">This could not be loaded.</Text>
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      className="mt-3 rounded-lg bg-primary-deep px-5 py-2.5"
    >
      <Text className="font-bold text-white">Try again</Text>
    </TouchableOpacity>
  </View>
);

export default function AffiliateScreen() {
  const { token, invalidateSession } = useAuth();
  const { colorScheme } = useColorScheme();
  const [tab, setTab] = useState<Tab>("explore");
  const [guideOpen, setGuideOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [data, setData] = useState<AffiliateDashboard | null>(null);
  const [products, setProducts] = useState<AffiliateProduct[]>([]);
  const [page, setPage] = useState(1);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const { rewards, error: rewardsFailed, refetch: refetchRewards } = useAffiliateRewards(token);
  // Answers to an earlier search are dropped.
  const loadId = useRef(0);

  const listKey = `${kind}:${query}`;
  const loading = loadedKey !== listKey && failedKey !== listKey;

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPage = useCallback(
    (forPage: number) =>
      liveGet<AffiliateDashboard>(
        `student/affiliate/dashboard?q=${encodeURIComponent(query)}&kind=${kind}&page=${forPage}`,
        token,
      ),
    [kind, query, token],
  );

  const onAuthError = useCallback(
    (error: unknown) => {
      if (error instanceof LiveApiError && error.status === 401) void invalidateSession();
    },
    [invalidateSession],
  );

  const reload = useCallback(() => {
    const id = ++loadId.current;
    return fetchPage(1)
      .then((next) => {
        if (id !== loadId.current) return;
        setData(next);
        setProducts(next.products);
        setPage(1);
        setFailedKey(null);
        setLoadedKey(listKey);
      })
      .catch((error) => {
        if (id !== loadId.current) return;
        onAuthError(error);
        setFailedKey(listKey);
      });
  }, [fetchPage, listKey, onAuthError]);

  useEffect(() => {
    if (token) void reload();
  }, [reload, token]);

  const loadMore = async () => {
    if (loadingMore) return;
    const id = loadId.current;
    setLoadingMore(true);
    try {
      const next = await fetchPage(page + 1);
      if (id !== loadId.current) return;
      setData(next);
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => `${p.kind}:${p.id}`));
        return [...prev, ...next.products.filter((p) => !seen.has(`${p.kind}:${p.id}`))];
      });
      setPage(page + 1);
    } catch (error) {
      onAuthError(error);
      Alert.alert("Could not load more", "Check your connection and try again.");
    } finally {
      setLoadingMore(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([reload(), refetchRewards()]);
    setRefreshing(false);
  };

  const shareUrl = (title: string, url: string) =>
    Share.share({ message: `${title} on Testkart\n${url}` }).catch(() => {});

  const shareProduct = async (product: AffiliateProduct) => {
    if (!token || busyKey) return;
    setBusyKey(`${product.kind}:${product.id}`);
    try {
      const { url } = await livePost<{ code: string; url: string }>(
        "student/affiliate/link",
        { kind: product.kind, id: product.id },
        token,
      );
      await shareUrl(product.title, url);
      // The new link shows up under My links. The product list keeps its place.
      fetchPage(1)
        .then((next) =>
          setData((prev) => (prev ? { ...prev, links: next.links, totals: next.totals } : prev)),
        )
        .catch(() => {});
    } catch (error) {
      onAuthError(error);
      Alert.alert(
        "Could not create the link",
        error instanceof LiveApiError ? error.message : "Check your connection and try again.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const copyLink = async (link: AffiliateLink) => {
    await Clipboard.setStringAsync(link.url);
    setCopiedCode(link.code);
  };

  const totals = data?.totals;
  const stats = [
    { label: "Link clicks", value: totals ? totals.clicks.toLocaleString("en-IN") : "-" },
    { label: "Orders", value: totals ? totals.orders.toLocaleString("en-IN") : "-" },
    { label: "Approved", value: rewards ? affiliateMoney(rewards.pending) : "-" },
    { label: "Credited", value: rewards ? affiliateMoney(rewards.credited) : "-" },
  ];

  const productCard = (product: AffiliateProduct) => {
    const key = `${product.kind}:${product.id}`;
    const look = KIND_LOOK[product.kind] ?? KIND_LOOK.course;
    const tint = tintColors(look.tint, colorScheme);
    return (
      <View
        key={key}
        className="mb-3 rounded-2xl border border-line bg-white p-4 dark:border-night-line dark:bg-night-raised"
      >
        <View className="flex-row">
          <View
            className="h-14 w-20 items-center justify-center overflow-hidden rounded-xl"
            style={{ backgroundColor: tint.bg }}
          >
            {product.thumbnail && product.kind !== "notes" ? (
              <Image
                source={{ uri: product.thumbnail }}
                className="h-full w-full"
                resizeMode="cover"
              />
            ) : (
              <Feather name={look.icon} size={22} color={tint.fg} />
            )}
          </View>
          <View className="ml-3 flex-1">
            <Text numberOfLines={2} className="text-[15px] font-bold leading-5 text-ink dark:text-white">
              {product.title}
            </Text>
            <Text numberOfLines={1} className="mt-1 text-xs text-ink-soft dark:text-night-soft">
              {[KIND_LABEL[product.kind], product.teacher, product.exam].filter(Boolean).join(" · ")}
            </Text>
          </View>
        </View>
        <View className="mt-3 flex-row items-center justify-between">
          <Text className="text-base font-extrabold text-ink dark:text-white">
            {affiliateMoney(product.price)}
          </Text>
          <TouchableOpacity
            onPress={() => shareProduct(product)}
            disabled={!!busyKey}
            accessibilityRole="button"
            accessibilityLabel={`Share your link for ${product.title}`}
            className="h-10 min-w-[116px] flex-row items-center justify-center rounded-xl bg-primary-deep px-4"
          >
            {busyKey === key ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Feather name="share-2" size={15} color="#FFFFFF" />
                <Text className="ml-2 text-sm font-bold text-white">Share link</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView edges={["top", "left", "right"]} className="flex-1 bg-paper dark:bg-night">
      <StatusBar barStyle={colorScheme === "dark" ? "light-content" : "dark-content"} />
      <DetailHeader title="Affiliate programme" />
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        <View className="rounded-3xl bg-mint-tint p-5 dark:bg-mint-night">
          <Text className="text-xl font-extrabold leading-7 text-ink dark:text-white">
            Refer study material, earn learning credits
          </Text>
          <Text className="mt-2 text-sm leading-6 text-ink-soft dark:text-night-soft">
            Get {AFFILIATE_RATE_PERCENT}% of Testkart&apos;s platform share when someone buys through
            your link.
          </Text>
          <Text className="mt-2 text-xs leading-5 text-ink-soft dark:text-night-soft">
            Rewards are education credits, not cash. They cannot be transferred, withdrawn or spent
            yet.
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => setGuideOpen((v) => !v)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityState={{ expanded: guideOpen }}
          className="mt-3 flex-row items-center justify-between rounded-2xl border border-line bg-white px-4 py-3.5 dark:border-night-line dark:bg-night-raised"
        >
          <Text className="font-bold text-ink dark:text-white">How you can earn</Text>
          <Feather name={guideOpen ? "chevron-up" : "chevron-down"} size={18} color="#7C8396" />
        </TouchableOpacity>
        {guideOpen ? (
          <View className="mt-3 px-1" style={{ gap: 12 }}>
            {STEPS.map((step, i) => (
              <View key={step} className="flex-row">
                <Text className="w-6 text-sm font-extrabold text-primary-deep dark:text-primary-light">
                  {i + 1}
                </Text>
                <Text className="flex-1 text-sm leading-6 text-ink-soft dark:text-night-soft">
                  {step}
                </Text>
              </View>
            ))}
            <Text className="text-sm leading-6 text-ink-soft dark:text-night-soft">
              Example: on a ₹1,000 order where Testkart&apos;s share is ₹200, your reward is{" "}
              {affiliateMoney((200 * AFFILIATE_RATE_PERCENT) / 100)}. Fees and discounts vary.
            </Text>
          </View>
        ) : null}

        <View className="mt-4 flex-row flex-wrap justify-between" style={{ rowGap: 10 }}>
          {stats.map((stat) => (
            <View
              key={stat.label}
              className="w-[48.5%] rounded-2xl border border-line bg-white p-4 dark:border-night-line dark:bg-night-raised"
            >
              <Text className="text-xs text-ink-soft dark:text-night-soft">{stat.label}</Text>
              <Text className="mt-1 text-lg font-extrabold text-ink dark:text-white">{stat.value}</Text>
            </View>
          ))}
        </View>

        <View className="mb-4 mt-6 flex-row rounded-2xl bg-sand p-1 dark:bg-night-raised">
          {TABS.map(({ key, label }) => (
            <TouchableOpacity
              key={key}
              onPress={() => setTab(key)}
              activeOpacity={0.85}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              className={`h-11 flex-1 items-center justify-center rounded-xl ${
                tab === key ? "bg-white dark:bg-night-line" : ""
              }`}
            >
              <Text
                className={`text-sm ${
                  tab === key
                    ? "font-bold text-ink dark:text-white"
                    : "font-semibold text-ink-soft dark:text-night-soft"
                }`}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === "explore" ? (
          <>
            <View className="h-12 flex-row items-center rounded-xl border border-line bg-white px-4 dark:border-night-line dark:bg-night-raised">
              <Feather name="search" size={17} color="#7C8396" />
              <TextInput
                value={search}
                onChangeText={setSearch}
                maxLength={100}
                placeholder="Product, exam or teacher"
                placeholderTextColor="#7C8396"
                accessibilityLabel="Search products"
                returnKeyType="search"
                className="ml-3 flex-1 text-ink dark:text-white"
              />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="-mx-5 my-3"
              contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
              keyboardShouldPersistTaps="handled"
            >
              {(Object.keys(KIND_LABEL) as KindFilter[]).map((key) => (
                <TouchableOpacity
                  key={key}
                  onPress={() => setKind(key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: kind === key }}
                  className={`h-10 items-center justify-center rounded-full border px-4 ${
                    kind === key
                      ? "border-primary-deep bg-primary-deep"
                      : "border-line bg-white dark:border-night-line dark:bg-night-raised"
                  }`}
                >
                  <Text
                    className={`text-sm font-bold ${kind === key ? "text-white" : "text-ink dark:text-white"}`}
                  >
                    {KIND_LABEL[key]}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {loading ? (
              <ActivityIndicator color="#3A9590" style={{ marginVertical: 40 }} />
            ) : failedKey === listKey ? (
              <RetryCard
                onPress={() => {
                  setFailedKey(null);
                  setLoadedKey(null);
                  void reload();
                }}
              />
            ) : products.length === 0 ? (
              <Empty>No products found. Try another search or category.</Empty>
            ) : (
              <>
                {products.map(productCard)}
                {data?.hasMore ? (
                  <TouchableOpacity
                    onPress={loadMore}
                    disabled={loadingMore}
                    accessibilityRole="button"
                    className="h-12 items-center justify-center rounded-xl border border-line bg-white dark:border-night-line dark:bg-night-raised"
                  >
                    {loadingMore ? (
                      <ActivityIndicator color="#3A9590" />
                    ) : (
                      <Text className="font-bold text-primary-deep dark:text-primary-light">
                        Show more
                      </Text>
                    )}
                  </TouchableOpacity>
                ) : null}
              </>
            )}
          </>
        ) : null}

        {tab === "links" ? (
          !data ? (
            failedKey ? (
              <RetryCard onPress={() => void reload()} />
            ) : (
              <ActivityIndicator color="#3A9590" style={{ marginVertical: 40 }} />
            )
          ) : data.links.length === 0 ? (
            <Empty>Your links appear here once you share a product.</Empty>
          ) : (
            data.links.map((link) => (
              <View
                key={link.code}
                className="mb-3 rounded-2xl border border-line bg-white p-4 dark:border-night-line dark:bg-night-raised"
              >
                <Text numberOfLines={2} className="text-[15px] font-bold leading-5 text-ink dark:text-white">
                  {link.title}
                </Text>
                <Text className="mt-1.5 text-xs leading-5 text-ink-soft dark:text-night-soft">
                  {[
                    KIND_LABEL[link.kind],
                    `${link.clicks} ${link.clicks === 1 ? "click" : "clicks"}`,
                    `${link.orders} ${link.orders === 1 ? "order" : "orders"}`,
                    `${affiliateMoney(link.estimatedReward)} estimated`,
                  ].join(" · ")}
                </Text>
                <View className="mt-3 flex-row" style={{ gap: 10 }}>
                  <TouchableOpacity
                    onPress={() => copyLink(link)}
                    accessibilityRole="button"
                    className="h-10 flex-1 flex-row items-center justify-center rounded-xl border border-line dark:border-night-line"
                  >
                    <Feather name={copiedCode === link.code ? "check" : "copy"} size={15} color="#3A9590" />
                    <Text className="ml-2 text-sm font-bold text-ink dark:text-white">
                      {copiedCode === link.code ? "Copied" : "Copy"}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => shareUrl(link.title, link.url)}
                    accessibilityRole="button"
                    className="h-10 flex-1 flex-row items-center justify-center rounded-xl bg-primary-deep"
                  >
                    <Feather name="share-2" size={15} color="#FFFFFF" />
                    <Text className="ml-2 text-sm font-bold text-white">Share</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )
        ) : null}

        {tab === "rewards" ? (
          rewardsFailed && !rewards ? (
            <RetryCard onPress={() => void refetchRewards()} />
          ) : !rewards ? (
            <ActivityIndicator color="#3A9590" style={{ marginVertical: 40 }} />
          ) : (
            <>
              <Text className="mb-4 text-sm leading-6 text-ink-soft dark:text-night-soft">
                Approved rewards are credited after 7 days. A refund, or a request for one, cancels
                the reward.
                {rewards.reversed > 0 ? ` Reversed so far: ${affiliateMoney(rewards.reversed)}.` : ""}
              </Text>
              {rewards.history.length === 0 ? (
                <Empty>No qualifying purchases yet.</Empty>
              ) : (
                rewards.history.map((reward) => (
                  <View
                    key={reward.orderId}
                    className="mb-3 flex-row items-center rounded-2xl border border-line bg-white p-4 dark:border-night-line dark:bg-night-raised"
                  >
                    <View className="mr-3 flex-1">
                      <Text numberOfLines={2} className="font-bold text-ink dark:text-white">
                        {reward.title}
                      </Text>
                      <Text className="mt-1 text-xs text-ink-soft dark:text-night-soft">
                        {new Date(reward.paidAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                        {` · ${STATUS_LABEL[reward.status]}`}
                      </Text>
                    </View>
                    <Text
                      className={`font-extrabold ${
                        reward.status === "reversed"
                          ? "text-ink-soft line-through dark:text-night-soft"
                          : "text-ink dark:text-white"
                      }`}
                    >
                      {affiliateMoney(reward.amount)}
                    </Text>
                  </View>
                ))
              )}
            </>
          )
        ) : null}
      </ScrollView>
      <BottomTabs />
    </SafeAreaView>
  );
}
