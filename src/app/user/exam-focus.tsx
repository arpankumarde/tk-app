import DetailHeader from "@/components/DetailHeader";
import { getJson } from "@/components/exam/api";
import { useExamFocus } from "@/components/exam/useExamFocus";
import { themeColors } from "@/constants/theme";
import { MAX_EXAM_FOCUS, type ExamDirectory, type ExamFocusItem, type PopularExam } from "@/types/exam";
import Feather from "@react-native-vector-icons/feather";
import { router, type Href } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const QUICK_PICK_COUNT = 12;
const SEARCH_LIMIT = 30;

const ExamFocusScreen = () => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const { focus, save, saving } = useExamFocus();

  const [allExams, setAllExams] = useState<ExamFocusItem[]>([]);
  const [popular, setPopular] = useState<ExamFocusItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [draft, setDraft] = useState<ExamFocusItem[] | null>(null);
  const [search, setSearch] = useState("");

  const selected = draft ?? focus;
  const selectedIds = useMemo(() => new Set(selected.map((e) => e.id)), [selected]);
  const atMax = selected.length >= MAX_EXAM_FOCUS;
  const changed =
    draft !== null &&
    (draft.length !== focus.length || draft.some((e, i) => e.id !== focus[i]?.id));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [directory, popularData] = await Promise.all([
        getJson<ExamDirectory>("exams/directory").catch(() => null),
        getJson<{ exams: PopularExam[] }>("exams/popular-with-tests").catch(() => null),
      ]);
      if (cancelled) return;
      const seen = new Set<string>();
      const exams: ExamFocusItem[] = [];
      for (const cat of directory?.categories ?? []) {
        for (const exam of cat.exams) {
          const key = exam.examName.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          exams.push({ id: exam.id, examName: exam.examName, examSlug: exam.examSlug });
        }
      }
      setAllExams(exams);
      setPopular(
        (popularData?.exams ?? [])
          .slice(0, QUICK_PICK_COUNT)
          .map(({ id, examName, examSlug }) => ({ id, examName, examSlug })),
      );
      setLoadError(!directory);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const query = search.trim().toLowerCase();
  const results = useMemo(
    () =>
      query
        ? allExams
            .filter((e) => !selectedIds.has(e.id) && e.examName.toLowerCase().includes(query))
            .slice(0, SEARCH_LIMIT)
        : [],
    [allExams, query, selectedIds],
  );

  const add = (exam: ExamFocusItem) => {
    if (atMax || selectedIds.has(exam.id)) return;
    setDraft([...selected, exam]);
    setSearch("");
  };
  const remove = (exam: ExamFocusItem) => setDraft(selected.filter((e) => e.id !== exam.id));

  const onSave = async () => {
    const result = await save(selected.map((e) => e.id));
    if (!result.ok) {
      Alert.alert("Could not save", result.message);
      return;
    }
    setDraft(null);
    if (router.canGoBack()) router.back();
    else router.replace("/user" as Href);
  };

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} className="flex-1 bg-paper dark:bg-night">
      <DetailHeader title="Your exams" />
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Text className="text-2xl font-extrabold text-ink dark:text-white">What are you preparing for?</Text>
        <Text className="mt-1 mb-5 text-[15px] text-ink-soft dark:text-night-soft">
          Pick up to {MAX_EXAM_FOCUS} exams. We will show their pages first.
        </Text>

        {selected.length > 0 && (
          <View className="flex-row flex-wrap mb-4" style={{ gap: 8 }}>
            {selected.map((exam) => (
              <TouchableOpacity
                key={exam.id}
                onPress={() => remove(exam)}
                accessibilityLabel={`Remove ${exam.examName}`}
                className="flex-row items-center pl-3.5 pr-2.5 py-2 rounded-full bg-primary-deep"
              >
                <Text className="text-sm font-bold text-white mr-1.5">{exam.examName}</Text>
                <Feather name="x" size={14} color="#FFFFFF" />
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View className="flex-row items-center bg-sand dark:bg-night-raised rounded-xl border border-line dark:border-night-line px-4 mb-3">
          <Feather name="search" size={18} color={c.inkSoft} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            editable={!atMax}
            placeholder={atMax ? `Up to ${MAX_EXAM_FOCUS} exams` : "Search any exam, e.g. SSC CGL"}
            placeholderTextColor={c.inkSoft}
            className="flex-1 ml-3 h-12 text-ink dark:text-white"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Feather name="x" size={18} color={c.inkSoft} />
            </TouchableOpacity>
          )}
        </View>

        {loading ? (
          <ActivityIndicator color="#3A9590" className="mt-6" />
        ) : query ? (
          results.length === 0 ? (
            <Text className="mt-3 text-ink-soft dark:text-night-soft">No matching exam found.</Text>
          ) : (
            <View className="rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-raised overflow-hidden">
              {results.map((exam, i) => (
                <TouchableOpacity
                  key={exam.id}
                  onPress={() => add(exam)}
                  className={`flex-row items-center justify-between px-4 py-3.5 ${
                    i > 0 ? "border-t border-line dark:border-night-line" : ""
                  }`}
                >
                  <Text className="flex-1 text-[15px] font-semibold text-ink dark:text-white">{exam.examName}</Text>
                  <Feather name="plus" size={18} color={c.accentText} />
                </TouchableOpacity>
              ))}
            </View>
          )
        ) : (
          <>
            {loadError && (
              <Text className="mt-2 text-ink dark:text-white">
                Could not load the exam list. Check your connection and open this page again.
              </Text>
            )}
            {popular.length > 0 && (
              <>
                <Text className="mt-3 mb-2.5 text-base font-extrabold text-ink dark:text-white">Popular</Text>
                <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                  {popular.map((exam) => {
                    const on = selectedIds.has(exam.id);
                    return (
                      <TouchableOpacity
                        key={exam.id}
                        onPress={() => (on ? remove(exam) : add(exam))}
                        disabled={!on && atMax}
                        className={`flex-row items-center px-3.5 py-2 rounded-full border ${
                          on
                            ? "bg-primary-tint dark:bg-primary-night border-primary dark:border-primary-light"
                            : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                        }`}
                      >
                        <Feather name={on ? "check" : "plus"} size={14} color={c.accentText} />
                        <Text className="ml-1.5 text-sm font-bold text-ink dark:text-white">{exam.examName}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      <View className="px-4 pt-3 pb-3 border-t border-line dark:border-night-line bg-paper dark:bg-night">
        <TouchableOpacity
          onPress={onSave}
          disabled={saving || selected.length === 0 || !changed}
          className={`h-12 rounded-xl items-center justify-center ${
            saving || selected.length === 0 || !changed ? "bg-sand dark:bg-night-raised" : "bg-primary-deep"
          }`}
        >
          {saving ? (
            <ActivityIndicator color="#3A9590" />
          ) : (
            <Text
              className={`font-extrabold text-base ${
                selected.length === 0 || !changed ? "text-ink-soft dark:text-night-soft" : "text-white"
              }`}
            >
              {selected.length === 0 ? "Pick at least one exam" : "Save"}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default ExamFocusScreen;
