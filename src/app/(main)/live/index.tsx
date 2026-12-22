import BottomTabs from "@/components/BottomTabs";
import StoreHeader from "@/components/StoreHeader";
import LiveTestCard from "@/components/LiveTestCard";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export interface ExamData {
  categories: Category[];
}

export interface Category {
  id: number;
  categoryName: string;
  categorySlug: string;
  orderIndex: number;
  createdAt: string;
  exams: Exam[];
}

export interface Exam {
  id: number;
  categoryId: number;
  examName: string;
  fullName: string;
  examSlug: string;
  description: string;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
  aiGenerationPrompt?: string | null;
}

export interface LiveTest {
  id: number;
  slug: string;
  title: string;
  description: string;
  price: number;
  startTime: string;
  endTime: string;
  registrationDeadline: string | null;
  maxSeats: number;
  enrolledCount: number;
  thumbnailUrl: string | null;
  hasPrizes: boolean;
  totalPrizePool?: number;
  firstPrize?: number;
  secondPrize?: number;
  thirdPrize?: number;
  mockTestId: number;
  teacherName: string;
  teacherIsVerified: boolean;
  durationMinutes: number;
  language: string | null;
  examSlug: string;
  actualQuestionCount: string;
  subjects: string;
  status: string;
  isEnrolled: boolean;
  hasAttempted: boolean;
  rating?: number | null;
  reviewsCount?: number;
}

export interface LiveTestResponse {
  tests: LiveTest[];
  total: number;
  page: number;
  limit: number;
}

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const LIVE_TESTS_PAGE = 1;
const LIVE_TESTS_LIMIT = 12;

const LiveTests = () => {
  const { colorScheme } = useColorScheme();
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [showExamModal, setShowExamModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState("All");
  const [showStatusModal, setShowStatusModal] = useState(false);

  // Live Tests states
  const [tests, setTests] = useState<LiveTest[]>([]);
  const [loadedTestsKey, setLoadedTestsKey] = useState<string | null>(null);

  // Bumped by Retry to re-run both fetches.
  const [reloadKey, setReloadKey] = useState(0);

  const statusOptions = ["All", "Live Now", "Upcoming", "Ended"];

  // Identifies the tests request the current filters ask for. While it differs
  // from the key the loaded tests came from, a fetch is in flight.
  const testsQueryKey = [
    reloadKey,
    statusFilter,
    selectedExam?.examSlug ?? "",
    debouncedSearchQuery,
  ].join("\0");
  const loadingTests = loadedTestsKey !== testsQueryKey;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    let cancelled = false;

    const fetchExams = async () => {
      try {
        const apiUrl = `${BASE_URL}/_api/exams/list`;

        console.log("Fetching exams from:", apiUrl);
        const response = await fetch(apiUrl);

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        const payload = data.json || data;
        const categoriesData = payload.categories || data.categories;

        if (cancelled) return;

        setCategories(Array.isArray(categoriesData) ? categoriesData : []);
        setError(null);
      } catch (err) {
        console.error("Fetch Exams Error:", err);
        if (cancelled) return;
        setError("Failed to load exams. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchExams();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;

    const fetchTests = async () => {
      try {
        const statusMap: Record<string, string> = {
          All: "",
          "Live Now": "live",
          Upcoming: "upcoming",
          Ended: "ended",
        };
        const statusParam = statusMap[statusFilter] ?? "";
        let apiUrl = `${BASE_URL}/_api/live-tests/list?page=${LIVE_TESTS_PAGE}&limit=${LIVE_TESTS_LIMIT}`;

        if (statusParam) {
          apiUrl += `&status=${statusParam}`;
        }

        if (selectedExam) {
          const encodedExamSlug = encodeURIComponent(selectedExam.examSlug);
          apiUrl += `&exam=${encodedExamSlug}&examSlug=${encodedExamSlug}`;
        }

        if (debouncedSearchQuery) {
          apiUrl += `&searchQuery=${encodeURIComponent(debouncedSearchQuery)}`;
        }

        console.log("Fetching live tests from:", apiUrl);
        const response = await fetch(apiUrl);

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        const payload = data.json || data;
        const testsData = payload.tests || [];

        const normalizedSearch = debouncedSearchQuery.trim().toLowerCase();
        const searchTerms = normalizedSearch.split(/\s+/).filter(Boolean);

        const filteredTests = testsData.filter((test: LiveTest) => {
          const matchesExam = selectedExam
            ? test.examSlug === selectedExam.examSlug
            : true;

          if (!matchesExam) {
            return false;
          }

          if (!normalizedSearch) {
            return true;
          }

          const searchableText = [
            test.title,
            test.teacherName,
            test.subjects,
            test.examSlug,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          return searchTerms.every((term) => searchableText.includes(term));
        });

        if (cancelled) return;

        setTests(filteredTests);
      } catch (err) {
        console.log("Fetch Tests Error:", err);
      } finally {
        // Marks this query as settled either way, so the spinner clears.
        if (!cancelled) setLoadedTestsKey(testsQueryKey);
      }
    };

    fetchTests();

    return () => {
      cancelled = true;
    };
  }, [testsQueryKey, statusFilter, selectedExam, debouncedSearchQuery]);

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StoreHeader />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        className="bg-paper dark:bg-night"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="h-4" />
        {/* Filter Card Container */}
        <View className="px-6">
          <View className="bg-white dark:bg-night-raised rounded-xl p-4 shadow-sm border border-line dark:border-night-line">
            {/* Search Input */}
            <View className="flex-row items-center bg-sand dark:bg-night/50 border border-line dark:border-night-line rounded-xl px-4 h-12 mb-3">
              <Feather
                name="search"
                size={18}
                color={colorScheme === "dark" ? "#5C6377" : "#7C8396"}
              />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search tests..."
                placeholderTextColor={
                  colorScheme === "dark" ? "#5C6377" : "#7C8396"
                }
                className="flex-1 ml-3 text-ink dark:text-white text-sm font-semibold"
              />
            </View>

            <View className="flex-row items-center gap-3">
              {/* Exam Selector */}
              <TouchableOpacity
                onPress={() => setShowExamModal(true)}
                className="flex-[1.8] flex-row items-center justify-between bg-sand dark:bg-night/50 border border-line dark:border-night-line rounded-xl px-4 h-12"
              >
                <View className="flex-row items-center flex-1 mr-2">
                  <Feather
                    name="grid"
                    size={14}
                    color="#3A9590"
                    style={{ marginRight: 8 }}
                  />
                  <Text
                    numberOfLines={1}
                    className={`text-[13px] font-bold flex-1 ${selectedExam ? "text-ink dark:text-white" : "text-ink-soft dark:text-night-soft"}`}
                  >
                    {selectedExam
                      ? selectedExam.fullName || selectedExam.examName
                      : "Category"}
                  </Text>
                </View>
                <Feather name="chevron-down" size={14} color="#3A9590" />
              </TouchableOpacity>

              {/* Status Filter */}
              <TouchableOpacity
                onPress={() => setShowStatusModal(true)}
                className="flex-1 flex-row items-center justify-between bg-sand dark:bg-night/50 border border-line dark:border-night-line rounded-xl px-4 h-12"
              >
                <View className="flex-row items-center flex-1 mr-2">
                  <Feather
                    name="filter"
                    size={14}
                    color="#3A9590"
                    style={{ marginRight: 8 }}
                  />
                  <Text
                    numberOfLines={1}
                    className="text-[13px] font-bold text-ink dark:text-white flex-1"
                  >
                    {statusFilter}
                  </Text>
                </View>
                <Feather name="chevron-down" size={14} color="#3A9590" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Content Section */}
        <View className="px-6 py-8">
          {loading || loadingTests ? (
            <View className="items-center justify-center py-20">
              <ActivityIndicator size="large" color="#3A9590" />
              <Text className="mt-4 text-ink-soft dark:text-night-soft font-bold">
                Finding best tests for you...
              </Text>
            </View>
          ) : error ? (
            <View className="items-center justify-center px-4 py-20">
              <Text className="text-red-500 text-center font-bold text-lg mb-4">
                {error}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setLoading(true);
                  setError(null);
                  setReloadKey((key) => key + 1);
                }}
                className="bg-primary-deep px-8 py-3 rounded-xl"
              >
                <Text className="text-white font-bold">Retry</Text>
              </TouchableOpacity>
            </View>
          ) : tests.length > 0 ? (
            <View>
              {tests.map((test) => (
                <LiveTestCard
                  key={test.id}
                  test={test}
                  colorScheme={colorScheme}
                />
              ))}
            </View>
          ) : (
            <View className="items-center justify-center py-20">
              <View className="w-24 h-24 bg-sand dark:bg-night-raised rounded-full items-center justify-center mb-6">
                <Feather
                  name="search"
                  size={48}
                  color={colorScheme === "dark" ? "#4A5063" : "#A9B0C2"}
                />
              </View>
              <Text className="w-full text-2xl font-extrabold text-ink dark:text-white mb-3 text-center">
                No Live Tests Found
              </Text>
              <Text className="text-ink-soft dark:text-night-soft text-center text-lg font-medium leading-7">
                {selectedExam
                  ? `We couldn't find any live tests for ${selectedExam.fullName || selectedExam.examName}.`
                  : "There are no live tests matching your criteria at the moment."}
              </Text>
            </View>
          )}
        </View>

        {/* Bottom Spacer for Nav */}
        <View className="h-10" />
      </ScrollView>

      {/* Exam Selection Modal */}
      <Modal
        visible={showExamModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowExamModal(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.6)",
            justifyContent: "center",
            alignItems: "center",
            padding: 20,
          }}
        >
          <Pressable
            onPress={() => setShowExamModal(false)}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
            }}
          />

          <View
            style={{
              backgroundColor: colorScheme === "dark" ? "#231B26" : "white",
              borderRadius: 24,
              width: "100%",
              maxHeight: "80%",
              overflow: "hidden",
            }}
          >
            {/* List */}
            <ScrollView
              style={{ width: "100%" }}
              contentContainerStyle={{ paddingBottom: 30 }}
            >
              <TouchableOpacity
                onPress={() => {
                  setSelectedExam(null);
                  setShowExamModal(false);
                }}
                style={{
                  padding: 20,
                  borderBottomWidth: 1,
                  borderBottomColor:
                    colorScheme === "dark" ? "#2F3546" : "#F3F4F7",
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: "bold",
                    color: !selectedExam
                      ? "#3A9590"
                      : colorScheme === "dark"
                        ? "#A9B0C2"
                        : "#2F3546",
                  }}
                >
                  All Exams
                </Text>
                {!selectedExam && (
                  <Feather name="check" size={20} color="#3A9590" />
                )}
              </TouchableOpacity>

              {categories.map((category) => (
                <View key={`cat-${category.id}`}>
                  {(category.exams || []).map((exam) => (
                    <TouchableOpacity
                      key={`exam-${exam.id}`}
                      onPress={() => {
                        console.log("Selected:", exam.examName);
                        setSelectedExam(exam);
                        setShowExamModal(false);
                      }}
                      style={{
                        padding: 20,
                        borderBottomWidth: 1,
                        borderBottomColor:
                          colorScheme === "dark" ? "#2F3546" : "#F3F4F7",
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <View style={{ flex: 1, marginRight: 15 }}>
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: "bold",
                            color:
                              selectedExam?.id === exam.id
                                ? "#3A9590"
                                : colorScheme === "dark"
                                  ? "#A9B0C2"
                                  : "#2F3546",
                          }}
                        >
                          {exam.fullName || exam.examName}
                        </Text>
                      </View>
                      {selectedExam?.id === exam.id && (
                        <Feather name="check" size={20} color="#3A9590" />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Status Selection Modal */}
      <Modal
        visible={showStatusModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowStatusModal(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.6)",
            justifyContent: "center",
            alignItems: "center",
            padding: 20,
          }}
        >
          <Pressable
            onPress={() => setShowStatusModal(false)}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
            }}
          />

          <View
            style={{
              backgroundColor: colorScheme === "dark" ? "#231B26" : "white",
              borderRadius: 24,
              width: "100%",
              maxHeight: "40%",
              overflow: "hidden",
            }}
          >
            <ScrollView>
              {statusOptions.map((status) => (
                <TouchableOpacity
                  key={status}
                  onPress={() => {
                    setStatusFilter(status);
                    setShowStatusModal(false);
                  }}
                  style={{
                    padding: 20,
                    borderBottomWidth: 1,
                    borderBottomColor:
                      colorScheme === "dark" ? "#2F3546" : "#F3F4F7",
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    backgroundColor:
                      statusFilter === status
                        ? colorScheme === "dark"
                          ? "#2F3546"
                          : "#FFFFFF"
                        : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: "bold",
                      color:
                        statusFilter === status
                          ? "#3A9590"
                          : colorScheme === "dark"
                            ? "#A9B0C2"
                            : "#2F3546",
                    }}
                  >
                    {status}
                  </Text>
                  {statusFilter === status && (
                    <Feather name="check" size={20} color="#3A9590" />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Persistent Nav */}
      <BottomTabs />
    </SafeAreaView>
  );
};

export default LiveTests;
