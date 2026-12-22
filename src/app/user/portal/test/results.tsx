import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { usePreventScreenCapture } from "@/hooks/usePreventScreenCapture";
import { useLocalSearchParams, useRouter } from "expo-router";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { WebView } from "react-native-webview";
import { useAuth } from "@/context/AuthContext";
import { getAttemptStats, isQuestionAttempted } from "@/utils/attemptStats";
import PostTestReviewScreen from "@/components/PostTestReviewScreen";
import SubjectBreakdown from "./_components/SubjectBreakdown";
import {
  EnrolledTest,
  LatestAttemptResultItem,
  LatestAttemptResultsPayload,
  OptionLetter,
} from "../../types";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

type ReviewFilter = "all" | "correct" | "incorrect" | "skipped";

const questionStatus = (item: LatestAttemptResultItem): Exclude<ReviewFilter, "all"> =>
  !isQuestionAttempted(item) ? "skipped" : item.isCorrect ? "correct" : "incorrect";

type EnrolledTestsApiPayload = {
  enrolledTests?: EnrolledTest[];
  tests?: EnrolledTest[];
};

const hasHtmlTags = (value?: string | null) => {
  if (!value) return false;
  return /<[^>]+>/.test(value);
};

const sanitizeHtml = (html: string) => {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<p>(\s|&nbsp;|<br\s*\/?\s*>)*<\/p>/gi, "");
};

const htmlToPlainText = (html: string) => {
  return sanitizeHtml(html)
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

const shouldUseWebView = (html: string) => {
  const cleaned = sanitizeHtml(html);
  return /<img|data-type="(?:mathematics|inline-math|block-math)"|<table|<ol|<ul|<video|<iframe/i.test(
    cleaned,
  );
};

const getHtmlDocument = (html: string, isDark: boolean) => {
  const textColor = isDark ? "#E3E5EB" : "#1E2331";
  const cleanedHtml = sanitizeHtml(html);

  return `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.45/dist/katex.min.css" crossorigin="anonymous" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        background: transparent;
        color: ${textColor};
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        font-size: 14px;
        line-height: 1.45;
        overflow-x: hidden;
      }
      p { margin-bottom: 8px; color: ${textColor}; }
      ol, ul { padding-left: 20px; margin-bottom: 8px; }
      li { margin-bottom: 4px; color: ${textColor}; }
      img { display: block; max-width: 100%; width: 100%; height: auto; object-fit: contain; border-radius: 8px; margin: 4px 0; }
      span, strong, em, b { color: ${textColor}; font-weight: normal; }
      table { width: 100%; border-collapse: collapse; }
      td, th { border: 1px solid #475569; padding: 6px; color: ${textColor}; }
      .katex { color: ${textColor}; }
    </style>
  </head>
  <body>${cleanedHtml}
    <script src="https://cdn.jsdelivr.net/npm/katex@0.16.45/dist/katex.min.js" crossorigin="anonymous"></script>
    <script>
      document.querySelectorAll('span[data-type="mathematics"], span[data-type="inline-math"], [data-type="block-math"]').forEach(function(el) {
        var math = el.getAttribute('data-latex') || el.getAttribute('data-katex-content') || el.getAttribute('data-math') || el.getAttribute('data-formula');
        if (math) {
          try {
            katex.render(math, el, { throwOnError: false, displayMode: el.getAttribute('data-type') === 'block-math' });
          } catch(e) {}
        }
      });
    </script>
  </body>
</html>`;
};

const MEASURE_SCRIPT = `
(function() {
  var h = document.body.scrollHeight;
  if (h > 0) { window.ReactNativeWebView.postMessage(String(h)); }
})(); true;`;

const HtmlContent = ({ html, isDark }: { html: string; isDark: boolean }) => {
  const [contentHeight, setContentHeight] = useState(24);
  const webViewRef = useRef<any>(null);
  const lockedRef = useRef(false);

  useEffect(() => {
    setContentHeight(24);
    lockedRef.current = false;
  }, [html]);

  return (
    <WebView
      ref={webViewRef}
      originWhitelist={["*"]}
      source={{ html: getHtmlDocument(html, isDark) }}
      style={{ height: contentHeight, backgroundColor: "transparent" }}
      scrollEnabled={false}
      showsVerticalScrollIndicator={false}
      onLoadEnd={() => {
        webViewRef.current?.injectJavaScript(MEASURE_SCRIPT);
      }}
      onMessage={(event) => {
        if (lockedRef.current) return;
        const reported = Number(event.nativeEvent.data);
        if (!Number.isNaN(reported) && reported > 0) {
          setContentHeight(reported + 4);
          lockedRef.current = true;
        }
      }}
    />
  );
};

const ResultsScreen = () => {
  usePreventScreenCapture("test-results");
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const { token } = useAuth();
  const { testItemId, justSubmitted } = useLocalSearchParams();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resultData, setResultData] =
    useState<LatestAttemptResultsPayload | null>(null);
  const [expandedExplanations, setExpandedExplanations] = useState<
    Record<number, boolean>
  >({});
  const [isReviewVisible, setIsReviewVisible] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  // Only the visit that follows a submit prompts; reading the flag once keeps later refetches from prompting.
  const reviewPromptPending = useRef(
    (Array.isArray(justSubmitted) ? justSubmitted[0] : justSubmitted) === "1",
  );

  const testItemNumericId = useMemo(() => {
    const raw = Array.isArray(testItemId) ? testItemId[0] : testItemId;
    return Number(raw);
  }, [testItemId]);

  const isDark = colorScheme === "dark";

  const formatOptionList = (options?: string[] | null) => {
    if (!options || options.length === 0) return "-";
    return options.join(", ");
  };

  const formatDuration = (seconds?: number) => {
    if (seconds === undefined || seconds === null) return "-";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  const normalizePayload = (raw: any): LatestAttemptResultsPayload => {
    if (raw?.attemptId && Array.isArray(raw?.results)) {
      return raw as LatestAttemptResultsPayload;
    }

    // Fallback for older shape where attempt metadata is nested.
    return {
      attemptId: raw?.attempt?.id || 0,
      completedAt: raw?.attempt?.completedAt,
      score: raw?.attempt?.score || 0,
      totalMarks: raw?.attempt?.totalMarks || 0,
      maxPossibleMarks: raw?.attempt?.maxPossibleMarks || 0,
      correctAnswers: 0,
      results: raw?.results || [],
    };
  };

  const fetchLatestResults = useCallback(async () => {
    if (!token || !testItemNumericId || Number.isNaN(testItemNumericId)) {
      setLoading(false);
      setError("Invalid test item.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        `${BASE_URL}/_api/student/test-attempts/latest-results?testItemId=${testItemNumericId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Failed to load results (HTTP ${response.status})`);
      }

      const data = await response.json();
      const payload = normalizePayload(data.json || data);

      setResultData(payload);

      // Right after a submit, ask for a series review if there is none yet, or ask again while it is below 4 stars.
      if (reviewPromptPending.current) {
        reviewPromptPending.current = false;
        if (
          payload.canReview &&
          payload.mockTestId &&
          (payload.myRating == null || payload.myRating < 4)
        ) {
          setIsReviewVisible(true);
        }
      }

    } catch (err: any) {
      setError(err.message || "Unable to load test results.");
    } finally {
      setLoading(false);
    }
  }, [testItemNumericId, token]);

  useEffect(() => {
    fetchLatestResults();
  }, [fetchLatestResults]);

  const handleBackToEnrolledTest = useCallback(async () => {
    if (!token || !testItemNumericId || Number.isNaN(testItemNumericId)) {
      router.replace("/user");
      return;
    }

    try {
      const response = await fetch(
        `${BASE_URL}/_api/student/enrolled-tests?limit=50`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (response.ok) {
        const data = await response.json();
        const payload = (data.json || data) as EnrolledTestsApiPayload;
        const enrolledTests = payload.enrolledTests || payload.tests || [];

        const matchedTestPack = enrolledTests.find((testPack) =>
          (testPack.testItems || []).some(
            (item) => item.id === testItemNumericId,
          ),
        );

        if (matchedTestPack?.slug) {
          router.replace({
            pathname: "/user/tests/[slug]",
            params: { slug: matchedTestPack.slug },
          });
          return;
        }
      }
    } catch {
      // Fallback navigation below.
    }

    router.replace("/user");
  }, [router, testItemNumericId, token]);

  const renderHtmlOrText = (
    value: string | null | undefined,
    className: string,
  ) => {
    if (!value) return null;

    if (hasHtmlTags(value) && shouldUseWebView(value)) {
      return <HtmlContent html={value} isDark={isDark} />;
    }

    const displayValue = hasHtmlTags(value) ? htmlToPlainText(value) : value;
    return <Text className={className}>{displayValue}</Text>;
  };

  const toggleExplanation = (questionId: number) => {
    setExpandedExplanations((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  const scoreProgress = useMemo(() => {
    if (!resultData || !resultData.maxPossibleMarks) return 0;
    const raw = (resultData.totalMarks / resultData.maxPossibleMarks) * 100;
    return Math.max(0, Math.min(100, raw));
  }, [resultData]);

  const correctCount = useMemo(() => {
    if (!resultData) return 0;
    return (
      resultData.correctAnswers ??
      resultData.results.filter((item) => item.isCorrect).length
    );
  }, [resultData]);

  const attemptStats = useMemo(
    () =>
      getAttemptStats(
        resultData?.results ?? [],
        correctCount,
        resultData?.totalQuestions ?? 0,
      ),
    [correctCount, resultData],
  );

  const numberedResults = (resultData?.results ?? []).map((item, index) => ({
    item,
    number: index + 1,
    status: questionStatus(item),
  }));
  const filterCounts = numberedResults.reduce(
    (acc, r) => ({ ...acc, [r.status]: acc[r.status] + 1 }),
    { all: numberedResults.length, correct: 0, incorrect: 0, skipped: 0 },
  );
  const visibleResults =
    reviewFilter === "all"
      ? numberedResults
      : numberedResults.filter((r) => r.status === reviewFilter);

  if (loading) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </View>
    );
  }

  if (error || !resultData) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night px-6">
        <TouchableOpacity
          onPress={handleBackToEnrolledTest}
          className="mt-5 mb-8"
        >
          <Feather
            name="chevron-left"
            size={22}
            color={colorScheme === "dark" ? "#E3E5EB" : "#1E2331"}
          />
        </TouchableOpacity>
        <View className="flex-1 items-center justify-center">
          <Feather name="alert-circle" size={44} color="#FF6B6B" />
          <Text className="w-full text-ink dark:text-white font-extrabold text-xl mt-4 text-center">
            {error || "Unable to load results"}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-sand dark:bg-night"
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 40) }}
      >
        <View className="px-4 pt-3">
          <View className="flex-row items-center justify-between mb-2">
            <TouchableOpacity
              onPress={handleBackToEnrolledTest}
              className="w-10 h-10 rounded-full bg-white dark:bg-night-raised border border-line dark:border-night-line items-center justify-center"
            >
              <Feather
                name="chevron-left"
                size={22}
                color={colorScheme === "dark" ? "#E3E5EB" : "#1E2331"}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={fetchLatestResults}
              className="bg-white dark:bg-night-raised border border-line dark:border-night-line px-4 py-2 rounded-xl"
            >
              <Text className="text-ink dark:text-night-soft font-bold text-base">
                Refresh
              </Text>
            </TouchableOpacity>
          </View>

          <Text className="text-ink dark:text-white text-2xl font-extrabold leading-tight">
            Test Results
          </Text>

          <View className="mt-3 bg-white dark:bg-night border border-line dark:border-night-line rounded-2xl p-4 shadow-sm mb-3">
            <Text className="text-ink-soft dark:text-night-soft font-extrabold text-base mb-1">
              Your Score
            </Text>
            <Text className="text-primary-deep dark:text-primary-light text-5xl font-extrabold tracking-tight">
              {Number(resultData.score).toFixed(2)}%
            </Text>
            <Text className="text-ink dark:text-white text-2xl font-extrabold mt-1">
              {Number(resultData.totalMarks).toFixed(2)} /{" "}
              {resultData.maxPossibleMarks} marks
            </Text>
            <Text className="text-ink-soft dark:text-night-soft font-semibold text-lg mt-1">
              {correctCount} / {attemptStats.total} correct ·{" "}
              {attemptStats.attempted} / {attemptStats.total} attempted
            </Text>

            <View className="mt-3 h-2.5 rounded-full bg-line dark:bg-night-line overflow-hidden">
              <View
                className="h-full bg-primary-deep"
                style={{ width: `${scoreProgress}%` }}
              />
            </View>
          </View>

          <View className="mb-4" style={{ gap: 8 }}>
            <View className="flex-row" style={{ gap: 10 }}>
              <View className="flex-1 bg-paper dark:bg-night border border-line dark:border-night-line rounded-2xl p-3">
                <View className="flex-row items-center mb-1">
                  <Feather name="check-circle" size={18} color="#22c55e" />
                  <Text className="ml-2 text-ink-soft dark:text-night-soft font-extrabold text-xs uppercase">
                    Correct
                  </Text>
                </View>
                <Text className="text-ink dark:text-white text-3xl font-extrabold">
                  {correctCount}
                </Text>
              </View>

              <View className="flex-1 bg-paper dark:bg-night border border-line dark:border-night-line rounded-2xl p-3">
                <View className="flex-row items-center mb-1">
                  <Feather name="x-circle" size={18} color="#ef4444" />
                  <Text className="ml-2 text-ink-soft dark:text-night-soft font-extrabold text-xs uppercase">
                    Incorrect
                  </Text>
                </View>
                <Text className="text-ink dark:text-white text-3xl font-extrabold">
                  {attemptStats.incorrect}
                </Text>
              </View>
            </View>

            <View className="flex-row" style={{ gap: 10 }}>
              <View className="flex-1 bg-paper dark:bg-night border border-line dark:border-night-line rounded-2xl p-3">
                <View className="flex-row items-center mb-1">
                  <Feather name="minus-circle" size={18} color="#4A5063" />
                  <Text className="ml-2 text-ink-soft dark:text-night-soft font-extrabold text-xs uppercase">
                    Not Attempted
                  </Text>
                </View>
                <Text className="text-ink dark:text-white text-3xl font-extrabold">
                  {attemptStats.notAttempted}
                </Text>
              </View>

              <View className="flex-1 bg-paper dark:bg-night border border-line dark:border-night-line rounded-2xl p-3">
                <View className="flex-row items-center mb-1">
                  <Feather name="clock" size={18} color="#2E598A" />
                  <Text className="ml-2 text-ink-soft dark:text-night-soft font-extrabold text-xs uppercase">
                    Time
                  </Text>
                </View>
                <Text className="text-ink dark:text-white text-3xl font-extrabold">
                  {formatDuration(resultData.timeTaken)}
                </Text>
              </View>
            </View>

            <View className="flex-row" style={{ gap: 10 }}>
              <View className="flex-1 bg-paper dark:bg-night border border-line dark:border-night-line rounded-2xl p-3">
                <View className="flex-row items-center mb-1">
                  <Feather name="award" size={18} color="#C08A1E" />
                  <Text className="ml-2 text-ink-soft dark:text-night-soft font-extrabold text-xs uppercase">
                    Marks
                  </Text>
                </View>
                <Text className="text-ink dark:text-white text-3xl font-extrabold">
                  {resultData.totalMarks}/{resultData.maxPossibleMarks}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: "/user/tests/leaderboard/[testItemId]",
                params: { testItemId: String(testItemNumericId) },
              })
            }
            className="mb-4 flex-row items-center rounded-2xl bg-white dark:bg-night border border-line dark:border-night-line px-4 py-3"
          >
            <View className="w-10 h-10 rounded-xl bg-butter-tint dark:bg-butter-night items-center justify-center">
              <Feather name="award" size={18} color={isDark ? "#EFCB6E" : "#8F4E0E"} />
            </View>
            <Text className="ml-3 flex-1 text-base font-extrabold text-ink dark:text-white">
              See your rank
            </Text>
            <Feather name="chevron-right" size={20} color={isDark ? "#A9B0C2" : "#4A5063"} />
          </TouchableOpacity>

          <SubjectBreakdown
            testItemId={testItemNumericId}
            token={token}
            results={resultData.results}
          />

          <View>
            <Text className="text-ink dark:text-white font-extrabold text-2xl mb-2">
              Question Review
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
              className="mb-3"
            >
              {(
                [
                  { key: "all", label: "All" },
                  { key: "correct", label: "Correct" },
                  { key: "incorrect", label: "Incorrect" },
                  { key: "skipped", label: "Not attempted" },
                ] as const
              ).map((opt) => {
                const active = reviewFilter === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setReviewFilter(opt.key)}
                    className={`h-9 px-4 rounded-full flex-row items-center border ${
                      active
                        ? "bg-primary-deep border-primary-deep"
                        : "bg-white dark:bg-night border-line dark:border-night-line"
                    }`}
                  >
                    <Text
                      className={`text-sm font-bold ${active ? "text-white" : "text-ink dark:text-white"}`}
                    >
                      {opt.label} {filterCounts[opt.key]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {visibleResults.length === 0 ? (
              <Text className="text-ink-soft dark:text-night-soft text-sm font-semibold py-6 text-center">
                No questions match this filter.
              </Text>
            ) : null}

            {visibleResults.map(({ item, number }) => {
              const answerText =
                item.selectedOption ||
                (item.selectedOptions
                  ? formatOptionList(item.selectedOptions)
                  : null) ||
                (item.studentNumericalAnswer !== null &&
                item.studentNumericalAnswer !== undefined
                  ? String(item.studentNumericalAnswer)
                  : "-");

              const correctText =
                item.correctOption ||
                (item.correctOptions
                  ? formatOptionList(item.correctOptions)
                  : null) ||
                (item.correctNumericalAnswer !== null &&
                item.correctNumericalAnswer !== undefined
                  ? String(item.correctNumericalAnswer)
                  : "-");

              const isCorrect = Boolean(item.isCorrect);
              const attempted = isQuestionAttempted(item);
              const selectedLetters = item.selectedOptions
                ? item.selectedOptions
                : item.selectedOption
                  ? [item.selectedOption]
                  : [];
              const correctLetters = item.correctOptions
                ? item.correctOptions
                : item.correctOption
                  ? [item.correctOption]
                  : [];
              const optionMap = [
                { letter: "A" as OptionLetter, value: item.optionA },
                { letter: "B" as OptionLetter, value: item.optionB },
                { letter: "C" as OptionLetter, value: item.optionC },
                { letter: "D" as OptionLetter, value: item.optionD },
                { letter: "E" as OptionLetter, value: item.optionE },
              ].filter((entry) => Boolean(entry.value));

              const canOpenExplanation =
                Boolean(item.explanation) && !expandedExplanations[item.questionId];

              // Tapping anywhere on a question opens its explanation; only the button closes it,
              // so a touch while reading does not hide the text.
              return (
                <Pressable
                  key={`${item.questionId}-${number}`}
                  accessible={false}
                  disabled={!canOpenExplanation}
                  onPress={() => toggleExplanation(item.questionId)}
                  className="bg-white dark:bg-night border border-line dark:border-night-line rounded-2xl p-3 mb-3"
                >
                  <View className="flex-row items-center justify-between mb-2">
                    <Text className="text-primary-deep dark:text-primary-light font-extrabold text-2xl">
                      {number}.
                    </Text>
                    <Text
                      className={`font-extrabold text-sm ${
                        !attempted
                          ? "text-ink-soft dark:text-night-soft"
                          : isCorrect
                            ? "text-green-600"
                            : "text-red-500"
                      }`}
                    >
                      {!attempted
                        ? "Not attempted"
                        : isCorrect
                          ? `+${item.marksObtained ?? 0} marks`
                          : `${item.marksObtained ?? 0} marks`}
                    </Text>
                  </View>

                  {item.paragraphText
                    ? renderHtmlOrText(
                        item.paragraphText,
                        "text-ink dark:text-night-soft text-sm font-semibold mb-2",
                      )
                    : null}

                  {renderHtmlOrText(
                    item.questionText,
                    "text-ink dark:text-white text-lg font-bold",
                  )}

                  {optionMap.length > 0 ? (
                    <View className="mt-2" style={{ gap: 8 }}>
                      {optionMap.map((option) => {
                        const isSelectedOption = selectedLetters.includes(
                          option.letter,
                        );
                        const isCorrectOption = correctLetters.includes(
                          option.letter,
                        );

                        const optionClass = isCorrectOption
                          ? "bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700"
                          : isSelectedOption
                            ? "bg-red-50 dark:bg-red-900/20 border-red-300 dark:border-red-700"
                            : "bg-white dark:bg-night border-line dark:border-night-line";

                        const letterClass = isCorrectOption
                          ? "text-green-700 dark:text-green-300"
                          : isSelectedOption
                            ? "text-red-700 dark:text-red-300"
                            : "text-ink dark:text-night-soft";

                        return (
                          <View
                            key={`${item.questionId}-${option.letter}`}
                            className={`rounded-xl border px-3 py-2.5 ${optionClass}`}
                          >
                            <View className="flex-row items-start">
                              <Text
                                className={`font-extrabold text-2xl mr-3 ${letterClass}`}
                              >
                                {option.letter}:
                              </Text>
                              <View className="flex-1">
                                {renderHtmlOrText(
                                  option.value,
                                  `text-base font-semibold ${letterClass}`,
                                )}
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  <View className="mt-2 rounded-xl bg-sand dark:bg-night-raised border border-line dark:border-night-line p-3">
                    <Text className="text-ink-soft dark:text-night-soft text-xs font-extrabold uppercase mb-1">
                      Your Answer
                    </Text>
                    <Text className="text-ink dark:text-white text-lg font-extrabold">
                      {answerText}
                    </Text>
                    <Text className="text-ink-soft dark:text-night-soft text-xs font-extrabold uppercase mb-1 mt-2">
                      Correct Answer
                    </Text>
                    <Text className="text-green-700 dark:text-green-300 text-lg font-extrabold">
                      {correctText}
                    </Text>
                  </View>

                  {item.explanation ? (
                    <View className="mt-3">
                      <TouchableOpacity
                        onPress={() => toggleExplanation(item.questionId)}
                        className="rounded-xl border border-line dark:border-night-line px-3 py-2 bg-white dark:bg-night flex-row items-center justify-between"
                      >
                        <Text className="text-ink dark:text-night-soft font-extrabold text-sm">
                          {expandedExplanations[item.questionId]
                            ? "Hide Explanation"
                            : "Show Explanation"}
                        </Text>
                        <Feather
                          name={
                            expandedExplanations[item.questionId]
                              ? "chevron-up"
                              : "chevron-down"
                          }
                          size={16}
                          color={isDark ? "#E3E5EB" : "#2F3546"}
                        />
                      </TouchableOpacity>

                      {expandedExplanations[item.questionId] ? (
                        <View className="mt-2 rounded-xl bg-sky-tint dark:bg-night-raised border border-line dark:border-night-line px-3 py-3">
                          <Text className="text-sky dark:text-sky-light text-xs font-extrabold uppercase mb-1">
                            Explanation
                          </Text>
                          {renderHtmlOrText(
                            item.explanation,
                            "text-ink dark:text-night-soft text-sm font-semibold",
                          )}
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {resultData?.mockTestId ? (
        <PostTestReviewScreen
          visible={isReviewVisible}
          mockTestId={resultData.mockTestId}
          seriesTitle={resultData.testPackageTitle || "this test series"}
          initialRating={resultData.myRating ?? null}
          initialReviewText={resultData.myReviewText ?? null}
          onClose={() => setIsReviewVisible(false)}
        />
      ) : null}
    </SafeAreaView>
  );
};

export default ResultsScreen;
