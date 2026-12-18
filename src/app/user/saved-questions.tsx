import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BottomTabs from "@/components/BottomTabs";
import DetailHeader from "@/components/DetailHeader";
import QuestionHtml from "@/components/QuestionHtml";
import { useAuth } from "@/context/AuthContext";
import { usePreventScreenCapture } from "@/hooks/usePreventScreenCapture";
import { setQuestionSaved } from "@/hooks/useSavedQuestions";
import { getMatchItems, getMatchPairs } from "@/utils/matchAnswers";
import { plainPost } from "@/utils/plainApi";

const LETTERS = ["A", "B", "C", "D", "E"] as const;
type Letter = (typeof LETTERS)[number];

type SavedQuestion = {
  id: number;
  questionText: string;
  questionType: string;
  paragraphText: string | null;
  optionA: string | null;
  optionB: string | null;
  optionC: string | null;
  optionD: string | null;
  optionE: string | null;
  matchData: unknown;
  correctOption: string | null;
  correctOptions: string[] | null;
  numericalAnswer: string | number | null;
  explanation: string | null;
  exam: string;
  series: string;
  paper: string;
};

type SavedPage = { rows: SavedQuestion[]; more: boolean; exams: string[] };

const optionHtml = (q: SavedQuestion, letter: Letter) =>
  q[`option${letter}`];

const correctLetters = (q: SavedQuestion): string[] =>
  q.questionType === "multiple_correct_mcq" && q.correctOptions?.length
    ? q.correctOptions
    : q.correctOption
      ? [q.correctOption]
      : [];

export default function SavedQuestionsScreen() {
  usePreventScreenCapture("saved-questions");
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();
  const [exam, setExam] = useState("");
  const [exams, setExams] = useState<string[]>([]);
  const [rows, setRows] = useState<SavedQuestion[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);
  // Answers to a request made before the latest reload are dropped.
  const loadId = useRef(0);

  const fetchPage = useCallback(
    (forExam: string, forPage: number) =>
      plainPost<SavedPage>(
        "student/saved-questions",
        { action: "list", exam: forExam, page: forPage },
        token,
      ),
    [token],
  );

  const reload = useCallback(() => {
    if (!token) return Promise.resolve();
    const id = ++loadId.current;
    return fetchPage(exam, 0)
      .then((data) => {
        if (id !== loadId.current) return;
        setRefreshing(false);
        setExams(data.exams);
        if (!data.rows.length && exam) {
          setExam("");
          return;
        }
        setRows(data.rows);
        setMore(data.more);
        setPage(0);
        setError(false);
        setLoading(false);
      })
      .catch(() => {
        if (id !== loadId.current) return;
        setRefreshing(false);
        setError(true);
        setLoading(false);
      });
  }, [token, exam, fetchPage]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const loadMore = async () => {
    if (!more || loadingMore || loading || removingId !== null) return;
    const id = loadId.current;
    setLoadingMore(true);
    try {
      const data = await fetchPage(exam, page + 1);
      if (id !== loadId.current) return;
      setRows((prev) => {
        const known = new Set(prev.map((q) => q.id));
        return [...prev, ...data.rows.filter((q) => !known.has(q.id))];
      });
      setMore(data.more);
      setPage(page + 1);
    } catch {
      if (id === loadId.current) setMore(false);
    } finally {
      setLoadingMore(false);
    }
  };

  const remove = async (question: SavedQuestion) => {
    if (!token || removingId !== null) return;
    setRemovingId(question.id);
    try {
      await setQuestionSaved(token, question.id, false);
      // Removing a row shifts the server's pages, so the list is read again.
      setRows((prev) => prev.filter((q) => q.id !== question.id));
      await reload();
    } catch {
      Alert.alert("Not removed", "Could not remove the question. Try again.");
    } finally {
      setRemovingId(null);
    }
  };

  const selectExam = (next: string) => {
    if (next === exam) return;
    setLoading(true);
    setExam(next);
  };

  return (
    <SafeAreaView
      className="flex-1 bg-paper dark:bg-night"
      edges={["top", "left", "right"]}
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <DetailHeader title="Saved questions" />

      {exams.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="grow-0 border-b border-line dark:border-night-line"
          contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12, gap: 8 }}
        >
          {["", ...exams].map((name) => {
            const active = name === exam;
            return (
              <TouchableOpacity
                key={name || "all"}
                onPress={() => selectExam(name)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={`h-9 items-center justify-center rounded-full border px-4 ${
                  active
                    ? "border-primary-deep bg-primary-deep"
                    : "border-line bg-white dark:border-night-line dark:bg-night-raised"
                }`}
              >
                <Text
                  className={`text-sm font-bold ${active ? "text-white" : "text-ink dark:text-white"}`}
                >
                  {name || "All exams"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#3A9590" size="large" />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(q) => String(q.id)}
          contentContainerStyle={{ padding: 20, paddingBottom: 110 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                reload();
              }}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          initialNumToRender={4}
          windowSize={5}
          ListHeaderComponent={
            rows.length > 0 ? (
              <Text className="mb-4 text-xs leading-[18px] text-ink-soft dark:text-night-soft">
                Live test questions appear after submissions close. You need
                access to the original test to view a question.
              </Text>
            ) : null
          }
          renderItem={({ item }) => (
            <QuestionCard
              question={item}
              removing={removingId === item.id}
              onRemove={() => remove(item)}
            />
          )}
          ListEmptyComponent={
            <View className="items-center rounded-3xl bg-sand px-6 py-10 dark:bg-night-raised">
              <View className="h-14 w-14 items-center justify-center rounded-2xl bg-white dark:bg-night">
                <Feather
                  name={error ? "wifi-off" : "bookmark"}
                  size={24}
                  color="#3A9590"
                />
              </View>
              <Text className="mt-4 text-base font-semibold text-ink dark:text-white">
                {error ? "Could not load your questions" : "No saved questions yet"}
              </Text>
              <Text className="mt-1 text-center text-sm text-ink-soft dark:text-night-soft">
                {error
                  ? "Check your connection and pull down to try again."
                  : "Tap Save Question during a test to collect questions here."}
              </Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator color="#3A9590" /> : null
          }
        />
      )}

      <BottomTabs />
    </SafeAreaView>
  );
}

function QuestionCard({
  question: q,
  removing,
  onRemove,
}: {
  question: SavedQuestion;
  removing: boolean;
  onRemove: () => void;
}) {
  const [showAnswer, setShowAnswer] = useState(false);
  const correct = correctLetters(q);
  const isMatch = q.questionType === "match_the_following";
  const matchItems = isMatch ? getMatchItems(q.matchData) : null;

  return (
    <View className="mb-4 rounded-2xl border border-line bg-white p-4 dark:border-night-line dark:bg-night-raised">
      <View className="flex-row items-center justify-between">
        <View className="mr-3 shrink rounded-lg bg-mint-tint px-2.5 py-1 dark:bg-mint-night">
          <Text
            numberOfLines={1}
            className="text-xs font-bold text-mint dark:text-mint-light"
          >
            {q.exam}
          </Text>
        </View>
        <TouchableOpacity
          onPress={onRemove}
          disabled={removing}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Remove from saved questions"
          className="h-8 flex-row items-center rounded-lg border border-line px-2.5 dark:border-night-line"
        >
          {removing ? (
            <ActivityIndicator size="small" color="#3A9590" />
          ) : (
            <Text className="text-xs font-bold text-ink dark:text-white">
              Remove
            </Text>
          )}
        </TouchableOpacity>
      </View>
      <Text className="mb-3 mt-2 text-xs text-ink-soft dark:text-night-soft">
        {q.series} · {q.paper}
      </Text>

      {q.paragraphText ? (
        <View className="mb-3">
          <QuestionHtml
            html={q.paragraphText}
            className="text-sm leading-6 text-ink-soft dark:text-night-soft"
          />
        </View>
      ) : null}
      <QuestionHtml
        html={q.questionText}
        className="text-base font-semibold leading-6 text-ink dark:text-white"
      />

      {matchItems ? (
        <View className="mt-3 flex-row" style={{ gap: 12 }}>
          {[matchItems.left, matchItems.right].map((items, column) => (
            <View key={column} className="flex-1" style={{ gap: 6 }}>
              {items.map((item, index) => (
                <QuestionHtml
                  key={index}
                  html={item}
                  className="text-sm text-ink dark:text-white"
                />
              ))}
            </View>
          ))}
        </View>
      ) : (
        <View className="mt-3" style={{ gap: 8 }}>
          {LETTERS.filter((letter) => optionHtml(q, letter)).map((letter) => {
            const isCorrect = showAnswer && correct.includes(letter);
            return (
              <View
                key={letter}
                className={`flex-row rounded-xl border px-3 py-2.5 ${
                  isCorrect
                    ? "border-mint bg-mint-tint dark:border-mint-light dark:bg-mint-night"
                    : "border-line dark:border-night-line"
                }`}
              >
                <Text className="mr-3 text-[15px] font-extrabold leading-6 text-ink dark:text-white">
                  {letter}
                </Text>
                <View className="flex-1">
                  <QuestionHtml html={optionHtml(q, letter)} />
                </View>
                {isCorrect && (
                  <Feather name="check-circle" size={16} color="#3A9590" />
                )}
              </View>
            );
          })}
        </View>
      )}

      <TouchableOpacity
        onPress={() => setShowAnswer((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showAnswer }}
        className="mt-3 h-11 flex-row items-center justify-center rounded-xl border border-line dark:border-night-line"
      >
        <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
          {showAnswer ? "Hide answer" : "Show answer and explanation"}
        </Text>
      </TouchableOpacity>

      {showAnswer && (
        <View className="mt-3 rounded-xl bg-sand p-3 dark:bg-night">
          <Text className="mb-1 text-xs font-bold text-ink-soft dark:text-night-soft">
            Correct answer
          </Text>
          <CorrectAnswer question={q} letters={correct} />
          <Text className="mb-1 mt-3 text-xs font-bold text-ink-soft dark:text-night-soft">
            Explanation
          </Text>
          {q.explanation?.trim() ? (
            <QuestionHtml
              html={q.explanation}
              className="text-sm leading-6 text-ink dark:text-white"
            />
          ) : (
            <Text className="text-sm text-ink dark:text-white">
              No explanation was provided for this question.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

function CorrectAnswer({
  question: q,
  letters,
}: {
  question: SavedQuestion;
  letters: string[];
}) {
  const pairs =
    q.questionType === "match_the_following" ? getMatchPairs(q.matchData) : [];
  if (pairs.length > 0) {
    return (
      <View style={{ gap: 6 }}>
        {pairs.map((pair, index) => (
          <View key={index} className="flex-row items-center">
            <View className="flex-1">
              <QuestionHtml html={pair.left} />
            </View>
            <Feather
              name="arrow-right"
              size={14}
              color="#7C8396"
              style={{ marginHorizontal: 8 }}
            />
            <View className="flex-1">
              <QuestionHtml html={pair.right} />
            </View>
          </View>
        ))}
      </View>
    );
  }
  const text =
    q.questionType === "numerical"
      ? q.numericalAnswer != null
        ? String(q.numericalAnswer)
        : ""
      : letters.join(", ");
  return (
    <Text className="text-[15px] font-extrabold text-ink dark:text-white">
      {text || "Answer unavailable"}
    </Text>
  );
}
