import AppModal from "@/components/AppModal";
import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  Image,
  Alert,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Feather from "@react-native-vector-icons/feather";
import Ionicons from "@react-native-vector-icons/ionicons";

import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useAuth } from "@/context/AuthContext";
import DetailHeader from "@/components/DetailHeader";
import { EnrolledTest } from "../types";
import Placeholder from "@/constants/placeholder";
import * as SecureStore from "expo-secure-store";
import { getReviewStorageKey } from "@/components/PostTestReviewScreen";
import { formatScore, calculateAverageScore } from "@/utils/scoreFormatter";
import { useNow } from "@/hooks/useNow";
import { formatOpensDate, isScheduledAhead } from "@/utils/testSchedule";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

const EnrolledTestDetails = () => {
  const { slug } = useLocalSearchParams();
  const router = useRouter();
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();
  const now = useNow(60000);

  const [test, setTest] = useState<EnrolledTest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Review Modal State
  const [isReviewModalVisible, setIsReviewModalVisible] = useState(false);
  const [showSuccessReviewModal, setShowSuccessReviewModal] = useState(false);
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [hasReviewedInSession, setHasReviewedInSession] = useState(false);

  const fetchDetails = useCallback(async () => {
    if (!token || !slug) return;

    try {
      setLoading(true);
      setError(null);
      // We'll fetch the list and find the specific test since it's enrolled
      const response = await fetch(
        `${BASE_URL}/_api/student/enrolled-tests?limit=20`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) throw new Error("Failed to fetch details");

      const data = await response.json();
      const payload = data.json || data;
      const enrolledTests = payload.enrolledTests || payload.tests || [];

      const foundTest = enrolledTests.find((t: any) => t.slug === slug);

      if (foundTest) {
        setTest(foundTest);

        const mockTestId =
          foundTest.mockTestId || foundTest.testId || foundTest.id;

        const serverHasReviewed = Boolean(
          foundTest.hasReviewed ||
          foundTest.reviewSubmitted ||
          foundTest.userReviewId ||
          foundTest.reviewId ||
          foundTest.myReview,
        );

        let locallyReviewed = false;
        if (mockTestId) {
          const stored = await SecureStore.getItemAsync(
            getReviewStorageKey(mockTestId),
          );
          locallyReviewed = stored === "1";
        }

        setHasReviewedInSession(serverHasReviewed || locallyReviewed);
      } else {
        throw new Error("Test package not found among your enrollments");
      }
    } catch (err: any) {
      console.error("Error fetching test details:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, slug]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  const handleReviewSubmit = async () => {
    if (!token || !test) return;

    // Determine the correct ID. EnrolledTest interface in types.ts has id and testId?.
    // Based on common patterns, mockTestId is likely test.mockTestId or test.testId or test.id.
    const mockTestId = (test as any).mockTestId || test.testId || test.id;
    console.log("[ReviewSubmit] Initialized with:", {
      mockTestId,
      rating,
      reviewText,
      testDataFields: {
        id: test.id,
        testId: test.testId,
        mockTestId: (test as any).mockTestId,
      },
    });

    if (!mockTestId) {
      Alert.alert("Error", "Could not identify the test ID for review.");
      return;
    }

    setSubmittingReview(true);
    try {
      console.log(
        "[ReviewSubmit] Sending request to:",
        `${BASE_URL}/_api/reviews/submit`,
      );
      const response = await fetch(`${BASE_URL}/_api/reviews/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          json: {
            mockTestId: Number(mockTestId),
            rating,
            reviewText: reviewText.trim() || "N/A",
          },
        }),
      });

      console.log("[ReviewSubmit] Response Status:", response.status);
      const data = await response.json();
      console.log(
        "[ReviewSubmit] Full Response Data:",
        JSON.stringify(data, null, 2),
      );
      const result = data.json || data;

      if (result.success) {
        setIsReviewModalVisible(false);
        setHasReviewedInSession(true);
        await SecureStore.setItemAsync(getReviewStorageKey(mockTestId), "1");
        setReviewText("");
        setRating(0);
        setShowSuccessReviewModal(true);
      } else {
        const errorMsg =
          result.message || result.error || "Failed to submit review";

        // Gracefully handle "already reviewed" scenario
        if (errorMsg.toLowerCase().includes("already reviewed")) {
          setIsReviewModalVisible(false);
          setHasReviewedInSession(true);
          await SecureStore.setItemAsync(getReviewStorageKey(mockTestId), "1");
          setShowSuccessReviewModal(true);
          return;
        }

        throw new Error(errorMsg);
      }
    } catch (err: any) {
      console.error("[ReviewSubmit] caught error:", err);
      Alert.alert(
        "Error",
        err.message || "Failed to submit review. Please try again.",
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </View>
    );
  }

  if (error || !test) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night px-6">
        <TouchableOpacity onPress={() => router.back()} className="mt-4 mb-8">
          <Feather
            name="chevron-left"
            size={24}
            color={colorScheme === "dark" ? "white" : "black"}
          />
        </TouchableOpacity>
        <View className="items-center justify-center pt-20">
          <Feather name="alert-circle" size={48} color="#FF6B6B" />
          <Text className="w-full text-xl font-extrabold text-ink dark:text-white mt-4 text-center">
            {error || "Oops! Test not found."}
          </Text>
          <TouchableOpacity
            onPress={() => router.back()}
            className="mt-6 bg-primary-deep px-8 py-3 rounded-2xl"
          >
            <Text className="text-white font-extrabold">Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const displayThumbnail =
    test.thumbnailUrl || test.thumbnailImageUrl || Placeholder.TEST;

  const packageAverageScore = calculateAverageScore(test);

  const totalItemsCount = Number(test.totalItems || 0);
  const completedItemsCount = Number(test.completedItems || 0);
  const isPackageCompleted =
    totalItemsCount > 0
      ? completedItemsCount >= totalItemsCount
      : (test.testItems || []).some((item) => item.isCompleted);

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <DetailHeader title="Test series" />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {/* Compact Header Section */}
        <View className="px-6 pt-4 mb-6">
          <View className="flex-row items-center mb-4">
            <View className="flex-shrink bg-primary-tint dark:bg-night-raised px-3 py-1.5 rounded-full">
              <Text className="text-primary-deep dark:text-primary-light font-extrabold text-[10px] uppercase tracking-wider leading-4">
                {test.examName || "Mock Test"}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center bg-sand/50 dark:bg-night p-4 rounded-[32px] border border-line dark:border-night-line">
            <View className="w-28 aspect-video rounded-xl overflow-hidden mr-4 bg-sand dark:bg-night-raised">
              <Image
                source={{ uri: displayThumbnail }}
                className="w-full h-full"
                resizeMode="cover"
              />
            </View>
            <View className="flex-1">
              <Text
                className="text-xl font-extrabold text-ink dark:text-white leading-tight mb-1"
                numberOfLines={2}
              >
                {test.title}
              </Text>
              <Text className="text-ink-soft dark:text-night-soft font-bold text-xs uppercase tracking-tight">
                Enrolled on:{" "}
                {test.enrolledAt
                  ? new Date(test.enrolledAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "N/A"}
              </Text>
              {!hasReviewedInSession && isPackageCompleted && (
                <TouchableOpacity
                  onPress={() => setIsReviewModalVisible(true)}
                  className="mt-2 flex-row items-center self-start"
                >
                  <View className="bg-primary-tint dark:bg-primary-night px-3 py-1.5 rounded-full flex-row items-center border border-primary-line dark:border-night-line">
                    <Feather name="star" size={12} color="#3A9590" />
                    <Text className="text-primary-deep dark:text-primary-light font-extrabold ml-1.5 text-[10px] uppercase tracking-wider">
                      Write Review
                    </Text>
                  </View>
                </TouchableOpacity>
              )}
              {hasReviewedInSession && (
                <View className="mt-2 flex-row items-center self-start">
                  <View className="bg-green-500/10 dark:bg-green-500/20 px-3 py-1.5 rounded-full flex-row items-center border border-green-500/20">
                    <Feather name="check" size={12} color="#10B981" />
                    <Text className="text-green-600 dark:text-green-400 font-extrabold ml-1.5 text-[10px] uppercase tracking-wider">
                      Review Submitted
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Compact Stats Row */}
        <View className="px-6 mb-8">
          <View className="flex-row items-center justify-between bg-white dark:bg-night p-4 rounded-3xl border border-line dark:border-night-line shadow-sm">
            <View className="items-center flex-1">
              <View className="flex-row items-center mb-0.5">
                <Ionicons
                  name="list"
                  size={12}
                  color="#7C8396"
                  className="mr-1"
                />
                <Text className="text-ink dark:text-white font-extrabold text-base">
                  {test.totalItems || 0}
                </Text>
              </View>
              <Text className="text-ink-soft font-bold text-[8px] uppercase tracking-widest">
                Tests
              </Text>
            </View>
            <View className="w-[1px] h-6 bg-sand dark:bg-night-raised" />
            <View className="items-center flex-1">
              <View className="flex-row items-center mb-0.5">
                <Ionicons
                  name="checkmark-circle"
                  size={12}
                  color="#10B981"
                  className="mr-1"
                />
                <Text className="text-ink dark:text-white font-extrabold text-base">
                  {test.completedItems || 0}
                </Text>
              </View>
              <Text className="text-ink-soft font-bold text-[8px] uppercase tracking-widest">
                Done
              </Text>
            </View>
            <View className="w-[1px] h-6 bg-sand dark:bg-night-raised" />
            <View className="items-center flex-1">
              <View className="flex-row items-center mb-0.5">
                <Ionicons
                  name="stats-chart"
                  size={12}
                  color="#3A9590"
                  className="mr-1"
                />
                <Text className="text-ink dark:text-white font-extrabold text-base">
                  {formatScore(packageAverageScore)}
                </Text>
              </View>
              <Text className="text-ink-soft font-bold text-[8px] uppercase tracking-widest">
                Avg Score
              </Text>
            </View>
          </View>
        </View>

        {/* Test Items List */}
        <View className="px-6">
          <View className="flex-row items-center mb-4 pl-1">
            <Text className="text-lg font-extrabold text-ink dark:text-white">
              Included Tests
            </Text>
            <View className="mx-3 flex-1 h-[1px] bg-sand dark:bg-night-raised" />
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: "/user/tests/leaderboards",
                  params: { series: String(test.id) },
                })
              }
              hitSlop={8}
            >
              <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
                All leaderboards
              </Text>
            </TouchableOpacity>
          </View>

          {test.testItems && test.testItems.length > 0 ? (
            test.testItems.map((item) => {
              const isScheduled = isScheduledAhead(item.scheduledDate, now);
              const opensLabel =
                isScheduled && item.scheduledDate
                  ? `Opens ${formatOpensDate(item.scheduledDate)}`
                  : null;
              const hasAttempted = (item.attemptsCount || 0) > 0;
              const status = item.isCompleted
                ? "Completed"
                : !hasAttempted && isScheduled
                  ? "Scheduled"
                  : "Ongoing";
              return (
                <View
                  key={item.id}
                  className="bg-white dark:bg-night p-4 rounded-[32px] mb-4 border border-line dark:border-night-line shadow-sm"
                >
                  <View className="flex-row items-center justify-between mb-3">
                    <View className="flex-1 mr-3">
                      <Text
                        className="text-ink dark:text-white font-extrabold text-base mb-1"
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <View className="flex-row items-center flex-wrap">
                        {!isScheduled && (
                          <Text className="text-ink-soft font-bold text-[10px] uppercase">
                            {item.totalQuestions} Questions
                          </Text>
                        )}
                        {!isScheduled && (
                          <View className="mx-2 w-1 h-1 rounded-full bg-line" />
                        )}
                        {(!isScheduled || item.durationMinutes > 0) && (
                          <Text className="text-ink-soft font-bold text-[10px] uppercase">
                            {item.durationMinutes} Min
                          </Text>
                        )}
                        {opensLabel && (
                          <View className="flex-row items-center">
                            {item.durationMinutes > 0 && (
                              <View className="mx-2 w-1 h-1 rounded-full bg-line" />
                            )}
                            <Feather
                              name="calendar"
                              size={11}
                              color="#3A9590"
                            />
                            <Text className="text-primary-deep dark:text-primary-light font-bold text-[10px] uppercase ml-1">
                              {opensLabel}
                            </Text>
                          </View>
                        )}
                      </View>
                      {(item.attemptsCount || 0) > 0 && (
                        <Text className="text-ink-soft dark:text-night-soft font-bold text-xs mt-1">
                          Best Score:{" "}
                          <Text className="text-primary-deep dark:text-primary-light">
                            {formatScore(item.bestScore)}
                          </Text>
                          {!isScheduled
                            ? ` - ${item.attemptsCount} attempt${item.attemptsCount === 1 ? "" : "s"}`
                            : ""}
                        </Text>
                      )}
                    </View>
                    <View
                      className={`px-3 py-1 rounded-xl ${item.isCompleted ? "bg-green-50 dark:bg-green-900/20" : status === "Scheduled" ? "bg-sand dark:bg-night-raised" : "bg-primary-tint dark:bg-night-raised"}`}
                    >
                      <Text
                        className={`font-extrabold text-[9px] uppercase tracking-wider ${item.isCompleted ? "text-green-600 dark:text-green-400" : status === "Scheduled" ? "text-ink-soft dark:text-night-soft" : "text-primary-deep dark:text-primary-light"}`}
                      >
                        {status}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row items-center justify-between pt-3 border-t border-line dark:border-night-line">
                    {isScheduled ? (
                      <View className="flex-row items-center">
                        <Feather name="repeat" size={14} color="#7C8396" />
                        <Text className="text-ink-soft font-bold text-xs ml-1.5">
                          {item.attemptsCount || 0} Attempts
                        </Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={() =>
                          router.push({
                            pathname: "/user/tests/leaderboard/[testItemId]",
                            params: { testItemId: String(item.id), title: item.title },
                          })
                        }
                        hitSlop={8}
                        accessibilityLabel={`Leaderboard for ${item.title}`}
                        className="flex-row items-center"
                      >
                        <Feather name="award" size={14} color="#3A9590" />
                        <Text className="text-primary-deep dark:text-primary-light font-bold text-xs ml-1.5">
                          Leaderboard
                        </Text>
                      </TouchableOpacity>
                    )}

                    {opensLabel ? (
                      <View
                        className="flex-row items-center flex-wrap justify-end flex-1"
                        style={{ gap: 8 }}
                      >
                        {(hasAttempted || item.isCompleted) && (
                          <TouchableOpacity
                            onPress={() =>
                              router.push({
                                pathname: "/user/portal/test/results",
                                params: { testItemId: String(item.id) },
                              })
                            }
                            className="bg-emerald-500 px-4 py-2.5 rounded-2xl shadow-sm"
                          >
                            <Text className="text-white font-extrabold text-xs">
                              See Result
                            </Text>
                          </TouchableOpacity>
                        )}
                        <View className="bg-line dark:bg-night-line px-4 py-2.5 rounded-2xl">
                          <Text className="text-ink-soft dark:text-night-soft font-extrabold text-xs">
                            {opensLabel}
                          </Text>
                        </View>
                      </View>
                    ) : hasAttempted || item.isCompleted ? (
                      <View
                        className="flex-row items-center flex-wrap justify-end flex-1"
                        style={{ gap: 8 }}
                      >
                        <TouchableOpacity
                          onPress={() =>
                            router.push({
                              pathname: "/user/portal/test/results",
                              params: { testItemId: String(item.id) },
                            })
                          }
                          className="bg-emerald-500 px-4 py-2.5 rounded-2xl shadow-sm"
                        >
                          <Text className="text-white font-extrabold text-xs">
                            See Result
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() =>
                            router.push({
                              pathname: "/user/portal/[slug]",
                              params: { slug: String(item.id) },
                            })
                          }
                          className="bg-primary-deep px-4 py-2.5 rounded-2xl shadow-sm"
                        >
                          <Text className="text-white font-extrabold text-xs">
                            Retake
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={() =>
                          router.push({
                            pathname: "/user/portal/[slug]",
                            params: { slug: String(item.id) },
                          })
                        }
                        className="bg-primary-deep px-5 py-2.5 rounded-2xl shadow-sm"
                      >
                        <Text className="text-white font-extrabold text-xs">
                          View Details
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          ) : (
            <View className="items-center justify-center py-16 bg-sand dark:bg-night rounded-[32px] border border-dashed border-line dark:border-night-line">
              <Feather name="file-text" size={32} color="#A9B0C2" />
              <Text className="text-ink-soft font-bold mt-3 text-center px-10 text-xs">
                No tests available in this package currently
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Review Modal */}
      <AppModal
        visible={isReviewModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsReviewModalVisible(false)}
      >
        <View className="flex-1 bg-black/60 items-center justify-center px-6">
          <View className="bg-white dark:bg-night w-full max-w-sm rounded-[44px] p-8 border border-line dark:border-night-line shadow-2xl relative overflow-hidden">
            {/* Design Element */}
            <View className="absolute top-0 right-0 w-24 h-24 bg-primary-tint dark:bg-night-raised rounded-bl-full opacity-60" />

            <View className="items-center mb-4 mt-2">
              <View className="w-14 h-14 bg-primary-tint dark:bg-primary-night rounded-full items-center justify-center mb-5">
                <Feather name="star" size={28} color="#3A9590" />
              </View>
              <Text className="w-full text-xl font-extrabold text-ink dark:text-white text-center">
                Rate this Package
              </Text>
              <Text className="text-ink-soft dark:text-night-soft text-sm font-bold text-center mt-2 px-4 leading-5">
                Share your journey to help other students grow
              </Text>
            </View>

            {/* Star Rating */}
            <View className="flex-row items-center justify-center mb-8">
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity
                  key={s}
                  onPress={() => setRating(s)}
                  className="mx-1"
                >
                  <Ionicons
                    name={s <= rating ? "star" : "star-outline"}
                    size={36}
                    color="#3A9590"
                  />
                </TouchableOpacity>
              ))}
            </View>

            {/* Review Text */}
            <View className="mb-8">
              <Text className="text-ink-soft dark:text-night-soft font-extrabold mb-3 text-[10px] uppercase tracking-[2px]">
                Your Review
              </Text>
              <TextInput
                placeholder="Tell us what you liked or how we can improve..."
                placeholderTextColor={
                  colorScheme === "dark" ? "#4A5063" : "#7C8396"
                }
                multiline
                numberOfLines={4}
                value={reviewText}
                onChangeText={setReviewText}
                className="border border-line dark:border-night-line rounded-3xl p-5 text-ink dark:text-white text-base bg-sand/50 dark:bg-night h-28 font-bold"
                style={{ textAlignVertical: "top" }}
              />
            </View>

            {/* Action Buttons */}
            <View className="flex-row items-center gap-x-3">
              <TouchableOpacity
                onPress={() => setIsReviewModalVisible(false)}
                className="flex-1 h-12 items-center justify-center rounded-2xl border border-line dark:border-night-line bg-sand dark:bg-night-raised"
              >
                <Text className="text-ink-soft dark:text-night-soft font-extrabold text-sm">
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleReviewSubmit}
                disabled={submittingReview || rating === 0}
                className={`flex-[2] h-12 items-center justify-center rounded-2xl shadow-lg ${rating === 0 ? "bg-line dark:bg-night-raised shadow-none" : "bg-primary-deep"}`}
              >
                {submittingReview ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <Text
                    className={`font-extrabold text-base ${rating === 0 ? "text-ink-soft" : "text-white"}`}
                  >
                    Submit Review
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </AppModal>

      {/* Success Modal */}
      <AppModal visible={showSuccessReviewModal} transparent animationType="fade">
        <View className="flex-1 bg-black/60 items-center justify-center px-6">
          <View className="bg-white dark:bg-night w-full max-w-xs rounded-[44px] p-8 border border-line dark:border-night-line shadow-2xl items-center">
            {/* Design Element */}
            <View className="absolute top-0 right-0 w-20 h-20 bg-emerald-50 dark:bg-emerald-950/20 rounded-bl-full opacity-60" />

            <View className="w-20 h-20 bg-emerald-500/10 dark:bg-emerald-500/20 rounded-full items-center justify-center mb-6 mt-2">
              <Feather name="check" size={40} color="#10B981" />
            </View>

            <Text className="w-full text-2xl font-extrabold text-ink dark:text-white text-center">
              Thank You!
            </Text>

            <Text className="text-ink-soft dark:text-night-soft text-sm font-bold text-center mt-3 mb-8 leading-5">
              Your valuable review has been{"\n"}submitted successfully.
            </Text>

            <TouchableOpacity
              onPress={() => setShowSuccessReviewModal(false)}
              className="w-full bg-emerald-500 h-14 items-center justify-center rounded-[24px] shadow-lg shadow-emerald-500/30"
            >
              <Text className="text-white font-extrabold text-lg">Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </AppModal>
    </SafeAreaView>
  );
};

export default EnrolledTestDetails;
