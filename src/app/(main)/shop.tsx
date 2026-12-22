import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import BottomTabs from "@/components/BottomTabs";
import StoreHeader from "@/components/StoreHeader";
import CardGrid from "@/components/card/CardGrid";
import FeaturedRow from "@/components/card/FeaturedRow";
import HomeContentCard from "@/components/HomeContentCard";
import { useCatalogueFeatured } from "@/hooks/useCatalogueFeatured";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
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

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const PAGE_LIMIT = 20;

const SORT_OPTIONS = [
  { label: "Most Popular", value: "popular" },
  { label: "New Arrival", value: "newest" },
  { label: "Price High to Low", value: "price_desc" },
  { label: "Price Low to High", value: "price_asc" },
];

type Product = {
  id: number;
  title: string;
  price: number;
  discountPrice?: number | null;
  publishedAt: string;
  rating: number | null;
  slug: string;
  teacherAvatar: string;
  teacherIsVerified: boolean;
  teacherName: string;
  teacherSlug: string;
  thumbnailUrl: string;
  totalPurchases: number;
  category: string;
  fileCount: number;
  isPurchased?: boolean;
  views?: number;
  ratingsCount?: number;
};

// ── Separate component so filter interactions don't re-render ShopScreen ──
function FilterSidebarContent({
  initialFilters,
  categories,
  languages,
  onApply,
  onClose,
}: {
  initialFilters: {
    search: string;
    categories: string[];
    minPrice: string;
    maxPrice: string;
    language: string;
  };
  categories: string[];
  languages: string[];
  onApply: (f: {
    search: string;
    categories: string[];
    minPrice: string;
    maxPrice: string;
    language: string;
  }) => void;
  onClose: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const [search, setSearch] = useState(initialFilters.search);
  const [selectedCats, setSelectedCats] = useState<string[]>(
    initialFilters.categories,
  );
  const [minPrice, setMinPrice] = useState(initialFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialFilters.maxPrice);
  const [lang, setLang] = useState(initialFilters.language);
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
    setSelectedCats(["All Categories"]);
    setMinPrice("");
    setMaxPrice("");
    setLang("All Languages");
  };

  const handleApply = () => {
    translateY.value = withTiming(
      sheetHeight,
      { duration: 250 },
      (finished) => {
        if (finished) {
          scheduleOnRN(onApply, {
            search,
            categories: selectedCats,
            minPrice,
            maxPrice,
            language: lang,
          });
        }
      },
    );
  };

  return (
    <View className="flex-1 justify-end">
      {/* Backdrop with Fade */}
      <Animated.View
        entering={FadeIn.duration(300)}
        exiting={FadeOut.duration(200)}
        className="absolute inset-0 bg-black/40"
      >
        <Pressable onPress={handleClose} className="flex-1" />
      </Animated.View>

      {/* Sheet with Manual Slide */}
      <Animated.View
        className="absolute bottom-0 w-full bg-white dark:bg-night rounded-t-2xl shadow-2xl overflow-hidden"
        style={[{ height: sheetHeight }, animatedStyle]}
      >
        <InsetSafeAreaView
          edges={["bottom"]}
          className="flex-1"
          style={{ backgroundColor: isDark ? "#18121A" : "#ffffff" }}
        >
          {/* Drag Handle Container */}
          <View className="items-center pt-3 pb-1">
            <View className="w-12 h-1.5 bg-line dark:bg-night-line rounded-full" />
          </View>

          <View className="flex-row items-center justify-between px-6 py-4 border-b border-line dark:border-night-line">
            <View className="flex-row items-center">
              <Text className="text-2xl font-extrabold text-ink dark:text-white">
                Filters
              </Text>
              <TouchableOpacity
                onPress={clearAll}
                className="ml-4 px-3 py-1 bg-sand dark:bg-night-raised rounded-md"
              >
                <Text className="text-xs font-bold text-ink-soft dark:text-night-soft">
                  Clear All
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={handleClose}>
              <Feather
                name="x"
                size={24}
                color={isDark ? "#7C8396" : "#5C6377"}
              />
            </TouchableOpacity>
          </View>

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
                  placeholder="Search products..."
                  placeholderTextColor={isDark ? "#5C6377" : "#7C8396"}
                  className="flex-1 ml-3 h-12 text-ink dark:text-white"
                />
              </View>
            </View>

            {/* Category */}
            <View className="mb-8">
              <Text className="text-base font-bold text-ink dark:text-white mb-4">
                Category
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {categories.map((cat) => {
                  const isActive = selectedCats.includes(cat);
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setSelectedCats([cat])}
                      className={`px-4 py-2 rounded-lg border ${
                        isActive
                          ? "bg-butter-tint border-primary"
                          : "bg-sand dark:bg-night-raised/50 border-line dark:border-night-line"
                      }`}
                    >
                      <Text
                        className={`text-sm font-bold ${
                          isActive
                            ? "text-primary-deep dark:text-primary-light"
                            : "text-ink-soft dark:text-night-soft"
                        }`}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Price Range */}
            <View className="mb-8">
              <Text className="text-base font-bold text-ink dark:text-white mb-4">
                Price Range (₹)
              </Text>
              <View className="flex-row items-center">
                <TextInput
                  value={minPrice}
                  onChangeText={setMinPrice}
                  placeholder="Min"
                  placeholderTextColor="#7C8396"
                  keyboardType="numeric"
                  className="flex-1 bg-sand dark:bg-night-raised/50 rounded-xl border border-line dark:border-night-line px-4 py-4 text-ink dark:text-white font-bold"
                />
                <Text className="text-ink-soft mx-3 font-bold">-</Text>
                <TextInput
                  value={maxPrice}
                  onChangeText={setMaxPrice}
                  placeholder="Max"
                  placeholderTextColor="#7C8396"
                  keyboardType="numeric"
                  className="flex-1 bg-sand dark:bg-night-raised/50 rounded-xl border border-line dark:border-night-line px-4 py-4 text-ink dark:text-white font-bold"
                />
              </View>
            </View>

            {/* Language */}
            <View className="mb-10">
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
          </ScrollView>

          <View className="p-6 border-t border-line dark:border-night-line">
            <TouchableOpacity
              onPress={handleApply}
              className="bg-primary-deep h-14 rounded-xl items-center justify-center shadow-lg"
            >
              <Text className="text-white text-lg font-extrabold">
                Apply Filters
              </Text>
            </TouchableOpacity>
          </View>
        </InsetSafeAreaView>
      </Animated.View>

      <Modal
        visible={showLanguageModal}
        transparent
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
            <ScrollView
              className="max-h-[300px]"
              showsVerticalScrollIndicator={false}
            >
              {languages.map((l) => (
                <TouchableOpacity
                  key={l}
                  onPress={() => {
                    setLang(l);
                    setShowLanguageModal(false);
                  }}
                  className={`px-6 py-4 border-b border-line dark:border-night-line/30 ${lang === l ? "bg-butter-tint dark:bg-butter-night" : ""}`}
                >
                  <View className="flex-row items-center justify-between">
                    <Text
                      className={`text-base ${lang === l ? "text-butter dark:text-butter-light font-bold" : "text-ink-soft dark:text-night-soft"}`}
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
    </View>
  );
}

const ShopScreen = () => {
  const { colorScheme } = useColorScheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [sort, setSort] = useState("popular");
  const [showSortModal, setShowSortModal] = useState(false);
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter States
  const [searchQuery, setSearchQuery] = useState(q ?? "");
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setSearchQuery(q ?? "");
  }
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    "All Categories",
  ]);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("All Languages");

  const categories = [
    "All Categories",
    "Study Material",
    "Question Bank",
    "Notes",
    "eBooks",
    "Practice Papers",
    "Reference Material",
    "Other",
  ];

  const languages = [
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

  const [showLanguageModal, setShowLanguageModal] = useState(false);

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedCategories(["All Categories"]);
    setMinPrice("");
    setMaxPrice("");
    setSelectedLanguage("All Languages");
  };

  const fetchProducts = useCallback(
    async (pageNum = 1) => {
      try {
        setLoading(true);
        setError(null);

        let url = `${BASE_URL}/_api/shop/list?sort=${sort}&page=${pageNum}&limit=${PAGE_LIMIT}`;

        if (searchQuery.trim())
          url += `&search=${encodeURIComponent(searchQuery.trim())}`;
        if (selectedCategories[0] !== "All Categories") {
          url += `&category=${encodeURIComponent(selectedCategories[0])}`;
        }
        if (minPrice.trim())
          url += `&minPrice=${encodeURIComponent(minPrice.trim())}`;
        if (maxPrice.trim())
          url += `&maxPrice=${encodeURIComponent(maxPrice.trim())}`;
        if (selectedLanguage !== "All Languages") {
          url += `&language=${encodeURIComponent(selectedLanguage)}`;
        }

        console.log("Fetching products from:", url);
        const response = await fetch(url);

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        const payload = data.json || data;
        const productList = payload.products || payload.data?.products || [];
        // console.log("Fetched products:", productList);
        const count =
          payload.totalCount || payload.data?.totalCount || productList.length;

        setProducts(productList);
        setTotalCount(count);
        setCurrentPage(pageNum);
      } catch (error: any) {
        console.error("Error fetching products:", error);
        setError(error.message);
      } finally {
        setLoading(false);
      }
    },
    [
      sort,
      searchQuery,
      selectedCategories,
      minPrice,
      maxPrice,
      selectedLanguage,
    ],
  );

  useEffect(() => {
    fetchProducts(1);
  }, [fetchProducts]);

  const featured = useCatalogueFeatured<Product>(
    "notes",
    !searchQuery.trim() &&
      sort === "popular" &&
      currentPage === 1 &&
      selectedCategories[0] === "All Categories" &&
      !minPrice.trim() &&
      !maxPrice.trim() &&
      selectedLanguage === "All Languages",
  );
  const featuredIds = new Set(featured.map((product) => product.id));
  const noteCard = (product: Product, index: number) => (
    <HomeContentCard key={product.slug || index} kind="note" item={product} fill />
  );

  const totalPages = Math.ceil(totalCount / PAGE_LIMIT);
  const pageWindowStart = Math.max(1, currentPage - 2);
  const pageWindowEnd = Math.min(totalPages, pageWindowStart + 4);
  const pageNumbers: number[] = [];

  for (let page = pageWindowStart; page <= pageWindowEnd; page += 1) {
    pageNumbers.push(page);
  }

  const activeSortLabel = SORT_OPTIONS.find((opt) => opt.value === sort)?.label;

  const handleApplyFilters = useCallback(
    (f: {
      search: string;
      categories: string[];
      minPrice: string;
      maxPrice: string;
      language: string;
    }) => {
      setSearchQuery(f.search);
      setSelectedCategories(f.categories);
      setMinPrice(f.minPrice);
      setMaxPrice(f.maxPrice);
      setSelectedLanguage(f.language);
      setShowFilterSidebar(false);
    },
    [],
  );

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StoreHeader />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        className="bg-paper dark:bg-night"
      >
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
              {activeSortLabel}
            </Text>
            <Feather
              name="chevron-down"
              size={16}
              color={colorScheme === "dark" ? "#7C8396" : "#5C6377"}
            />
          </TouchableOpacity>
        </View>

        {error && (
          <View className="mx-6 mb-4 p-4 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 rounded-lg">
            <Text className="text-red-600 dark:text-red-400 text-center font-medium">
              Error: {error}
            </Text>
            <TouchableOpacity
              onPress={() => fetchProducts(currentPage)}
              className="mt-2"
            >
              <Text className="text-primary-deep dark:text-primary-light text-center font-bold underline">
                Retry
              </Text>
            </TouchableOpacity>
          </View>
        )}


        {searchQuery.trim() ? (
          <View className="px-5 mb-3 flex-row">
            <TouchableOpacity
              onPress={() => setSearchQuery("")}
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
        <View className="px-5 mb-4">
          <Text className="text-ink-soft dark:text-night-soft text-base">
            Found{" "}
            <Text className="text-ink dark:text-white font-extrabold">
              {totalCount}
            </Text>{" "}
            products
          </Text>
        </View>

        {/* Product List */}
        {loading ? (
          <View className="flex-1 items-center justify-center py-10">
            <ActivityIndicator size="large" color="#3A9590" />
          </View>
        ) : (
          <View className="pb-10 px-5">
            {products.length > 0 ? (
              <>
                {featured.length > 0 ? (
                  <FeaturedRow title="Featured study notes">{featured.map(noteCard)}</FeaturedRow>
                ) : null}
                <CardGrid>
                  {products.filter((product) => !featuredIds.has(product.id)).map(noteCard)}
                </CardGrid>
              </>
            ) : (
              <View className="items-center justify-center py-20 px-8">
                <View className="w-20 h-20 bg-sand dark:bg-night-raised rounded-full items-center justify-center mb-6">
                  <Feather
                    name="shopping-bag"
                    size={40}
                    color={colorScheme === "dark" ? "#2F3546" : "#A9B0C2"}
                  />
                </View>
                <Text className="w-full text-xl font-bold text-ink dark:text-white mb-2 text-center">
                  No products found
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center">
                  Try adjusting your filters or sorting to find what you&apos;re
                  looking for.
                </Text>
                <TouchableOpacity
                  onPress={() => fetchProducts(currentPage)}
                  className="mt-6 px-6 py-2 bg-butter-tint dark:bg-butter-night rounded-lg"
                >
                  <Text className="text-butter dark:text-butter-light font-bold">Refresh</Text>
                </TouchableOpacity>
              </View>
            )}

            {products.length > 0 && (
              <View className="pt-6">
                <Text className="text-center text-sm text-ink-soft dark:text-night-soft mb-3">
                  Showing page {currentPage} of {Math.max(totalPages, 1)}
                </Text>

                <View className="flex-row items-center justify-center">
                  <TouchableOpacity
                    onPress={() => fetchProducts(currentPage - 1)}
                    disabled={loading || currentPage <= 1}
                    className={`px-3 py-2 rounded-lg border mr-2 ${
                      currentPage <= 1
                        ? "border-line dark:border-night-line"
                        : "border-line dark:border-night-line"
                    }`}
                  >
                    <Text
                      className={`font-bold ${
                        currentPage <= 1
                          ? "text-ink-soft dark:text-ink-soft"
                          : "text-primary-deep dark:text-primary-light"
                      }`}
                    >
                      Prev
                    </Text>
                  </TouchableOpacity>

                  {pageNumbers.map((pageNum) => (
                    <TouchableOpacity
                      key={pageNum}
                      onPress={() => fetchProducts(pageNum)}
                      disabled={loading || pageNum === currentPage}
                      className={`w-9 h-9 rounded-lg items-center justify-center mx-1 border ${
                        pageNum === currentPage
                          ? "bg-primary-deep border-primary"
                          : "bg-white dark:bg-night border-line dark:border-night-line"
                      }`}
                    >
                      <Text
                        className={`font-bold text-sm ${
                          pageNum === currentPage
                            ? "text-white"
                            : "text-ink-soft dark:text-night-soft"
                        }`}
                      >
                        {pageNum}
                      </Text>
                    </TouchableOpacity>
                  ))}

                  <TouchableOpacity
                    onPress={() => fetchProducts(currentPage + 1)}
                    disabled={loading || currentPage >= totalPages}
                    className={`px-3 py-2 rounded-lg border ml-2 ${
                      currentPage >= totalPages
                        ? "border-line dark:border-night-line"
                        : "border-line dark:border-night-line"
                    }`}
                  >
                    <Text
                      className={`font-bold ${
                        currentPage >= totalPages
                          ? "text-ink-soft dark:text-ink-soft"
                          : "text-primary-deep dark:text-primary-light"
                      }`}
                    >
                      Next
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}

        <View className="h-10" />
      </ScrollView>
      <BottomTabs />

      {/* Sort Dropdown (Absolute instead of Modal) */}
      {showSortModal && (
        <View className="absolute inset-0 z-[110] justify-center items-center px-10">
          <Pressable
            onPress={() => setShowSortModal(false)}
            className="absolute inset-0 bg-black/20"
          />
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
                  setShowSortModal(false);
                }}
                className={`flex-row items-center justify-between px-4 py-3.5 rounded-xl ${
                  sort === option.value
                    ? "bg-butter-tint dark:bg-butter-night"
                    : ""
                }`}
              >
                <Text
                  className={`text-sm font-bold ${
                    sort === option.value
                      ? "text-primary-deep dark:text-primary-light"
                      : "text-ink-soft dark:text-night-soft"
                  }`}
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
      )}

      {/* Filter Modal */}
      <Modal
        visible={showFilterSidebar}
        transparent
        animationType="none"
        onRequestClose={() => setShowFilterSidebar(false)}
      >
        <FilterSidebarContent
          initialFilters={{
            search: searchQuery,
            categories: selectedCategories,
            minPrice,
            maxPrice,
            language: selectedLanguage,
          }}
          categories={categories}
          languages={languages}
          onApply={handleApplyFilters}
          onClose={() => setShowFilterSidebar(false)}
        />
      </Modal>

      {/* Language Selection - Note: Now handled inside FilterSidebarContent for better flow */}
    </SafeAreaView>
  );
};

export default ShopScreen;
