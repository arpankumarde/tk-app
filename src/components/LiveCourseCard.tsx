import Placeholder from "@/constants/placeholder";
import type { LiveCourseSummary } from "@/types/live";
import { formatDay, formatRupees } from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Image, Text, TouchableOpacity, View } from "react-native";

// A live course: a batch of scheduled group classes with one teacher.
export default function LiveCourseCard({
  course,
}: {
  course: LiveCourseSummary;
}) {
  const { colorScheme } = useColorScheme();
  const iconColor = colorScheme === "dark" ? "#F7A982" : "#B23A1C";
  const seatsLeft = Math.max(0, course.seatLimit - course.enrolledCount);

  return (
    <TouchableOpacity
      onPress={() => router.push(`/live-courses/${course.slug}` as any)}
      activeOpacity={0.85}
      className="rounded-xl overflow-hidden border border-line dark:border-night-line bg-white dark:bg-night-raised"
    >
      <Image
        source={{ uri: course.thumbnailUrl || Placeholder.LIVE }}
        className="w-full bg-sand dark:bg-night"
        style={{ aspectRatio: 16 / 9 }}
        resizeMode="cover"
      />
      <View className="p-4">
        <View className="self-start px-2 py-0.5 rounded-md bg-peach-tint dark:bg-peach-night">
          <Text className="text-[11px] font-extrabold uppercase tracking-wide text-peach dark:text-peach-light">
            Live course
          </Text>
        </View>
        <Text
          className="mt-2 text-base font-extrabold text-ink dark:text-white"
          numberOfLines={2}
        >
          {course.title}
        </Text>
        <Text className="mt-0.5 text-sm text-ink-soft dark:text-night-soft">
          {course.teacher.name}
        </Text>
        <View className="mt-3 flex-row flex-wrap gap-x-4 gap-y-1">
          {!!course.startsOn && (
            <View className="flex-row items-center">
              <Feather name="calendar" size={13} color={iconColor} />
              <Text className="ml-1.5 text-xs font-bold text-ink-soft dark:text-night-soft">
                Starts {formatDay(course.startsOn)}
              </Text>
            </View>
          )}
          <View className="flex-row items-center">
            <Feather name="video" size={13} color={iconColor} />
            <Text className="ml-1.5 text-xs font-bold text-ink-soft dark:text-night-soft">
              {course.classCount} classes
            </Text>
          </View>
          <View className="flex-row items-center">
            <Feather name="users" size={13} color={iconColor} />
            <Text className="ml-1.5 text-xs font-bold text-ink-soft dark:text-night-soft">
              {seatsLeft} seats left
            </Text>
          </View>
        </View>
        <View className="mt-3 flex-row items-baseline">
          <Text className="text-lg font-extrabold text-mint dark:text-mint-light">
            {formatRupees(course.price)}
          </Text>
          {course.originalPrice != null && course.originalPrice > course.price && (
            <Text className="ml-2 text-sm text-ink-soft dark:text-night-soft line-through">
              {formatRupees(course.originalPrice)}
            </Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}
