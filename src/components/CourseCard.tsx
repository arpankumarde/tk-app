import { GoButton, KindChip, RatingInline, TeacherLine, Thumb } from "@/components/card/CardBits";
import FactStrip from "@/components/card/FactStrip";
import OfferPrice from "@/components/card/OfferPrice";
import ContentCover from "@/components/card/ContentCover";
import { router } from "expo-router";
import { memo } from "react";
import { Text, TouchableOpacity, View } from "react-native";

interface CourseCardProps {
  course: {
    id: number;
    title: string;
    slug: string;
    price: number;
    discountPrice?: number | null;
    thumbnailUrl: string | null;
    thumbnailImageUrl?: string | null;
    teacherName: string;
    teacherAvatarUrl?: string | null;
    teacherIsVerified?: boolean;
    rating?: number | null;
    avgRating?: number | null;
    ratingsCount?: number;
    views?: number;
    examName?: string | null;
    level?: string | null;
    language?: string | null;
    enrollmentCount?: number | null;
  };
  hideTeacher?: boolean;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const CourseCard = ({ course, hideTeacher = false }: CourseCardProps) => {
  const price =
    typeof course.discountPrice === "number" && course.discountPrice < course.price
      ? course.discountPrice
      : course.price;
  const enrolled = course.enrollmentCount ?? 0;
  const thumb = course.thumbnailImageUrl || course.thumbnailUrl;

  return (
    <TouchableOpacity
      onPress={() => router.push(`/(main)/course/${course.slug}` as any)}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-2xl mb-5 p-3 border border-line dark:border-night-line"
    >
      {thumb ? (
        <Thumb uri={thumb} />
      ) : (
        <ContentCover seed={course.id} kind="course" title={course.title} label={course.examName || "Video course"} />
      )}

      <View className="px-1 pt-3">
        {thumb ? (
          <>
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center flex-1 mr-3">
                <KindChip label={course.examName || "Video course"} tint="course" />
              </View>
              <RatingInline rating={course.avgRating ?? course.rating} count={course.ratingsCount} />
            </View>

            <Text numberOfLines={2} className="text-[17px] leading-6 font-extrabold text-ink dark:text-white">
              {course.title}
            </Text>
          </>
        ) : (
          <View className="flex-row justify-end">
            <RatingInline rating={course.avgRating ?? course.rating} count={course.ratingsCount} />
          </View>
        )}

        {hideTeacher ? null : (
          <View className="mt-2">
            <TeacherLine
              name={course.teacherName}
              avatarUrl={course.teacherAvatarUrl}
              verified={course.teacherIsVerified}
              tint="course"
            />
          </View>
        )}

        <View className="mt-3">
          <FactStrip
            facts={[
              !!course.level && { icon: "bar-chart-2", label: cap(course.level) },
              !!course.language && { icon: "globe", label: course.language },
              enrolled > 0 && { icon: "users", label: `${enrolled.toLocaleString("en-IN")} enrolled` },
            ]}
          />
        </View>

        <View className="flex-row items-end justify-between mt-3 pt-3 border-t border-line dark:border-night-line">
          <OfferPrice price={price} listPrice={course.price} />
          <GoButton />
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(CourseCard);
