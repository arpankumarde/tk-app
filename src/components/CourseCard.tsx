import { memo } from "react";
import { View, Text, Image, TouchableOpacity } from "react-native";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router } from "expo-router";
import Placeholder from "@/constants/placeholder";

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
  };
}

const formatInr = (amount: number) => amount.toLocaleString("en-IN");

const CourseCard = ({ course }: CourseCardProps) => {
  const displayImage =
    course.thumbnailImageUrl || course.thumbnailUrl || Placeholder.COURSE;
  const actualPrice =
    typeof course.discountPrice === "number"
      ? course.discountPrice
      : course.price;
  const isFree = actualPrice === 0;
  const hasRatings = (course.ratingsCount ?? 0) > 0;
  const displayRating = course.avgRating ?? course.rating;
  const ratingDisplay =
    typeof displayRating === "number"
      ? Number.isInteger(displayRating)
        ? String(displayRating)
        : displayRating.toFixed(1)
      : null;
  const displayAuthor = course.teacherName || "Testkart Expert";
  const teacherInitials =
    displayAuthor
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "TE";

  const handlePress = () => {
    router.push(`/(main)/course/${course.slug}` as any);
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-xl overflow-hidden mb-6 border border-line dark:border-night-line"
    >
      {/* Post Header: teacher avatar + name */}
      <View className="flex-row items-center px-5 pt-4 pb-3">
        <View className="w-9 h-9 rounded-full bg-lavender-tint dark:bg-lavender-night items-center justify-center overflow-hidden mr-3">
          {course.teacherAvatarUrl ? (
            <Image
              source={{ uri: course.teacherAvatarUrl }}
              className="w-full h-full"
            />
          ) : (
            <Text className="text-lavender dark:text-lavender-light text-xs font-extrabold">
              {teacherInitials}
            </Text>
          )}
        </View>
        <View className="flex-row items-center flex-1">
          <Text
            className="text-ink dark:text-white font-bold text-sm"
            numberOfLines={1}
          >
            {displayAuthor}
          </Text>
          {course.teacherIsVerified && (
            <MaterialIcons
              name="verified"
              size={14}
              color="#22C55E"
              style={{ marginLeft: 4 }}
            />
          )}
        </View>
      </View>

      {/* Title */}
      <Text
        className="text-lg font-extrabold text-ink dark:text-white px-5 mb-3 leading-6"
        numberOfLines={2}
      >
        {course.title}
      </Text>

      {/* Thumbnail */}
      <View className="aspect-video relative bg-sand dark:bg-night">
        <Image
          source={{ uri: displayImage }}
          className="w-full h-full"
          resizeMode="cover"
        />
      </View>

      {/* Footer: views / rating (left) — price (right) */}
      <View className="flex-row items-center justify-between px-5 py-4">
        <View className="flex-row items-center">
          {hasRatings && (
            <View className="flex-row items-center">
              <Feather name="star" size={13} color="#B86E00" />
              <Text className="ml-1 text-ink dark:text-white text-sm font-extrabold">
                {ratingDisplay}
              </Text>
              <Text className="ml-1 text-ink-soft dark:text-night-soft text-xs">
                ({course.ratingsCount})
              </Text>
            </View>
          )}
        </View>

        <View className="flex-row items-baseline">
          {actualPrice < course.price && (
            <Text className="mr-2 text-xs text-ink-soft dark:text-night-soft line-through">
              ₹{formatInr(course.price)}
            </Text>
          )}
          <Text className="text-ink dark:text-white text-lg font-extrabold">
            {isFree ? "Free" : `₹${formatInr(actualPrice)}`}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(CourseCard);
