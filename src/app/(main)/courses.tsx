import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import BottomTabs from "@/components/BottomTabs";
import CardGrid from "@/components/card/CardGrid";
import FeaturedRow from "@/components/card/FeaturedRow";
import HomeContentCard from "@/components/HomeContentCard";
import { useCatalogueFeatured } from "@/hooks/useCatalogueFeatured";
import StoreHeader from "@/components/StoreHeader";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

const SORT_OPTIONS = [
  { label: "Newest", value: "newest" },
  { label: "Popular", value: "popular" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
];

const PAGE_SIZE = 6;

// Windows large page counts down to a fixed-width strip: first, last,
// and a couple of neighbors around the current page, with "…" gaps.
function getPaginationRange(
  current: number,
  total: number,
  siblingCount = 1,
): (number | "dots")[] {
  const totalNumbers = siblingCount * 2 + 5;
  if (totalNumbers >= total) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const leftSiblingIndex = Math.max(current - siblingCount, 1);
  const rightSiblingIndex = Math.min(current + siblingCount, total);
  const shouldShowLeftDots = leftSiblingIndex > 2;
  const shouldShowRightDots = rightSiblingIndex < total - 1;

  if (!shouldShowLeftDots && shouldShowRightDots) {
    const leftItemCount = 3 + siblingCount * 2;
    const leftRange = Array.from({ length: leftItemCount }, (_, i) => i + 1);
    return [...leftRange, "dots", total];
  }

  if (shouldShowLeftDots && !shouldShowRightDots) {
    const rightItemCount = 3 + siblingCount * 2;
    const rightRange = Array.from(
      { length: rightItemCount },
      (_, i) => total - rightItemCount + i + 1,
    );
    return [1, "dots", ...rightRange];
  }

  const middleRange = Array.from(
    { length: rightSiblingIndex - leftSiblingIndex + 1 },
    (_, i) => leftSiblingIndex + i,
  );
  return [1, "dots", ...middleRange, "dots", total];
}

const LEVELS = ["All Levels", "beginner", "intermediate", "advanced"];

const LANGUAGES = [
  "All Languages",
  "Hindi",
  "English",
  "Tamil",
  "Telugu",
  "Marathi",
  "Bengali",
  "Gujarati",
  "Others",
];

// ── Separate component so filter interactions don't re-render CourseScreen ──
function FilterSidebarContent({
  initialFilters,
  onApply,
  onClose,
}: {
  initialFilters: {
    search: string;
    price: string;
    level: string;
    lang: string;
  };
  onApply: (f: {
    search: string;
    price: string;
    level: string;
    lang: string;
  }) => void;
  onClose: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const [search, setSearch] = useState(initialFilters.search);
  const [price, setPrice] = useState(initialFilters.price);
  const [level, setLevel] = useState(initialFilters.level);
  const [lang, setLang] = useState(initialFilters.lang);
  const [showLevelModal, setShowLevelModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);

  const sheetHeight = Dimensions.get("window").height * 0.7;
  const translateY = useSharedValue(sheetHeight);

  useEffect(() => {
    translateY.value = withTiming(0, { duration: 350 });
  }, [translateY]);

  const handleClose = useCallback(() => {
    translateY.value = withTiming(
      sheetHeight,
      { duration: 300 },
      (finished) => {
        if (finished) {
          scheduleOnRN(onClose);
        }
      },
    );
  }, [onClose, sheetHeight, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const clearAll = () => {
    setSearch("");
    setPrice("all");
    setLevel("All Levels");
    setLang("All Languages");
  };

  return (
    <View className="flex-1 justify-end">
      {/* Backdrop with Fade */}
      <Animated.View
        entering={FadeIn.duration(300)}
        exiting={FadeOut.duration(200)}
        className="absolute inset-0 bg-black/50"
      >
        <Pressable onPress={handleClose} className="flex-1" />
      </Animated.View>

      {/* Sheet with Manual Slide */}
      <Animated.View
        className="absolute bottom-0 w-full bg-white dark:bg-night rounded-t-2xl shadow-2xl overflow-hidden"
        style={[{ height: sheetHeight }, animatedStyle]}
      >
        <InsetSafeAreaView edges={["bottom"]} className="flex-1">
          {/* Drag Handle Container */}
          <View className="items-center pt-3 pb-1">
            <View className="w-12 h-1.5 bg-line dark:bg-night-line rounded-full" />
          </View>

          <View className="flex-row items-center justify-between px-7 py-4">
            <View className="flex-row items-center">
              <Text className="text-2xl font-extrabold text-ink dark:text-white">
                Filters
              </Text>
              <TouchableOpacity
                onPress={clearAll}
                className="ml-4 px-3 py-1 bg-lavender-tint dark:bg-lavender-night rounded-md"
              >
                <Text className="text-xs font-bold text-lavender dark:text-lavender-light">
                  Clear All
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              className="w-10 h-10 bg-sand dark:bg-night-raised rounded-full items-center justify-center"
            >
              <Feather
                name="x"
                size={20}
                color={isDark ? "#7C8396" : "#5C6377"}
              />
            </TouchableOpacity>
          </View>
          <View className="h-[1px] bg-sand dark:bg-night-raised mx-7" />

          <ScrollView
            className="flex-1 px-6 pt-6"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Search */}
            <View className="mb-8">
              <Text className="text-base font-bold text-ink dark:text-white mb-3">
                Search
              </Text>
              <View className="flex-row items-center bg-sand dark:bg-night-raised/50 rounded-xl border border-line dark:border-night-line px-4 py-1">
                <Feather name="search" size={18} color="#7C8396" />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search courses..."
                  placeholderTextColor={isDark ? "#5C6377" : "#7C8396"}
                  className="flex-1 ml-3 h-12 text-ink dark:text-white"
                />
              </View>
            </View>

            {/* Price Type — static className + dynamic style to avoid NativeWind crash */}
            <View className="mb-8">
              <Text className="text-base font-bold text-ink dark:text-white mb-4">
                Price Type
              </Text>
              <View className="flex-row p-1 bg-sand dark:bg-night-raised rounded-xl">
                {["all", "free", "paid"].map((type) => (
                  <TouchableOpacity
                    key={type}
                    onPress={() => setPrice(type)}
                    className="flex-1 py-3 rounded-lg items-center"
                    style={
                      price === type
                        ? {
                            backgroundColor: isDark ? "#2F3546" : "#ffffff",
                            shadowColor: "#000",
                            shadowOffset: { width: 0, height: 1 },
                            shadowOpacity: 0.05,
                            shadowRadius: 1,
                          }
                        : undefined
                    }
                  >
                    <Text
                      className="text-xs font-extrabold capitalize"
                      style={{
                        color:
                          price === type
                            ? "#3A9590"
                            : isDark
                              ? "#7C8396"
                              : "#5C6377",
                      }}
                    >
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Level */}
            <View className="mb-8">
              <Text className="text-base font-bold text-ink dark:text-white mb-4">
                Course Level
              </Text>
              <TouchableOpacity
                onPress={() => setShowLevelModal(true)}
                className="flex-row items-center justify-between bg-sand dark:bg-night-raised/50 rounded-xl border border-line dark:border-night-line px-5 py-4"
              >
                <Text className="text-ink dark:text-white font-medium capitalize">
                  {level}
                </Text>
                <Feather name="chevron-down" size={18} color="#7C8396" />
              </TouchableOpacity>
            </View>

            {/* Language */}
            <View className="mb-8">
              <Text className="text-base font-bold text-ink dark:text-white mb-4">
                Language
              </Text>
              <TouchableOpacity
                onPress={() => setShowLanguageModal(true)}
                className="flex-row items-center justify-between bg-sand dark:bg-night-raised/50 rounded-xl border border-line dark:border-night-line px-5 py-4"
              >
                <Text className="text-ink dark:text-white font-medium">
                  {lang}
                </Text>
                <Feather name="chevron-down" size={18} color="#7C8396" />
              </TouchableOpacity>
            </View>

            <View className="h-10" />
          </ScrollView>

          <View className="p-6 border-t border-line dark:border-night-line">
            <TouchableOpacity
              onPress={() => {
                translateY.value = withTiming(
                  sheetHeight,
                  { duration: 250 },
                  (finished) => {
                    if (finished) {
                      scheduleOnRN(onApply, { search, price, level, lang });
                    }
                  },
                );
              }}
              className="bg-primary-deep h-14 rounded-xl items-center justify-center shadow-lg"
            >
              <Text className="text-white text-lg font-extrabold">
                Apply Filters
              </Text>
            </TouchableOpacity>
          </View>
        </InsetSafeAreaView>
      </Animated.View>

      {/* Language Selection Modal */}
      <Modal
        visible={showLanguageModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowLanguageModal(false)}
      >
        <Pressable
          onPress={() => setShowLanguageModal(false)}
          className="flex-1 bg-black/20 justify-center items-center px-10"
        >
          <View className="bg-white dark:bg-night rounded-xl w-full max-w-[300px] overflow-hidden shadow-2xl border border-line dark:border-night-line">
            <View className="p-5 border-b border-line dark:border-night-line">
              <Text className="text-lg font-extrabold text-ink dark:text-white">
                Select Language
              </Text>
            </View>
            <ScrollView className="max-h-[300px]">
              {LANGUAGES.map((l) => (
                <TouchableOpacity
                  key={l}
                  onPress={() => {
                    setLang(l);
                    setShowLanguageModal(false);
                  }}
                  className="px-6 py-4 border-b border-line dark:border-night-line/30"
                  style={
                    lang === l
                      ? {
                          backgroundColor: isDark
                            ? "#183133"
                            : "#DCEFEC",
                        }
                      : undefined
                  }
                >
                  <View className="flex-row items-center justify-between">
                    <Text
                      className="text-base"
                      style={{
                        color:
                          lang === l
                            ? "#3A9590"
                            : isDark
                              ? "#A9B0C2"
                              : "#4A5063",
                        fontWeight: lang === l ? "700" : "400",
                      }}
                    >
                      {l}
                    </Text>
                    {lang === l && (
                      <Feather name="check" size={16} color="#3A9590" />
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>

      {/* Level Selection Modal */}
      <Modal
        visible={showLevelModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowLevelModal(false)}
      >
        <Pressable
          onPress={() => setShowLevelModal(false)}
          className="flex-1 bg-black/20 justify-center items-center px-10"
        >
          <View className="bg-white dark:bg-night rounded-xl w-full max-w-[300px] overflow-hidden shadow-2xl border border-line dark:border-night-line">
            <View className="p-5 border-b border-line dark:border-night-line">
              <Text className="text-lg font-extrabold text-ink dark:text-white">
                Select Level
              </Text>
            </View>
            <View>
              {LEVELS.map((lvl) => (
                <TouchableOpacity
                  key={lvl}
                  onPress={() => {
                    setLevel(lvl);
                    setShowLevelModal(false);
                  }}
                  className="px-6 py-4 border-b border-line dark:border-night-line/30"
                  style={
                    level === lvl
                      ? {
                          backgroundColor: isDark
                            ? "#183133"
                            : "#DCEFEC",
                        }
                      : undefined
                  }
                >
                  <View className="flex-row items-center justify-between">
                    <Text
                      className="text-base capitalize"
                      style={{
                        color:
                          level === lvl
                            ? "#3A9590"
                            : isDark
                              ? "#A9B0C2"
                              : "#4A5063",
                        fontWeight: level === lvl ? "700" : "400",
                      }}
                    >
                      {lvl}
                    </Text>
                    {level === lvl && (
                      <Feather name="check" size={16} color="#3A9590" />
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

// ── Main screen ──
const CourseScreen = () => {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<any[]>([]);
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [sort, setSort] = useState("popular");
  const [showSortModal, setShowSortModal] = useState(false);
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Filter States (applied values only)
  const [searchQuery, setSearchQuery] = useState(q ?? "");
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setSearchQuery(q ?? "");
    setPage(1);
  }
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    "All Categories",
  ]);
  const [selectedLevel, setSelectedLevel] = useState("All Levels");
  const [selectedLanguage, setSelectedLanguage] = useState("All Languages");
  const [priceType, setPriceType] = useState("all");

  const fetchCourses = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      let url = `${process.env.EXPO_PUBLIC_BASE_URL}/_api/courses/list?sortBy=${sort}&page=${page}&limit=${PAGE_SIZE}`;

      if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;
      if (selectedCategories[0] !== "All Categories")
        url += `&category=${encodeURIComponent(selectedCategories.join(","))}`;
      if (selectedLevel !== "All Levels") url += `&level=${selectedLevel}`;
      if (selectedLanguage !== "All Languages")
        url += `&language=${selectedLanguage}`;
      if (priceType !== "all") url += `&priceType=${priceType}`;

      const response = await fetch(url);
      const data = await response.json();

      const payload = data.json || data;
      const coursesData = payload.courses || [];
      const pagination = payload.pagination;

      setCourses(coursesData);
      setTotalPages(pagination?.totalPages || 1);
    } catch (err) {
      console.error("Fetch Courses Error:", err);
      setError("Failed to load courses. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }, [
    sort,
    page,
    searchQuery,
    selectedCategories,
    selectedLevel,
    selectedLanguage,
    priceType,
  ]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  const paginationRange = useMemo(
    () => getPaginationRange(page, totalPages),
    [page, totalPages],
  );

  const featured = useCatalogueFeatured<any>(
    "courses",
    !searchQuery.trim() &&
      sort === "popular" &&
      page === 1 &&
      selectedCategories[0] === "All Categories" &&
      selectedLevel === "All Levels" &&
      selectedLanguage === "All Languages" &&
      priceType === "all",
  );

  const [featuredCards, courseCards] = useMemo(() => {
    const card = (course: any, index: number) => (
      <HomeContentCard
        key={course.slug || index}
        kind="course"
        item={{
          ...course,
          thumbnailUrl: course.thumbnailImageUrl || course.thumbnailUrl,
          rating: course.avgRating ?? course.rating,
          studentsEnrolled: course.enrollmentCount,
        }}
        fill
      />
    );
    const picked = new Set(featured.map((course) => course.id));
    return [featured.map(card), courses.filter((course) => !picked.has(course.id)).map(card)];
  }, [courses, featured]);

  const handleApplyFilters = useCallback(
    (f: { search: string; price: string; level: string; lang: string }) => {
      setSearchQuery(f.search);
      setPriceType(f.price);
      setSelectedLevel(f.level);
      setSelectedLanguage(f.lang);
      setPage(1);
      setShowFilterSidebar(false);
    },
    [],
  );

  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={["top"]}>
      <StoreHeader />

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="h-4" />
        {/* Filters & Sorting */}
        <View className="px-5 mb-8 flex-row items-center">
          <TouchableOpacity
            onPress={() => setShowFilterSidebar(true)}
            className="flex-row items-center border border-line dark:border-night-line bg-white dark:bg-night-raised px-4 py-2.5 rounded-lg mr-3 shadow-sm"
          >
            <Feather name="filter" size={16} color="#3A9590" />
            <Text className="ml-2 text-primary-deep dark:text-primary-light font-bold text-sm">Filters</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setShowSortModal(true)}
            className="flex-row items-center border border-line dark:border-night-line bg-white dark:bg-night-raised px-4 py-2.5 rounded-lg flex-1 shadow-sm justify-between"
          >
            <Text
              className="text-ink-soft dark:text-night-soft font-bold text-sm"
              numberOfLines={1}
            >
              {SORT_OPTIONS.find((o) => o.value === sort)?.label}
            </Text>
            <Feather
              name="chevron-down"
              size={16}
              color={colorScheme === "dark" ? "#7C8396" : "#5C6377"}
            />
          </TouchableOpacity>
        </View>


        {searchQuery.trim() ? (
          <View className="px-5 mb-3 flex-row">
            <TouchableOpacity
              onPress={() => {
                setSearchQuery("");
                setPage(1);
              }}
              className="flex-row items-center rounded-full px-3.5 py-2 bg-primary-tint dark:bg-primary-night border border-line dark:border-night-line"
            >
              <Feather name="search" size={13} color="#3A9590" />
              <Text className="mx-1.5 text-[13px] font-bold text-primary-deep dark:text-primary-light">
                Results for &quot;{searchQuery.trim()}&quot;
              </Text>
              <Feather name="x" size={13} color="#3A9590" />
            </TouchableOpacity>
          </View>
        ) : null}
        {/* Content */}
        {loading ? (
          <View className="py-20">
            <ActivityIndicator size="large" color="#3A9590" />
          </View>
        ) : (
          <View className="px-5 pb-10">
            {courses.length > 0 ? (
              <>
                {featuredCards.length > 0 ? (
                  <FeaturedRow title="Featured courses">{featuredCards}</FeaturedRow>
                ) : null}
                <CardGrid>{courseCards}</CardGrid>

                {/* Pagination Controls — static className + dynamic style */}
                {totalPages > 1 && (
                  <View className="flex-row items-center justify-center mt-6 mb-2 gap-3">
                    <TouchableOpacity
                      onPress={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="w-10 h-10 rounded-lg items-center justify-center border"
                      style={{
                        borderColor:
                          page === 1
                            ? isDark
                              ? "#2F3546"
                              : "#e5e7eb"
                            : isDark
                              ? "#3A9590"
                              : "#A9D3CE",
                        backgroundColor:
                          page === 1
                            ? isDark
                              ? "rgba(30,41,59,0.5)"
                              : "#f9fafb"
                            : isDark
                              ? "#231B26"
                              : "#ffffff",
                      }}
                    >
                      <Feather
                        name="chevron-left"
                        size={18}
                        color={page === 1 ? "#7C8396" : "#3A9590"}
                      />
                    </TouchableOpacity>

                    <View className="flex-row items-center gap-1">
                      {paginationRange.map((p, i) =>
                        p === "dots" ? (
                          <View
                            key={`dots-${i}`}
                            className="w-6 h-10 items-center justify-center"
                          >
                            <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">
                              …
                            </Text>
                          </View>
                        ) : (
                          <TouchableOpacity
                            key={p}
                            onPress={() => setPage(p)}
                            className="w-10 h-10 rounded-lg items-center justify-center"
                            style={{
                              backgroundColor:
                                page === p
                                  ? "#3A9590"
                                  : isDark
                                    ? "rgba(30,41,59,0.5)"
                                    : "#f9fafb",
                            }}
                          >
                            <Text
                              className="text-sm font-bold"
                              style={{
                                color:
                                  page === p
                                    ? "#ffffff"
                                    : isDark
                                      ? "#A9B0C2"
                                      : "#4A5063",
                              }}
                            >
                              {p}
                            </Text>
                          </TouchableOpacity>
                        ),
                      )}
                    </View>

                    <TouchableOpacity
                      onPress={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={page === totalPages}
                      className="w-10 h-10 rounded-lg items-center justify-center border"
                      style={{
                        borderColor:
                          page === totalPages
                            ? isDark
                              ? "#2F3546"
                              : "#e5e7eb"
                            : isDark
                              ? "#3A9590"
                              : "#A9D3CE",
                        backgroundColor:
                          page === totalPages
                            ? isDark
                              ? "rgba(30,41,59,0.5)"
                              : "#f9fafb"
                            : isDark
                              ? "#231B26"
                              : "#ffffff",
                      }}
                    >
                      <Feather
                        name="chevron-right"
                        size={18}
                        color={page === totalPages ? "#7C8396" : "#3A9590"}
                      />
                    </TouchableOpacity>
                  </View>
                )}
              </>
            ) : (
              <View className="items-center justify-center py-20 px-8">
                <View className="w-20 h-20 bg-sand dark:bg-night-raised rounded-full items-center justify-center mb-6">
                  <Feather
                    name="video"
                    size={40}
                    color={isDark ? "#2F3546" : "#A9B0C2"}
                  />
                </View>
                <Text className="w-full text-xl font-bold text-ink dark:text-white mb-2 text-center">
                  No courses found
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center">
                  Try adjusting your filters or sorting to find something new.
                </Text>
                <TouchableOpacity
                  onPress={fetchCourses}
                  className="mt-6 px-6 py-2 bg-lavender-tint dark:bg-lavender-night rounded-lg"
                >
                  <Text className="text-lavender dark:text-lavender-light font-bold">Refresh</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        <View className="h-10" />
      </ScrollView>
      <BottomTabs />

      {/* Sort Dropdown Modal — static className + dynamic style */}
      <Modal
        visible={showSortModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowSortModal(false)}
      >
        <Pressable
          onPress={() => setShowSortModal(false)}
          className="flex-1 bg-black/20"
        >
          <View className="flex-1 justify-center items-center px-10">
            <View className="bg-white dark:bg-night-raised rounded-xl w-full max-w-[280px] p-2 shadow-2xl border border-line dark:border-night-line">
              <View className="p-4 border-b border-line dark:border-night-line">
                <Text className="text-base font-extrabold text-ink dark:text-white">
                  Sort by
                </Text>
              </View>

              {SORT_OPTIONS.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  onPress={() => {
                    setSort(option.value);
                    setPage(1);
                    setShowSortModal(false);
                  }}
                  className="flex-row items-center justify-between px-4 py-3.5 rounded-xl"
                  style={
                    sort === option.value
                      ? {
                          backgroundColor: isDark
                            ? "#183133"
                            : "#DCEFEC",
                        }
                      : undefined
                  }
                >
                  <Text
                    className="text-sm font-bold"
                    style={{
                      color:
                        sort === option.value
                          ? "#3A9590"
                          : isDark
                            ? "#A9B0C2"
                            : "#4A5063",
                    }}
                  >
                    {option.label}
                  </Text>
                  {sort === option.value && (
                    <Feather name="check" size={14} color="#3A9590" />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* Filter Bottom Sheet Modal */}
      <Modal
        visible={showFilterSidebar}
        transparent={true}
        animationType="none"
        onRequestClose={() => setShowFilterSidebar(false)}
      >
        <FilterSidebarContent
          initialFilters={{
            search: searchQuery,
            price: priceType,
            level: selectedLevel,
            lang: selectedLanguage,
          }}
          onApply={handleApplyFilters}
          onClose={() => setShowFilterSidebar(false)}
        />
      </Modal>
    </SafeAreaView>
  );
};

export default CourseScreen;
