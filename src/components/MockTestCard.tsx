import Placeholder from "@/constants/placeholder";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router } from "expo-router";
import { memo } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";

interface MockTestCardProps {
  test: {
    id: number;
    title: string;
    slug: string;
    price: number;
    discountPrice?: number | null;
    thumbnailUrl: string | null;
    creatorName?: string;
    teacherName?: string;
    teacherAvatarUrl?: string | null;
    teacherIsVerified?: boolean;
    rating?: number | string | null;
    reviewsCount?: number;
    views?: number;
    totalTests?: number | null;
    freeTestsCount?: number | null;
    studentsEnrolled?: number | null;
  };
}

const formatInr = (amount: number) => amount.toLocaleString("en-IN");

const MockTestCard = ({ test }: MockTestCardProps) => {
  const displayImage = test.thumbnailUrl || Placeholder.TEST;
  const actualPrice =
    typeof test.discountPrice === "number" ? test.discountPrice : test.price;
  const isFree = actualPrice === 0;
  const hasDiscount =
    typeof test.discountPrice === "number" && test.discountPrice < test.price;
  const discountPercent =
    hasDiscount && test.price > 0
      ? Math.round(((test.price - actualPrice) / test.price) * 100)
      : null;
  const rating = test.rating == null ? 0 : Number(test.rating);
  const hasRatings = rating > 0 && (test.reviewsCount ?? 0) > 0;
  const facts = [
    test.totalTests ? `${test.totalTests} ${test.totalTests === 1 ? "test" : "tests"}` : null,
    test.freeTestsCount ? `${test.freeTestsCount} free` : null,
    test.studentsEnrolled ? `${test.studentsEnrolled.toLocaleString("en-IN")} enrolled` : null,
  ].filter(Boolean);
  const displayAuthor =
    test.teacherName || test.creatorName || "Testkart Expert";
  const teacherInitials =
    displayAuthor
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "TE";

  const handlePress = () => {
    router.push(`/(main)/tests/${test.slug}` as any);
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-xl overflow-hidden mx-4 mb-8 border border-line dark:border-night-line"
    >
      {/* Post Header: teacher avatar + name */}
      <View className="flex-row items-center px-5 pt-4 pb-3">
        <View className="w-9 h-9 rounded-full bg-mint-tint dark:bg-mint-night items-center justify-center overflow-hidden mr-3">
          {test.teacherAvatarUrl ? (
            <Image
              source={{ uri: test.teacherAvatarUrl }}
              className="w-full h-full"
            />
          ) : (
            <Text className="text-mint dark:text-mint-light text-xs font-extrabold">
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
          {test.teacherIsVerified && (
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
        {test.title}
      </Text>

      {/* Thumbnail */}
      <View className="aspect-video relative bg-sand dark:bg-night">
        <Image
          source={{ uri: displayImage }}
          className="w-full h-full"
          resizeMode="cover"
        />

        {discountPercent !== null && (
          <View className="absolute top-3 right-3 px-3 py-1.5 bg-mint rounded-md shadow-sm">
            <Text className="text-white text-[10px] font-extrabold">
              {discountPercent}% OFF
            </Text>
          </View>
        )}
      </View>

      <View className="px-5 pt-3 pb-4">
        {facts.length > 0 && (
          <Text className="text-xs text-ink-soft dark:text-night-soft mb-2" numberOfLines={1}>
            {facts.join(" · ")}
          </Text>
        )}
        <View className="flex-row items-center justify-between">
          {hasRatings ? (
            <View className="flex-row items-center">
              <Feather name="star" size={13} color="#B86E00" />
              <Text className="ml-1 text-ink dark:text-white text-sm font-extrabold">
                {rating.toFixed(1)}
              </Text>
              <Text className="ml-1 text-ink-soft dark:text-night-soft text-xs">
                ({test.reviewsCount} {test.reviewsCount === 1 ? "review" : "reviews"})
              </Text>
            </View>
          ) : (
            <Text className="text-xs text-ink-soft dark:text-night-soft">New</Text>
          )}
          <View className="flex-row items-baseline">
            {hasDiscount && (
              <Text className="mr-2 text-xs text-ink-soft dark:text-night-soft line-through">
                ₹{formatInr(test.price)}
              </Text>
            )}
            <Text className="text-ink dark:text-white text-lg font-extrabold">
              {isFree ? "Free" : `₹${formatInr(actualPrice)}`}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(MockTestCard);
