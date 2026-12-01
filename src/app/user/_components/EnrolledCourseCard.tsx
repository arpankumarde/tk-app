import { View, Text, Image, TouchableOpacity } from "react-native";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { EnrolledCourse } from "../types";
import Placeholder from "@/constants/placeholder";
import { AccessEndsNote } from "@/components/AccessPlanPicker";
import { useNow } from "@/hooks/useNow";
import { isAccessEnded } from "@/types/accessPlans";

interface EnrolledCourseCardProps {
  course: EnrolledCourse;
}

const EnrolledCourseCard = ({ course }: EnrolledCourseCardProps) => {
  const now = useNow(60_000);
  // Ended access cannot open the player, so the card leads to the course page to renew.
  const ended = isAccessEnded(course.accessExpiresAt, now);
  return (
    <TouchableOpacity
      onPress={() =>
        ended
          ? router.push({ pathname: "/course/[slug]", params: { slug: course.slug } } as any)
          : router.push({
              pathname: "/user/courses/[id]",
              params: { id: String(course.id) },
            })
      }
      activeOpacity={0.8}
      className="bg-white dark:bg-night-raised p-4 rounded-3xl border border-line dark:border-night-line flex-row items-center mb-3"
    >
      <View className="w-28 aspect-video rounded-2xl bg-sand dark:bg-night mr-4 overflow-hidden relative">
        <Image
          source={{
            uri:
              course.thumbnailUrl || Placeholder.COURSE,
          }}
          className="w-full h-full"
          resizeMode="cover"
        />
        <View className="absolute inset-0 items-center justify-center">
          <View className="w-8 h-8 rounded-full bg-black/50 items-center justify-center">
            <Feather name="play" size={14} color="white" />
          </View>
        </View>
      </View>

      <View className="flex-1">
        <Text
          className="text-ink dark:text-white font-semibold text-[15px] leading-5"
          numberOfLines={2}
        >
          {course.title}
        </Text>
        <Text className="text-ink-soft dark:text-night-soft text-xs mt-0.5 mb-2" numberOfLines={1}>
          {course.teacherName || "Testkart Expert"}
        </Text>
        <View className="flex-row items-center">
          <View className="flex-1 h-1.5 bg-sand dark:bg-night rounded-full mr-3 overflow-hidden">
            <View
              className="h-full rounded-full bg-primary-deep"
              style={{
                width: `${Math.min(course.completionPercentage, 100)}%`,
              }}
            />
          </View>
          {course.completionPercentage >= 100 ? (
            <Feather name="check-circle" size={14} color="#1E6B4F" />
          ) : (
            <Text className="text-ink-soft dark:text-night-soft font-semibold text-xs">
              {Math.round(course.completionPercentage)}%
            </Text>
          )}
        </View>
        {course.totalLessons > 0 && (
          <Text className="text-ink-soft dark:text-night-soft text-xs mt-1">
            {course.completedLessons}/{course.totalLessons} lessons
          </Text>
        )}
        <AccessEndsNote
          expiresAt={course.accessExpiresAt}
          now={now}
          onRenew={() => router.push({ pathname: "/course/[slug]", params: { slug: course.slug } } as any)}
        />
      </View>
      <Feather
        name="chevron-right"
        size={20}
        color="#A9B0C2"
        className="ml-2"
      />
    </TouchableOpacity>
  );
};

export default EnrolledCourseCard;
