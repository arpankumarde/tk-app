import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";

import { themeColors, tintColors } from "@/constants/theme";
import {
  type CourseLesson,
  type CourseSection,
  formatMinutes,
  lessonKind,
  sumMinutes,
} from "./courseTypes";

type Props = {
  sections: CourseSection[];
  completed: Set<number>;
  /** The lesson open in the player, highlighted as "Playing". */
  currentLessonId?: number | null;
  /** The lesson Continue opens, tagged "Up next". */
  nextLessonId?: number | null;
  onLessonPress: (lesson: CourseLesson) => void;
  /** "cards" boxes each unit (course home, under the video); "flat" suits the drawer. */
  variant?: "cards" | "flat";
};

const CourseOutline = ({
  sections,
  completed,
  currentLessonId = null,
  nextLessonId = null,
  onLessonPress,
  variant = "cards",
}: Props) => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const course = tintColors("lavender", colorScheme);
  const mint = tintColors("mint", colorScheme);

  const focusId = currentLessonId ?? nextLessonId;
  const [open, setOpen] = useState<Set<number>>(() => {
    const focus = sections.find((s) => s.lessons.some((l) => l.id === focusId));
    return new Set(
      [focus?.id ?? sections[0]?.id].filter((id): id is number => id != null),
    );
  });

  const toggle = (id: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const cards = variant === "cards";

  return (
    <View className={cards ? "gap-3" : ""}>
      {sections.map((section, idx) => {
        const isOpen = open.has(section.id);
        const done = section.lessons.filter((l) => completed.has(l.id)).length;
        const total = section.lessons.length;
        const allDone = total > 0 && done === total;
        const minutes = sumMinutes(section.lessons);
        const meta = [
          `${total} ${total === 1 ? "lesson" : "lessons"}`,
          minutes ? formatMinutes(minutes) : null,
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <View
            key={section.id}
            className={
              cards
                ? "rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised overflow-hidden"
                : "border-b border-line dark:border-night-line"
            }
          >
            <TouchableOpacity
              onPress={() => toggle(section.id)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              className="flex-row items-center px-4 py-3.5"
            >
              <View
                className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                style={{ backgroundColor: allDone ? mint.bg : course.bg }}
              >
                {allDone ? (
                  <Feather name="check" size={18} color={mint.fg} />
                ) : (
                  <Text
                    className="text-sm font-extrabold"
                    style={{ color: course.fg }}
                  >
                    {idx + 1}
                  </Text>
                )}
              </View>
              <View className="flex-1 mr-3">
                <Text className="text-[15px] font-bold leading-5 text-ink dark:text-white">
                  {section.title}
                </Text>
                <Text className="mt-0.5 text-xs font-semibold text-ink-soft dark:text-night-soft">
                  {meta}
                  {done > 0 ? `  ·  ${done}/${total} done` : ""}
                </Text>
              </View>
              <Feather
                name={isOpen ? "chevron-up" : "chevron-down"}
                size={20}
                color={c.inkSoft}
              />
            </TouchableOpacity>

            {isOpen ? (
              <View className={cards ? "pb-2" : "pb-3"}>
                {section.lessons.map((lesson) => (
                  <LessonRow
                    key={lesson.id}
                    lesson={lesson}
                    done={completed.has(lesson.id)}
                    current={lesson.id === currentLessonId}
                    upNext={
                      currentLessonId == null && lesson.id === nextLessonId
                    }
                    onPress={() => onLessonPress(lesson)}
                  />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
};

const LessonRow = ({
  lesson,
  done,
  current,
  upNext,
  onPress,
}: {
  lesson: CourseLesson;
  done: boolean;
  current: boolean;
  upNext: boolean;
  onPress: () => void;
}) => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const mint = tintColors("mint", colorScheme);
  const kind = lessonKind(lesson.contentType);
  const meta = [
    kind.label,
    lesson.durationMinutes ? formatMinutes(lesson.durationMinutes) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${lesson.title}, ${meta}${done ? ", completed" : ""}`}
      className={`flex-row items-center mx-2 px-2 py-2.5 rounded-xl ${current ? "bg-primary-tint dark:bg-primary-night" : ""}`}
    >
      <View
        className={`w-9 h-9 rounded-full items-center justify-center mr-3 ${current ? "bg-primary-deep" : done ? "" : "bg-sand dark:bg-night"}`}
        style={done && !current ? { backgroundColor: mint.bg } : undefined}
      >
        <Feather
          name={done && !current ? "check" : kind.icon}
          size={16}
          color={current ? "#FFFFFF" : done ? mint.fg : c.inkSoft}
          style={
            kind.icon === "play" && !(done && !current)
              ? { marginLeft: 2 }
              : undefined
          }
        />
      </View>
      <View className="flex-1">
        <Text
          numberOfLines={2}
          className={`text-sm leading-5 ${current ? "font-bold text-primary-deep dark:text-primary-light" : "font-semibold text-ink dark:text-white"}`}
        >
          {lesson.title}
        </Text>
        <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">
          {meta}
        </Text>
      </View>
      {current ? (
        <Text className="ml-2 text-[11px] font-bold text-primary-deep dark:text-primary-light">
          Playing
        </Text>
      ) : upNext ? (
        <View className="ml-2 px-2 py-1 rounded-md bg-primary-tint dark:bg-primary-night">
          <Text className="text-[11px] font-bold text-primary-deep dark:text-primary-light">
            Up next
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
};

export default CourseOutline;
