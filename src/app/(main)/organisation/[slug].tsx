import Blob from "@/components/Blob";
import DetailHeader from "@/components/DetailHeader";
import Stars from "@/components/detail/Stars";
import RichText from "@/components/RichText";
import { fetchOrgProfile, followOrg } from "@/components/organisation/api";
import CatalogueCard, { CATALOGUE_KINDS } from "@/components/organisation/CatalogueCard";
import OrgReviews from "@/components/organisation/OrgReviews";
import FollowButton from "@/components/teacher/FollowButton";
import PostList from "@/components/teacher/PostList";
import { useSocialAction } from "@/components/teacher/useSocialAction";
import { tintColors } from "@/constants/theme";
import {
  ORG_TYPE_LABELS,
  type FollowResult,
  type OrgCatalogueKind,
  type OrgProfile,
} from "@/types/organisation";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import Ionicons from "@react-native-vector-icons/ionicons";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

// Cards render in batches as the student scrolls, as on the educator page.
const PAGE = 10;

type Tab = "about" | "content" | "reviews" | "posts";

const TAB_LABELS: Record<Tab, string> = {
  about: "About",
  content: "Content",
  reviews: "Reviews",
  posts: "Posts",
};

const SIZE_LABELS: Record<string, string> = {
  "1-10": "1-10 people",
  "11-50": "11-50 people",
  "51-200": "51-200 people",
  "201-500": "201-500 people",
  "501-1000": "501-1,000 people",
  "1000+": "1,000+ people",
};

const SOCIALS: { key: "youtube" | "instagram" | "facebook" | "twitter" | "linkedin"; icon: string }[] = [
  { key: "youtube", icon: "logo-youtube" },
  { key: "instagram", icon: "logo-instagram" },
  { key: "facebook", icon: "logo-facebook" },
  { key: "twitter", icon: "logo-twitter" },
  { key: "linkedin", icon: "logo-linkedin" },
];

const openUrl = (url: string) => {
  const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  Linking.openURL(href).catch(() => {});
};

const SectionTitle = ({ children }: { children: string }) => (
  <Text className="text-xl font-extrabold text-ink dark:text-white mb-3">{children}</Text>
);

const OrganisationScreen = () => {
  const { slug: rawSlug } = useLocalSearchParams();
  const slug = String(Array.isArray(rawSlug) ? rawSlug[0] : rawSlug ?? "");
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const returnTo = `/organisation/${slug}`;
  const { token, requireToken, fail } = useSocialAction(returnTo);

  const [data, setData] = useState<OrgProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>("about");
  const [kind, setKind] = useState<OrgCatalogueKind | null>(null);
  const [batch, setBatch] = useState<{ key: string; n: number }>({ key: "", n: PAGE });
  const [follow, setFollow] = useState<FollowResult | null>(null);
  const [followBusy, setFollowBusy] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    fetchOrgProfile(slug, token)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setFollow(null);
      })
      .catch((error) => console.error("Error fetching organisation:", error))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, token, reloadKey]);

  if (loading) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </View>
    );
  }

  if (!data?.organization) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center px-10">
        <Text className="w-full text-xl font-bold text-ink dark:text-white mb-4 text-center">
          This page is not available
        </Text>
        <TouchableOpacity onPress={() => router.back()} className="bg-primary-deep px-8 py-3 rounded-lg">
          <Text className="text-white font-bold">Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { organization: org, teachers, catalogue, posts } = data;
  const isFollowing = follow?.isFollowing ?? data.isFollowing;
  const followers = follow?.followerCount ?? data.followerCount;
  const accent = colorScheme === "dark" ? "#86D0CA" : "#1F5C63";
  const soft = colorScheme === "dark" ? "#A9B0C2" : "#4A5063";
  const lav = tintColors("lavender", colorScheme);

  const tabs: Tab[] = [
    "about",
    ...(catalogue.length > 0 ? (["content"] as const) : []),
    "reviews",
    ...(posts.length > 0 ? (["posts"] as const) : []),
  ];
  const activeTab: Tab = tabs.includes(tab) ? tab : "about";

  const kinds = CATALOGUE_KINDS.filter((k) => catalogue.some((c) => c.kind === k.kind));
  const activeKind = kind && kinds.some((k) => k.kind === kind) ? kind : null;
  const items = activeKind ? catalogue.filter((c) => c.kind === activeKind) : catalogue;
  const listKey = `${activeTab}:${activeKind ?? "all"}`;
  const limit = batch.key === listKey ? batch.n : PAGE;
  const total = activeTab === "content" ? items.length : activeTab === "posts" ? posts.length : 0;
  const showMore = () => setBatch({ key: listKey, n: limit + PAGE });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (limit >= total) return;
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 900) showMore();
  };

  const toggleFollow = async () => {
    const authToken = requireToken();
    if (!authToken || followBusy) return;
    setFollowBusy(true);
    try {
      setFollow(await followOrg(authToken, org.id));
    } catch (error) {
      fail(error);
    } finally {
      setFollowBusy(false);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out ${org.name} on Testkart!\n${BASE_URL}/organisation/${org.slug}`,
      });
    } catch {}
  };

  const facts = [
    org.foundedYear ? { icon: "calendar", label: "Founded", value: String(org.foundedYear) } : null,
    org.affiliatedUniversity
      ? {
          icon: "award",
          label: "Affiliated university",
          value: org.affiliatedUniversity.name,
          onPress: () => router.push(`/organisation/${org.affiliatedUniversity!.slug}` as any),
        }
      : null,
    org.instituteSize
      ? { icon: "users", label: "Size", value: SIZE_LABELS[org.instituteSize] ?? org.instituteSize }
      : null,
    org.websiteUrl
      ? { icon: "globe", label: "Website", value: org.websiteUrl, onPress: () => openUrl(org.websiteUrl!) }
      : null,
    org.phoneNumber
      ? { icon: "phone", label: "Phone", value: org.phoneNumber, onPress: () => Linking.openURL(`tel:${org.phoneNumber}`) }
      : null,
  ].filter(Boolean) as { icon: FeatherIconName; label: string; value: string; onPress?: () => void }[];

  const socials = SOCIALS.map((s) => ({ ...s, url: org.socialLinks?.[s.key] })).filter((s) => !!s.url);
  const photos = (data.gallery ?? []).filter((g) => g.mediaType === "photo");

  return (
    <View className="flex-1 bg-paper dark:bg-night">
      <SafeAreaView edges={["top", "left", "right"]} className="flex-1">
        <DetailHeader title={ORG_TYPE_LABELS[org.orgType] ?? "Organisation"} onShare={handleShare} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 48 }}
          onScroll={onScroll}
          scrollEventThrottle={250}
        >
          <View className="mx-5 mt-4 bg-white dark:bg-night-raised rounded-xl overflow-hidden border border-line dark:border-night-line">
            {org.coverImageUrl ? (
              <Image source={{ uri: org.coverImageUrl }} className="w-full h-28 bg-sand dark:bg-night-line" resizeMode="cover" />
            ) : (
              <View className="h-20 overflow-hidden" style={{ backgroundColor: lav.bg }}>
                {(["butter", "mint", "rose", "sky"] as const).map((t, i) => (
                  <View
                    key={t}
                    style={{ position: "absolute", top: [-18, 22, -10, 30][i], right: [150, 96, 34, -14][i] }}
                  >
                    <Blob size={[64, 46, 70, 52][i]} variant={i} color={tintColors(t, colorScheme).blob} />
                  </View>
                ))}
              </View>
            )}

            <View className="px-5 pb-6">
              <View className="-mt-10 mb-4 flex-row items-end justify-between">
                <View className="w-20 h-20 rounded-xl border-4 border-white dark:border-night-line overflow-hidden bg-lavender-tint dark:bg-lavender-night items-center justify-center">
                  {org.logoUrl ? (
                    <Image source={{ uri: org.logoUrl }} className="w-full h-full" resizeMode="cover" />
                  ) : (
                    <Feather name="home" size={28} color={lav.fg} />
                  )}
                </View>
                <FollowButton following={isFollowing} busy={followBusy} onPress={toggleFollow} />
              </View>

              <Text className="text-2xl font-extrabold text-ink dark:text-white">{org.name}</Text>
              <View className="flex-row items-center flex-wrap mt-2" style={{ gap: 12 }}>
                {!!org.location && (
                  <View className="flex-row items-center">
                    <Feather name="map-pin" size={13} color={soft} />
                    <Text className="ml-1 text-ink-soft dark:text-night-soft text-xs font-semibold">
                      {org.location}
                    </Text>
                  </View>
                )}
                {followers > 0 && (
                  <View className="flex-row items-center">
                    <Feather name="users" size={13} color={soft} />
                    <Text className="ml-1 text-ink-soft dark:text-night-soft text-xs font-semibold">
                      {followers.toLocaleString("en-IN")} {followers === 1 ? "follower" : "followers"}
                    </Text>
                  </View>
                )}
                {data.reviewCount > 0 && data.averageRating !== null && (
                  <View className="flex-row items-center">
                    <Text className="text-xs font-extrabold text-ink dark:text-white mr-1">
                      {data.averageRating.toFixed(1)}
                    </Text>
                    <Stars rating={data.averageRating} size={12} />
                  </View>
                )}
              </View>
            </View>
          </View>

          <View className="mx-5 mt-5 flex-row rounded-2xl p-1 bg-sand dark:bg-night-raised">
            {tabs.map((key) => {
              const active = activeTab === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setTab(key)}
                  activeOpacity={0.85}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  className={`flex-1 py-3 rounded-xl items-center ${active ? "bg-white dark:bg-night-line" : ""}`}
                >
                  <Text
                    className={`text-sm font-black ${
                      active ? "text-primary-deep dark:text-primary-light" : "text-ink-soft dark:text-night-soft"
                    }`}
                  >
                    {TAB_LABELS[key]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeTab === "about" && (
            <View className="mx-5">
              {org.description ? (
                <View className="mt-6">
                  <SectionTitle>{`About ${org.name}`}</SectionTitle>
                  <RichText content={org.description} />
                </View>
              ) : null}

              {org.specialties.length > 0 && (
                <View className="mt-6">
                  <SectionTitle>Specialties</SectionTitle>
                  <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                    {org.specialties.map((s) => (
                      <View
                        key={s}
                        className="px-3 py-1.5 rounded-lg bg-lavender-tint dark:bg-lavender-night"
                      >
                        <Text className="text-sm font-bold text-lavender dark:text-lavender-light">{s}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {facts.length > 0 && (
                <View className="mt-6 rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-raised">
                  {facts.map((f, i) => (
                    <TouchableOpacity
                      key={f.label}
                      disabled={!f.onPress}
                      onPress={f.onPress}
                      activeOpacity={0.8}
                      className={`flex-row items-center px-4 py-3 ${i > 0 ? "border-t border-line dark:border-night-line" : ""}`}
                    >
                      <Feather name={f.icon} size={16} color={soft} />
                      <View className="flex-1 ml-3">
                        <Text className="text-xs text-ink-soft dark:text-night-soft">{f.label}</Text>
                        <Text
                          numberOfLines={1}
                          className={`font-bold ${f.onPress ? "text-primary-deep dark:text-primary-light" : "text-ink dark:text-white"}`}
                        >
                          {f.value}
                        </Text>
                      </View>
                      {f.onPress ? <Feather name="chevron-right" size={16} color={accent} /> : null}
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {socials.length > 0 && (
                <View className="mt-6 flex-row flex-wrap" style={{ gap: 10 }}>
                  {socials.map((s) => (
                    <TouchableOpacity
                      key={s.key}
                      onPress={() => openUrl(s.url!)}
                      accessibilityLabel={s.key}
                      className="w-12 h-12 rounded-xl items-center justify-center border border-line dark:border-night-line bg-white dark:bg-night-raised"
                    >
                      <Ionicons name={s.icon as any} size={22} color={accent} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {photos.length > 0 && (
                <View className="mt-6">
                  <SectionTitle>Gallery</SectionTitle>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {photos.map((p) => (
                      <Image
                        key={p.id}
                        source={{ uri: p.url }}
                        className="w-56 h-36 rounded-xl bg-sand dark:bg-night-line"
                        resizeMode="cover"
                        accessibilityLabel={p.caption ?? undefined}
                      />
                    ))}
                  </ScrollView>
                </View>
              )}

              {teachers.length > 0 && (
                <View className="mt-6">
                  <SectionTitle>Teachers</SectionTitle>
                  {teachers.map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      disabled={!t.slug}
                      onPress={() => router.push(`/expert/${t.slug}` as any)}
                      activeOpacity={0.85}
                      className="flex-row items-center p-3 mb-3 rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-raised"
                    >
                      {t.avatarUrl && !t.avatarUrl.includes("/svg") ? (
                        <Image source={{ uri: t.avatarUrl }} className="w-12 h-12 rounded-xl bg-sand" />
                      ) : (
                        <View className="w-12 h-12 rounded-xl bg-rose-tint dark:bg-rose-night items-center justify-center">
                          <Text className="text-lg font-extrabold text-rose dark:text-rose-light">
                            {t.displayName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View className="flex-1 ml-3">
                        <View className="flex-row items-center">
                          <Text numberOfLines={1} className="font-extrabold text-ink dark:text-white flex-shrink">
                            {t.displayName}
                          </Text>
                          {t.isVerified ? (
                            <MaterialIcons name="verified" size={15} color="#1E6B4F" style={{ marginLeft: 4 }} />
                          ) : null}
                        </View>
                        {t.tagline || t.subjects.length > 0 ? (
                          <Text numberOfLines={1} className="text-sm text-ink-soft dark:text-night-soft mt-0.5">
                            {t.tagline || t.subjects.join(", ")}
                          </Text>
                        ) : null}
                      </View>
                      <Feather name="chevron-right" size={18} color={accent} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {!org.description && org.specialties.length === 0 && facts.length === 0 && teachers.length === 0 && (
                <Text className="mt-6 text-center text-ink-soft dark:text-night-soft">
                  Nothing added here yet.
                </Text>
              )}
            </View>
          )}

          {activeTab === "content" && (
            <View className="mt-5">
              {kinds.length > 1 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
                  className="mb-5"
                >
                  {[{ kind: null, label: "All" }, ...kinds].map((k) => {
                    const active = activeKind === k.kind;
                    return (
                      <TouchableOpacity
                        key={k.kind ?? "all"}
                        onPress={() => setKind(k.kind)}
                        activeOpacity={0.85}
                        accessibilityState={{ selected: active }}
                        className={`px-4 h-10 rounded-full items-center justify-center border ${
                          active
                            ? "bg-primary-deep border-primary-deep"
                            : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                        }`}
                      >
                        <Text className={`font-bold ${active ? "text-white" : "text-ink dark:text-white"}`}>
                          {k.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
              <View className="px-5">
                {items.slice(0, limit).map((item) => (
                  <CatalogueCard key={`${item.kind}-${item.id}`} item={item} />
                ))}
              </View>
            </View>
          )}

          {activeTab === "reviews" && (
            <View className="mx-5 mt-6">
              <OrgReviews
                organizationId={org.id}
                orgName={org.name}
                returnTo={returnTo}
                onSubmitted={() => setReloadKey((k) => k + 1)}
              />
            </View>
          )}

          {activeTab === "posts" && (
            <View className="mx-5 mt-6">
              <PostList posts={posts} returnTo={returnTo} showAuthor limit={limit} />
            </View>
          )}

          {(activeTab === "content" || activeTab === "posts") && limit < total ? (
            <TouchableOpacity
              onPress={showMore}
              activeOpacity={0.85}
              className="mx-5 mt-1 h-12 rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised flex-row items-center justify-center"
            >
              <Text className="font-bold text-primary-deep dark:text-primary-light">Show more</Text>
              <Feather name="chevron-down" size={16} color={accent} style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

export default OrganisationScreen;
