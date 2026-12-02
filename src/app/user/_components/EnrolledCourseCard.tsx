import { View, Text, Image, TouchableOpacity } from "react-native";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { EnrolledCourse } from "../types";
import Placeholder from "@/constants/placeholder";
import { tintColors } from "@/constants/theme";
import { AccessEndsNote } from "@/components/AccessPlanPicker";
import { useNow } from "@/hooks/useNow";
import { isAccessEnded } from "@/types/accessPlans";

interface EnrolledCourseCardProps {
  course: EnrolledCourse;
}

const EnrolledCourseCard = ({ course }: EnrolledCourseCardProps) => {
  const now = useNow(60_000);
  const { colorScheme } = useColorScheme();
  const mint = tintColors("mint", colorScheme);
  // Ended access cannot open the player, so the card leads to the course page to renew.
  const ended = isAccessEnded(course.accessExpiresAt, now);
  const percent = Math.min(100, Math.round(course.completionPercentage));
  const finished = percent >= 100;
  const action = ended
    ? "Renew access"
    : finished
      ? "Watch again"
      : percent > 0 || course.completedLessons > 0
        ? "Continue"
        : "Start course";

  const openCoursePage = () =>
    router.push({
      pathname: "/course/[slug]",
      params: { slug: course.slug },
    } as any);

  return (
    <TouchableOpacity
      onPress={() =>
        ended
          ? openCoursePage()
          : router.push({
              pathname: "/user/courses/[id]",
              params: { id: String(course.id) },
            })
      }
      activeOpacity={0.8}
      accessibilityRole="button"
      className="bg-paper dark:bg-night-raised p-3 rounded-3xl border border-line dark:border-night-line mb-3"
    >
      <View className="flex-row">
        <Image
          source={{ uri: course.thumbnailUrl || Placeholder.COURSE }}
          className="w-28 aspect-video rounded-xl bg-sand dark:bg-night mr-3"
          resizeMode="cover"
        />
        <View className="flex-1">
          <Text
            className="text-ink dark:text-white font-bold text-[15px] leading-5"
            numberOfLines={2}
          >
            {course.title}
          </Text>
          <Text
            className="text-ink-soft dark:text-night-soft text-xs mt-1"
            numberOfLines={1}
          >
            {course.teacherName || "Testkart Expert"}
          </Text>
        </View>
      </View>

      <View className="mt-3 flex-row items-center">
        <View className="flex-1 h-1.5 bg-sand dark:bg-night rounded-full mr-3 overflow-hidden">
          <View
            className={`h-full rounded-full ${finished ? "" : "bg-primary-deep dark:bg-primary"}`}
            style={{
              width: `${percent}%`,
              backgroundColor: finished ? mint.fg : undefined,
            }}
          />
        </View>
        <Text className="text-ink-soft dark:text-night-soft font-semibold text-xs">
          {course.totalLessons > 0
            ? `${course.completedLessons}/${course.totalLessons} lessons · ${percent}%`
            : `${percent}%`}
        </Text>
      </View>

      <AccessEndsNote
        expiresAt={course.accessExpiresAt}
        now={now}
        onRenew={openCoursePage}
      />

      <View className="mt-3 pt-3 border-t border-line dark:border-night-line flex-row items-center justify-between">
        <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
          {action}
        </Text>
        <Feather
          name="arrow-right"
          size={18}
          color={colorScheme === "dark" ? "#86D0CA" : "#1F5C63"}
        />
      </View>
    </TouchableOpacity>
  );
};

export default EnrolledCourseCard;
