import { testsGet } from "@/components/leaderboard/api";
import type { QuestionSubject } from "@/types/tests-extra";
import { isQuestionAttempted } from "@/utils/attemptStats";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import type { LatestAttemptResultItem } from "../../../types";

type Row = {
  key: string;
  name: string;
  order: number;
  total: number;
  correct: number;
  incorrect: number;
  skipped: number;
  marks: number;
  maxMarks: number;
};

const round = (n: number) => Number(n.toFixed(2));

// latest-results carries no subject, so the paper's question list (the same
// one the attempt screen reads) supplies each question's subject. Hidden for
// single-subject papers and when that list cannot be read.
export default function SubjectBreakdown({
  testItemId,
  token,
  results,
}: {
  testItemId: number;
  token: string | null;
  results: LatestAttemptResultItem[];
}) {
  const [subjects, setSubjects] = useState<Map<number, QuestionSubject> | null>(null);

  useEffect(() => {
    if (!token || !testItemId) return;
    let cancelled = false;
    testsGet<{ questions?: QuestionSubject[] }>(
      `student/test-item/questions?testItemId=${testItemId}`,
      token,
    )
      .then((payload) => {
        if (cancelled) return;
        setSubjects(new Map((payload.questions ?? []).map((q) => [q.id, q])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [testItemId, token]);

  const rows = useMemo(() => {
    if (!subjects) return [];
    const byKey = new Map<string, Row>();
    for (const item of results) {
      const q = subjects.get(item.questionId);
      const key = q?.subjectId != null ? String(q.subjectId) : "none";
      let row = byKey.get(key);
      if (!row) {
        row = {
          key,
          name: q?.subjectName || "Other",
          order: q?.subjectOrderIndex ?? Number.MAX_SAFE_INTEGER,
          total: 0,
          correct: 0,
          incorrect: 0,
          skipped: 0,
          marks: 0,
          maxMarks: 0,
        };
        byKey.set(key, row);
      }
      row.total += 1;
      if (!isQuestionAttempted(item)) row.skipped += 1;
      else if (item.isCorrect) row.correct += 1;
      else row.incorrect += 1;
      row.marks += Number(item.marksObtained ?? 0);
      row.maxMarks += Number(item.positiveMarks ?? 0);
    }
    return [...byKey.values()].sort((a, b) => a.order - b.order);
  }, [subjects, results]);

  if (rows.length < 2) return null;

  return (
    <View className="mb-4">
      <Text className="text-ink dark:text-white font-extrabold text-2xl mb-2">By subject</Text>
      {rows.map((row) => (
        <View
          key={row.key}
          className="bg-white dark:bg-night border border-line dark:border-night-line rounded-2xl p-3 mb-2"
        >
          <View className="flex-row items-center justify-between">
            <Text
              numberOfLines={1}
              className="flex-1 pr-3 text-base font-extrabold text-ink dark:text-white"
            >
              {row.name}
            </Text>
            <Text className="text-base font-extrabold text-primary-deep dark:text-primary-light">
              {round(row.marks)}
              {row.maxMarks > 0 ? ` / ${round(row.maxMarks)}` : ""}
            </Text>
          </View>
          <View className="flex-row mt-2" style={{ gap: 8 }}>
            {[
              { label: "Correct", value: row.correct, cls: "text-green-700 dark:text-green-300" },
              { label: "Incorrect", value: row.incorrect, cls: "text-red-600 dark:text-red-300" },
              { label: "Skipped", value: row.skipped, cls: "text-ink dark:text-white" },
            ].map((s) => (
              <View
                key={s.label}
                className="flex-1 rounded-xl bg-sand dark:bg-night-raised px-3 py-2"
              >
                <Text className={`text-lg font-extrabold ${s.cls}`}>{s.value}</Text>
                <Text className="text-[11px] font-semibold text-ink-soft dark:text-night-soft">
                  {s.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
