import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Alert, Text, TouchableOpacity, View } from "react-native";

import { themeColors, tintColors } from "@/constants/theme";
import type { QuizQuestion } from "./courseTypes";

type Props = {
  questions: QuizQuestion[];
  /** Called once when the student submits. */
  onSubmitted: () => void;
};

/** Mount with key={lesson.id} so answers reset between lessons. */
const LessonQuiz = ({ questions, onSubmitted }: Props) => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const mint = tintColors("mint", colorScheme);
  const peach = tintColors("peach", colorScheme);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  if (questions.length === 0) {
    return (
      <View className="items-center py-16">
        <Feather name="help-circle" size={28} color={c.inkSoft} />
        <Text className="mt-3 text-sm font-semibold text-ink-soft dark:text-night-soft">
          This quiz has no questions yet.
        </Text>
      </View>
    );
  }

  const answered = questions.filter((q) => answers[q.id]).length;
  const score = questions.filter(
    (q) => answers[q.id] === q.correctAnswer,
  ).length;

  const submit = () => {
    const finish = () => {
      setSubmitted(true);
      onSubmitted();
    };
    const left = questions.length - answered;
    Alert.alert(
      "Submit quiz?",
      left > 0
        ? `${left} ${left === 1 ? "question is" : "questions are"} not answered yet.`
        : "You can retry the quiz after seeing your score.",
      [
        { text: "Keep going", style: "cancel" },
        { text: "Submit", onPress: finish },
      ],
    );
  };

  return (
    <View>
      {submitted ? (
        <View className="mb-5 p-4 rounded-2xl border border-line dark:border-night-line bg-sand dark:bg-night-raised flex-row items-center">
          <View className="flex-1">
            <Text className="text-xs font-bold text-ink-soft dark:text-night-soft">
              Your score
            </Text>
            <Text className="mt-0.5 text-2xl font-extrabold text-ink dark:text-white">
              {score} / {questions.length}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setAnswers({});
              setSubmitted(false);
            }}
            className="px-4 py-2.5 rounded-xl bg-primary-deep flex-row items-center"
          >
            <Feather name="rotate-ccw" size={14} color="#FFFFFF" />
            <Text className="ml-1.5 text-sm font-bold text-white">Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Text className="mb-4 text-xs font-bold text-ink-soft dark:text-night-soft">
          {answered} of {questions.length} answered
        </Text>
      )}

      {questions.map((q, qIdx) => {
        const options = [
          { key: "A", text: q.optionA },
          { key: "B", text: q.optionB },
          { key: "C", text: q.optionC },
          { key: "D", text: q.optionD },
          { key: "E", text: q.optionE },
        ].filter((opt) => !!opt.text);
        const picked = answers[q.id];

        return (
          <View key={q.id} className="mb-6">
            <Text className="mb-3 text-[15px] font-bold leading-6 text-ink dark:text-white">
              {qIdx + 1}. {q.questionText}
            </Text>
            {options.map((opt) => {
              const isPicked = picked === opt.key;
              const isRight = submitted && opt.key === q.correctAnswer;
              const isWrong = submitted && isPicked && !isRight;
              const tone = isRight ? mint : isWrong ? peach : null;
              return (
                <TouchableOpacity
                  key={opt.key}
                  disabled={submitted}
                  onPress={() =>
                    setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))
                  }
                  activeOpacity={0.7}
                  className={`flex-row items-center p-3 mb-2 rounded-xl border ${
                    tone
                      ? ""
                      : isPicked
                        ? "border-primary bg-primary-tint dark:bg-primary-night"
                        : "border-line dark:border-night-line bg-paper dark:bg-night-raised"
                  }`}
                  style={
                    tone
                      ? { backgroundColor: tone.bg, borderColor: tone.fg }
                      : undefined
                  }
                >
                  <View
                    className={`w-7 h-7 rounded-full items-center justify-center mr-3 ${
                      tone
                        ? ""
                        : isPicked
                          ? "bg-primary-deep"
                          : "bg-sand dark:bg-night"
                    }`}
                    style={tone ? { backgroundColor: tone.fg } : undefined}
                  >
                    {isRight ? (
                      <Feather name="check" size={14} color={mint.bg} />
                    ) : isWrong ? (
                      <Feather name="x" size={14} color={peach.bg} />
                    ) : (
                      <Text
                        className={`text-xs font-bold ${isPicked ? "text-white" : "text-ink-soft dark:text-night-soft"}`}
                      >
                        {opt.key}
                      </Text>
                    )}
                  </View>
                  <Text
                    className="flex-1 text-sm leading-5 text-ink dark:text-white"
                    style={tone ? { color: tone.fg } : undefined}
                  >
                    {opt.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
            {submitted && q.explanation ? (
              <View className="mt-1 p-3 rounded-xl bg-sky-tint dark:bg-sky-night">
                <Text className="text-xs font-bold text-sky dark:text-sky-light mb-1">
                  Explanation
                </Text>
                <Text className="text-sm leading-5 text-sky dark:text-sky-light">
                  {q.explanation}
                </Text>
              </View>
            ) : null}
          </View>
        );
      })}

      {!submitted ? (
        <TouchableOpacity
          onPress={submit}
          disabled={answered === 0}
          className={`h-12 rounded-xl items-center justify-center ${answered === 0 ? "bg-sand dark:bg-night-raised" : "bg-primary-deep"}`}
        >
          <Text
            className={`text-base font-bold ${answered === 0 ? "text-ink-soft dark:text-night-soft" : "text-white"}`}
          >
            Submit quiz
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

export default LessonQuiz;
