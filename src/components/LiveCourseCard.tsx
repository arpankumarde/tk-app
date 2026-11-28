import { GoButton, KindChip, TeacherLine, Thumb } from "@/components/card/CardBits";
import FactStrip from "@/components/card/FactStrip";
import OfferPrice from "@/components/card/OfferPrice";
import ContentCover from "@/components/card/ContentCover";
import type { LiveCourseSummary } from "@/types/live";
import { formatDay } from "@/utils/liveApi";
import { router } from "expo-router";
import { Text, TouchableOpacity, View } from "react-native";

// A live course: a batch of scheduled group classes with one teacher.
export default function LiveCourseCard({
  course,
}: {
  course: LiveCourseSummary;
}) {
  const seatsLeft = Math.max(0, course.seatLimit - course.enrolledCount);

  return (
    <TouchableOpacity
      onPress={() => router.push(`/live-courses/${course.slug}` as any)}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-2xl p-3 border border-line dark:border-night-line"
    >
      {course.thumbnailUrl ? (
        <Thumb uri={course.thumbnailUrl} />
      ) : (
        <ContentCover seed={course.id} kind="live" title={course.title} label={course.examName || "Live course"} />
      )}
      <View className="px-1 pt-3">
        {course.thumbnailUrl ? (
          <>
            <View className="flex-row items-center mb-2">
              <KindChip label="Live course" tint="live" />
              {course.examName ? (
                <Text numberOfLines={1} className="ml-2 text-xs text-ink-soft dark:text-night-soft flex-shrink">
                  {course.examName}
                </Text>
              ) : null}
            </View>
            <Text numberOfLines={2} className="text-[17px] leading-6 font-extrabold text-ink dark:text-white">
              {course.title}
            </Text>
          </>
        ) : null}
        <View className={course.thumbnailUrl ? "mt-2" : ""}>
          <TeacherLine name={course.teacher.name} avatarUrl={course.teacher.avatarUrl} tint="live" />
        </View>
        <View className="mt-3">
          <FactStrip
            facts={[
              !!course.startsOn && { icon: "calendar", label: `Starts ${formatDay(course.startsOn)}` },
              { icon: "video", label: `${course.classCount} classes` },
              {
                icon: "users",
                label: seatsLeft > 0 ? `${seatsLeft} seats left` : "Full",
                highlight: seatsLeft > 0 && seatsLeft <= 10,
              },
            ]}
          />
        </View>
        <View className="flex-row items-end justify-between mt-3 pt-3 border-t border-line dark:border-night-line">
          <OfferPrice price={course.price} listPrice={course.originalPrice} />
          <GoButton />
        </View>
      </View>
    </TouchableOpacity>
  );
}
