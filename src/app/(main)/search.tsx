import Blob from "@/components/Blob";
import { KindChip, RatingInline, TeacherLine } from "@/components/card/CardBits";
import { paletteFor } from "@/components/card/ContentCover";
import OfferPrice from "@/components/card/OfferPrice";
import { KindTint, themeColors, tintColors, type ContentKind } from "@/constants/theme";
import TeacherRailCard from "@/components/TeacherRailCard";
import { loadLiveTeacherIds } from "@/utils/liveApi";
import { effectivePricing, type PricedItem } from "@/utils/searchPricing";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router, useLocalSearchParams, type Href } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Keyboard,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const SEARCH_LIMIT = 10;
const MIN_CHARS = 2;
const DEBOUNCE_MS = 350;
const RECENT_KEY = "recent_searches";
const RECENT_MAX = 6;
const SECTION_PREVIEW = 3;
const THUMB = { width: 128, height: 72 };

type Kind = "test" | "note" | "course" | "bundle";

type ContentResult = PricedItem & {
  id: number;
  slug: string;
  title: string;
  thumbnailUrl: string | null;
  teacherName?: string | null;
  teacherIsVerified?: boolean;
  teacherAvatarUrl?: string | null;
  teacherSlug?: string | null;
  examName?: string | null;
  category?: string | null;
  rating?: number | null;
  reviewsCount?: number | null;
  ratingsCount?: number | null;
  itemCount?: number | null;
  pageCount?: number | null;
};

type TeacherResult = {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  slug: string;
  isVerified: boolean;
  testCount: number;
  courseCount: number;
  resourceCount?: number;
  followerCount?: number;
  studentCount?: number;
};

type OrgResult = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  location: string | null;
  orgType?: string | null;
};

type Results = Record<Kind, ContentResult[]> & {
  teachers: TeacherResult[];
  organizations: OrgResult[];
};

type Tab = "all" | Kind | "educators";

const KINDS: {
  kind: Kind;
  title: string;
  tab: string;
  tint: ContentKind;
  href: (slug: string) => string;
  listing: string;
}[] = [
  { kind: "test", title: "Mock tests", tab: "Mock tests", tint: "test", href: (s) => `/tests/${s}`, listing: "/tests" },
  { kind: "note", title: "Study notes", tab: "Notes", tint: "note", href: (s) => `/product/${s}`, listing: "/shop" },
  { kind: "course", title: "Courses", tab: "Courses", tint: "course", href: (s) => `/course/${s}`, listing: "/courses" },
  { kind: "bundle", title: "Bundles", tab: "Bundles", tint: "bundle", href: (s) => `/bundles/${s}`, listing: "/bundles" },
];

const BROWSE: { label: string; icon: FeatherIconName; href: string; tint: ContentKind }[] = [
  { label: "Mock tests", icon: "clipboard", href: "/tests", tint: "test" },
  { label: "Study notes", icon: "book-open", href: "/shop", tint: "note" },
  { label: "Live tests", icon: "radio", href: "/live", tint: "live" },
  { label: "Courses", icon: "play-circle", href: "/courses", tint: "course" },
  { label: "Bundles", icon: "package", href: "/bundles", tint: "bundle" },
  { label: "1:1 classes", icon: "users", href: "/one-on-one", tint: "teacher" },
];

const hasContent = (t: TeacherResult) =>
  (t.testCount || 0) + (t.courseCount || 0) + (t.resourceCount || 0) > 0;

const readRecent = async (): Promise<string[]> => {
  try {
    const raw = await SecureStore.getItemAsync(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

const writeRecent = (list: string[]) => {
  SecureStore.setItemAsync(RECENT_KEY, JSON.stringify(list)).catch(() => {});
};

const KIND_ICON: Record<ContentKind, FeatherIconName> = {
  test: "clipboard",
  note: "book-open",
  course: "play-circle",
  bundle: "package",
  live: "radio",
  teacher: "user",
};

// Stands in for a missing thumbnail at the same 16:9 size: the exam name on a pastel tile.
const SearchCover = ({ kind, seed, text }: { kind: ContentKind; seed: number; text: string }) => {
  const { colorScheme } = useColorScheme();
  const t = tintColors(paletteFor(seed), colorScheme);
  return (
    <View className="w-full h-full px-2 py-1.5 justify-between" style={{ backgroundColor: t.bg }}>
      <View pointerEvents="none" style={{ position: "absolute", right: -22, bottom: -30 }}>
        <Blob size={70} variant={seed} color={t.blob} />
      </View>
      <View
        className="w-5 h-5 rounded-md items-center justify-center bg-white dark:bg-night-raised border"
        style={{ borderColor: t.fg }}
      >
        <Feather name={KIND_ICON[kind]} size={11} color={t.fg} />
      </View>
      <Text numberOfLines={2} className="text-[12px] leading-[14px] font-extrabold pr-3" style={{ color: t.fg }}>
        {text}
      </Text>
    </View>
  );
};

// ─── Pieces ────────────────────────────────────────────────────────────────

const Highlight = ({ text, query }: { text: string; query: string }) => {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <Text className="text-primary-deep dark:text-primary-light">{text.slice(at, at + q.length)}</Text>
      {text.slice(at + q.length)}
    </>
  );
};

const ResultRow = ({
  item,
  kind,
  query,
  onOpen,
}: {
  item: ContentResult;
  kind: Kind;
  query: string;
  onOpen: () => void;
}) => {
  const meta = KINDS.find((k) => k.kind === kind)!;
  const { price, listPrice, teacherOffer } = effectivePricing(item);
  const hasExam = !!item.examName && item.examName !== "Unspecified";
  const exam =
    item.examName && item.examName !== "Unspecified" ? item.examName : item.category || meta.tab;
  const rated = Number(item.rating) > 0 && (item.reviewsCount ?? item.ratingsCount ?? 0) > 0;
  const fact =
    kind === "bundle" && item.itemCount
      ? `${item.itemCount} items`
      : kind === "note" && item.pageCount
        ? `${item.pageCount} pages`
        : null;

  return (
    <TouchableOpacity
      onPress={onOpen}
      activeOpacity={0.85}
      className="flex-row bg-white dark:bg-night-raised rounded-2xl p-3 mb-3 border border-line dark:border-night-line"
    >
      <View
        style={THUMB}
        className="rounded-lg overflow-hidden border border-line dark:border-night-line"
      >
        {item.thumbnailUrl ? (
          <Image source={{ uri: item.thumbnailUrl }} className="w-full h-full" resizeMode="cover" />
        ) : (
          <SearchCover kind={meta.tint} seed={item.id} text={hasExam ? (item.examName as string) : item.title} />
        )}
      </View>
      <View className="flex-1 ml-3">
        <View className="flex-row items-center mb-1">
          <KindChip label={exam} tint={meta.tint} />
        </View>
        <Text numberOfLines={2} className="text-sm leading-[18px] font-extrabold text-ink dark:text-white">
          <Highlight text={item.title} query={query} />
        </Text>
        <View className="mt-1">
          <TeacherLine name={item.teacherName} verified={item.teacherIsVerified} tint={meta.tint} small />
        </View>
        <View className="flex-row items-center mt-1">
          <RatingInline rating={item.rating} count={item.reviewsCount ?? item.ratingsCount} small />
          {fact ? (
            <Text className={`text-[11px] font-semibold text-ink-soft dark:text-night-soft${rated ? " ml-2" : ""}`}>{fact}</Text>
          ) : null}
        </View>
        <View className="flex-row items-end justify-between mt-2">
          <OfferPrice price={price} listPrice={listPrice} size="sm" />
          {teacherOffer ? (
            <Text className="text-[10px] font-bold text-mint dark:text-mint-light mb-0.5">
              Teacher offer
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const EducatorRow = ({
  name,
  avatar,
  verified,
  detail,
  kind,
  onOpen,
}: {
  name: string;
  avatar: string | null;
  verified?: boolean;
  detail: string;
  kind: "teacher" | "org";
  onOpen: () => void;
}) => {
  const { colorScheme } = useColorScheme();
  const c = tintColors(KindTint.teacher, colorScheme);
  return (
    <TouchableOpacity
      onPress={onOpen}
      activeOpacity={0.85}
      className="flex-row items-center bg-white dark:bg-night-raised rounded-2xl p-3 mb-3 border border-line dark:border-night-line"
    >
      <View
        className={`w-12 h-12 ${kind === "org" ? "rounded-xl" : "rounded-full"} overflow-hidden items-center justify-center`}
        style={{ backgroundColor: c.bg }}
      >
        {avatar ? (
          <Image source={{ uri: avatar }} className="w-full h-full" />
        ) : (
          <Feather name={kind === "org" ? "home" : "user"} size={20} color={c.fg} />
        )}
      </View>
      <View className="flex-1 ml-3">
        <View className="flex-row items-center">
          <Text numberOfLines={1} className="text-sm font-extrabold text-ink dark:text-white flex-shrink">
            {name}
          </Text>
          {verified ? (
            <MaterialIcons name="verified" size={14} color="#1E6B4F" style={{ marginLeft: 4 }} />
          ) : null}
        </View>
        <Text numberOfLines={1} className="text-xs text-ink-soft dark:text-night-soft mt-0.5">
          {detail}
        </Text>
      </View>
      <Feather name="chevron-right" size={20} color={colorScheme === "dark" ? "#A9B0C2" : "#4A5063"} />
    </TouchableOpacity>
  );
};

const SectionTitle = ({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) => (
  <View className="flex-row items-center justify-between mt-6 mb-3">
    <Text className="text-lg font-extrabold text-ink dark:text-white">{title}</Text>
    {action ? (
      <TouchableOpacity onPress={onAction} hitSlop={8} className="flex-row items-center">
        <Text className="text-sm font-bold text-primary-deep dark:text-primary-light mr-0.5">{action}</Text>
        {action === "Clear" ? null : <Feather name="chevron-right" size={16} color="#3A9590" />}
      </TouchableOpacity>
    ) : null}
  </View>
);

const Chip = ({
  label,
  icon,
  active,
  onPress,
  onRemove,
}: {
  label: string;
  icon?: FeatherIconName;
  active?: boolean;
  onPress: () => void;
  onRemove?: () => void;
}) => {
  const { colorScheme } = useColorScheme();
  const soft = colorScheme === "dark" ? "#A9B0C2" : "#4A5063";
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      className={`flex-row items-center rounded-full px-3.5 py-2 mr-2 mb-2 border ${
        active
          ? "bg-primary-deep border-primary-deep"
          : "bg-white dark:bg-night-raised border-line dark:border-night-line"
      }`}
    >
      {icon ? <Feather name={icon} size={13} color={active ? "#FFFFFF" : soft} /> : null}
      <Text
        numberOfLines={1}
        className={`text-[13px] font-bold ${icon ? "ml-1.5" : ""} ${
          active ? "text-white" : "text-ink dark:text-white"
        }`}
      >
        {label}
      </Text>
      {onRemove ? (
        <TouchableOpacity onPress={onRemove} hitSlop={8} className="ml-1.5">
          <Feather name="x" size={13} color={soft} />
        </TouchableOpacity>
      ) : null}
    </TouchableOpacity>
  );
};

const SkeletonRows = () => (
  <View className="px-4 pt-4">
    {[0, 1, 2, 3, 4].map((i) => (
      <View
        key={i}
        className="flex-row bg-white dark:bg-night-raised rounded-2xl p-3 mb-3 border border-line dark:border-night-line"
      >
        <View style={THUMB} className="rounded-lg bg-sand dark:bg-night" />
        <View className="flex-1 ml-3">
          <View className="h-4 w-20 rounded-md bg-sand dark:bg-night" />
          <View className="h-4 w-full rounded-md bg-sand dark:bg-night mt-2" />
          <View className="h-4 w-2/3 rounded-md bg-sand dark:bg-night mt-1.5" />
          <View className="h-5 w-16 rounded-md bg-sand dark:bg-night mt-3" />
        </View>
      </View>
    ))}
  </View>
);

// ─── Screen ────────────────────────────────────────────────────────────────

const SearchScreen = () => {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const c = themeColors(colorScheme);
  const soft = isDark ? "#A9B0C2" : "#4A5063";

  const [query, setQuery] = useState(q || "");
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setQuery(q || "");
  }
  const [searched, setSearched] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<Tab>("all");
  const [recent, setRecent] = useState<string[]>([]);
  const [trending, setTrending] = useState<ContentResult[]>([]);
  const [liveIds, setLiveIds] = useState<Set<number>>(new Set());
  const requestId = useRef(0);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    readRecent().then(setRecent);
    loadLiveTeacherIds().then(setLiveIds).catch(() => {});
    fetch(`${BASE_URL}/_api/tests/list?sortBy=popular&page=1&limit=10`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const payload = data?.json || data;
        if (Array.isArray(payload?.tests)) setTrending(payload.tests);
      })
      .catch(() => {});
  }, []);

  const remember = useCallback((term: string) => {
    const t = term.trim();
    if (t.length < MIN_CHARS) return;
    setRecent((prev) => {
      const next = [t, ...prev.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, RECENT_MAX);
      writeRecent(next);
      return next;
    });
  }, []);

  const runSearch = useCallback(async (term: string) => {
    const t = term.trim();
    const id = ++requestId.current;
    if (t.length < MIN_CHARS) {
      setResults(null);
      setSearched("");
      setLoading(false);
      setError(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(
        `${BASE_URL}/_api/homepage/search?q=${encodeURIComponent(t)}&limit=${SEARCH_LIMIT}`,
      );
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      if (id !== requestId.current) return;
      const p = data.json || data;
      setResults({
        test: p.tests || [],
        note: p.products || [],
        course: p.courses || [],
        bundle: p.bundles || [],
        teachers: (p.teachers || [])
          .filter(hasContent)
          .sort(
            (a: TeacherResult, b: TeacherResult) =>
              (b.followerCount || 0) + (b.resourceCount || 0) - ((a.followerCount || 0) + (a.resourceCount || 0)),
          ),
        organizations: p.organizations || [],
      });
      setSearched(t);
      setTab("all");
    } catch {
      if (id === requestId.current) setError(true);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => runSearch(query), query === (q || "") ? 0 : DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, q, runSearch]);

  const searchFor = (term: string) => {
    setQuery(term);
    remember(term);
    Keyboard.dismiss();
  };

  const open = (href: string) => {
    remember(searched || query);
    router.push(href as Href);
  };

  const counts = useMemo(() => {
    if (!results) return null;
    const educators = results.teachers.length + results.organizations.length;
    const byKind = Object.fromEntries(KINDS.map((k) => [k.kind, results[k.kind].length])) as Record<Kind, number>;
    const total = KINDS.reduce((n, k) => n + byKind[k.kind], 0) + educators;
    return { byKind, educators, total };
  }, [results]);

  const trendingExams = useMemo(() => {
    const seen = new Set<string>();
    for (const t of trending) {
      const name = t.examName?.trim();
      if (name && name !== "Unspecified") seen.add(name);
    }
    return [...seen].slice(0, 8);
  }, [trending]);

  const renderKind = (kind: Kind, limit?: number) => {
    if (!results) return null;
    const list = results[kind];
    const meta = KINDS.find((k) => k.kind === kind)!;
    const shown = limit ? list.slice(0, limit) : list;
    return shown.map((item) => (
      <ResultRow
        key={`${kind}-${item.id}`}
        item={item}
        kind={kind}
        query={searched}
        onOpen={() => open(meta.href(item.slug))}
      />
    ));
  };

  // How many of the results belong to each teacher, so a card can say why it showed up.
  const teacherMatches = useMemo(() => {
    const bySlug = new Map<string, number>();
    if (!results) return bySlug;
    for (const k of KINDS) {
      for (const item of results[k.kind]) {
        if (item.teacherSlug) bySlug.set(item.teacherSlug, (bySlug.get(item.teacherSlug) || 0) + 1);
      }
    }
    return bySlug;
  }, [results]);

  const teacherCard = (t: TeacherResult, fill: boolean) => {
    const matches = teacherMatches.get(t.slug) || 0;
    return (
      <TeacherRailCard
        key={`t-${t.id}`}
        fill={fill}
        teachesLive={liveIds.has(t.id)}
        match={
          matches > 0
            ? `${matches} ${matches === 1 ? "item matches" : "items match"} "${searched}"`
            : null
        }
        teacher={{ ...t, displayName: t.displayName.trim(), avatarUrl: t.avatarUrl ?? null }}
      />
    );
  };

  const orgRows = () =>
    results?.organizations.map((o) => (
      <EducatorRow
        key={`o-${o.id}`}
        name={o.name}
        avatar={o.logoUrl}
        kind="org"
        detail={o.location || "Institute"}
        onOpen={() => open(`/organisation/${o.slug}`)}
      />
    ));

  // A search for a teacher by name puts their card first.
  const teacherFirst =
    !!results &&
    searched.length > 0 &&
    results.teachers.some((t) => t.displayName.toLowerCase().includes(searched.toLowerCase()));

  const educatorRail = () =>
    results && counts && counts.educators > 0 ? (
      <View>
        <SectionTitle
          title="Educators"
          action={results.organizations.length > 0 || results.teachers.length > 2 ? `See all ${counts.educators}` : undefined}
          onAction={() => setTab("educators")}
        />
        {results.teachers.length === 1 ? (
          teacherCard(results.teachers[0], true)
        ) : results.teachers.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-4"
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
          >
            {results.teachers.map((t) => teacherCard(t, false))}
          </ScrollView>
        ) : (
          orgRows()
        )}
      </View>
    ) : null;

  const browseAll = (kind: Kind) => {
    const meta = KINDS.find((k) => k.kind === kind)!;
    return (
      <TouchableOpacity
        onPress={() => open(`${meta.listing}?q=${encodeURIComponent(searched)}`)}
        activeOpacity={0.85}
        className="flex-row items-center justify-center rounded-xl py-3.5 mt-1 bg-primary-tint dark:bg-primary-night border border-line dark:border-night-line"
      >
        <Text className="text-sm font-extrabold text-primary-deep dark:text-primary-light mr-1.5">
          More {meta.title.toLowerCase()} for &quot;{searched}&quot;
        </Text>
        <Feather name="arrow-right" size={15} color={isDark ? "#86D0CA" : "#1F5C63"} />
      </TouchableOpacity>
    );
  };

  const trendingBlock = trending.length > 0 && (
    <View>
      <SectionTitle title="Popular with students" action="All tests" onAction={() => open("/tests")} />
      {trending.slice(0, 5).map((t) => (
        <ResultRow key={`trend-${t.id}`} item={t} kind="test" query="" onOpen={() => open(`/tests/${t.slug}`)} />
      ))}
    </View>
  );

  const examChips = trendingExams.length > 0 && (
    <View>
      <SectionTitle title="Popular exams" />
      <View className="flex-row flex-wrap">
        {trendingExams.map((e) => (
          <Chip key={e} label={e} icon="trending-up" onPress={() => searchFor(e)} />
        ))}
      </View>
    </View>
  );

  const tabs: { key: Tab; label: string; count: number }[] = counts
    ? [
        { key: "all" as Tab, label: "All", count: counts.total },
        ...KINDS.map((k) => ({ key: k.kind as Tab, label: k.tab, count: counts.byKind[k.kind] })),
        { key: "educators" as Tab, label: "Educators", count: counts.educators },
      ].filter((t) => t.key === "all" || t.count > 0)
    : [];

  const idle = query.trim().length < MIN_CHARS;

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top"]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={c.page} />

      <View className="flex-row items-center px-4 pt-3 pb-3 gap-3">
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-11 h-11 rounded-full bg-sand dark:bg-night-raised items-center justify-center"
        >
          <Feather name="chevron-left" size={22} color={soft} />
        </TouchableOpacity>
        <View className="flex-1 flex-row items-center bg-white dark:bg-night-raised border border-line dark:border-night-line rounded-full px-4 h-12">
          <Feather name="search" size={17} color={soft} />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => remember(query)}
            placeholder="Exam, subject or teacher"
            placeholderTextColor={isDark ? "#7C8396" : "#7C8396"}
            className="flex-1 ml-2.5 text-ink dark:text-white text-[15px] font-medium"
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus={!q}
          />
          {query.length > 0 ? (
            <TouchableOpacity
              onPress={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              hitSlop={10}
              className="w-6 h-6 rounded-full bg-sand dark:bg-night items-center justify-center"
            >
              <Feather name="x" size={13} color={soft} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {!idle && counts && counts.total > 0 && !loading ? (
        <View className="border-b border-line dark:border-night-line">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 6 }}
            keyboardShouldPersistTaps="handled"
          >
            {tabs.map((t) => (
              <Chip
                key={t.key}
                label={t.key === "all" ? `All ${t.count}` : `${t.label} ${t.count}`}
                active={tab === t.key}
                onPress={() => setTab(t.key)}
              />
            ))}
          </ScrollView>
        </View>
      ) : (
        <View className="border-b border-line dark:border-night-line" />
      )}

      {idle ? (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {recent.length > 0 ? (
            <View>
              <SectionTitle
                title="Recent searches"
                action="Clear"
                onAction={() => {
                  setRecent([]);
                  writeRecent([]);
                }}
              />
              <View className="flex-row flex-wrap">
                {recent.map((r) => (
                  <Chip
                    key={r}
                    label={r}
                    icon="clock"
                    onPress={() => searchFor(r)}
                    onRemove={() =>
                      setRecent((prev) => {
                        const next = prev.filter((x) => x !== r);
                        writeRecent(next);
                        return next;
                      })
                    }
                  />
                ))}
              </View>
            </View>
          ) : null}

          {examChips}

          <SectionTitle title="Browse" />
          <View className="flex-row flex-wrap" style={{ gap: 10 }}>
            {BROWSE.map((b) => {
              const t = tintColors(KindTint[b.tint], colorScheme);
              return (
                <TouchableOpacity
                  key={b.href}
                  onPress={() => router.push(b.href as Href)}
                  activeOpacity={0.85}
                  style={{ flexBasis: "30%", flexGrow: 1, backgroundColor: t.bg }}
                  className="rounded-2xl py-4 items-center"
                >
                  <Feather name={b.icon} size={20} color={t.fg} />
                  <Text className="text-xs font-extrabold mt-2" style={{ color: t.fg }}>
                    {b.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {trendingBlock}
        </ScrollView>
      ) : loading && !results ? (
        <SkeletonRows />
      ) : error ? (
        <View className="flex-1 items-center justify-center px-8">
          <Feather name="wifi-off" size={40} color={soft} />
          <Text className="text-ink dark:text-white font-extrabold text-lg mt-4 mb-1">
            Could not search right now
          </Text>
          <Text className="text-ink-soft dark:text-night-soft text-center text-sm mb-6">
            Check your connection and try again.
          </Text>
          <TouchableOpacity onPress={() => runSearch(query)} className="bg-primary-deep px-6 py-3 rounded-xl">
            <Text className="text-white font-extrabold">Try again</Text>
          </TouchableOpacity>
        </View>
      ) : results && counts ? (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          style={{ opacity: loading ? 0.6 : 1 }}
        >
          {counts.total === 0 ? (
            <View>
              <View className="items-center pt-10 pb-2 px-6">
                <View className="w-16 h-16 rounded-full bg-sand dark:bg-night-raised items-center justify-center mb-4">
                  <Feather name="search" size={26} color={soft} />
                </View>
                <Text className="text-ink dark:text-white font-extrabold text-lg text-center">
                  No matches for &quot;{searched}&quot;
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center text-sm mt-1">
                  Try the exam name, like &quot;SSC CGL&quot;, or a shorter word.
                </Text>
              </View>
              {examChips}
              {trendingBlock}
            </View>
          ) : tab === "all" ? (
            <View>
              {teacherFirst ? educatorRail() : null}
              {KINDS.filter((k) => counts.byKind[k.kind] > 0).map((k, i) => (
                <View key={k.kind}>
                  <SectionTitle
                    title={k.title}
                    action={counts.byKind[k.kind] > SECTION_PREVIEW ? `See all ${counts.byKind[k.kind]}` : undefined}
                    onAction={() => setTab(k.kind)}
                  />
                  {renderKind(k.kind, SECTION_PREVIEW)}
                  {i === 0 && !teacherFirst ? educatorRail() : null}
                </View>
              ))}
              {!teacherFirst && KINDS.every((k) => counts.byKind[k.kind] === 0) ? educatorRail() : null}
            </View>
          ) : tab === "educators" ? (
            <View className="pt-4" style={{ gap: 12 }}>
              {results.teachers.map((t) => teacherCard(t, true))}
              <View>{orgRows()}</View>
            </View>
          ) : (
            <View className="pt-4">
              {renderKind(tab)}
              {browseAll(tab)}
            </View>
          )}
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
};

export default SearchScreen;
