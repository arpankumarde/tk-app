import React from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity
} from "react-native";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { EnrolledTest } from "../types";
import Placeholder from "@/constants/placeholder";
import { AccessEndsNote } from "@/components/AccessPlanPicker";
import { useNow } from "@/hooks/useNow";
import { isAccessEnded } from "@/types/accessPlans";
import { formatScore, calculateAverageScore } from "@/utils/scoreFormatter";

interface EnrolledTestCardProps {
  test: EnrolledTest;
}

const EnrolledTestCard = ({ test }: EnrolledTestCardProps) => {
  const now = useNow(60_000);
  const displayThumbnail =
    test.thumbnailUrl ||
    test.thumbnailImageUrl ||
    test.teacherAvatar ||
    Placeholder.TEST;
  const displayExamName = test.examName || test.category || "Mock Test";

  const formattedDate = test.enrolledAt
    ? new Date(test.enrolledAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

  const handlePress = () => {
    if (isAccessEnded(test.accessExpiresAt, now)) {
      // Ended access cannot open the papers; the test page offers a renewal.
      router.push({ pathname: "/tests/[slug]", params: { slug: test.slug } } as any);
    } else if (test.pdfUrl) {
      router.push(`/product/${test.slug}` as any);
    } else {
      router.push({ pathname: "/user/tests/[slug]", params: { slug: test.slug } });
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.8}
      className="bg-white dark:bg-night-raised p-4 rounded-3xl border border-line dark:border-night-line mb-3"
    >
      <View className="flex-row items-center mb-4">
        <View className="w-24 aspect-video rounded-2xl bg-primary-tint dark:bg-night-raised mr-4 overflow-hidden relative items-center justify-center">
          <Image
            source={{ uri: displayThumbnail }}
            className="w-full h-full"
            resizeMode="cover"
          />
        </View>

        <View className="flex-1">
          <View className="bg-mint-tint dark:bg-mint-night px-2 py-0.5 rounded-md self-start mb-1">
            <Text numberOfLines={1} className="text-mint dark:text-mint-light font-extrabold text-[10px]">
              {displayExamName}
            </Text>
          </View>
          <Text
            className="text-ink dark:text-white font-semibold text-[15px] leading-5"
            numberOfLines={2}
          >
            {test.title}
          </Text>
          {formattedDate && (
            <Text className="text-ink-soft dark:text-night-soft text-xs mt-1">
              Enrolled on {formattedDate}
            </Text>
          )}
          <AccessEndsNote
            expiresAt={test.accessExpiresAt}
            now={now}
            onRenew={() => router.push({ pathname: "/tests/[slug]", params: { slug: test.slug } } as any)}
          />
        </View>
        <Feather name="chevron-right" size={20} color="#A9B0C2" />
      </View>

      <View className="pt-1">
        <View className="h-1.5 bg-sand dark:bg-night rounded-full overflow-hidden mb-4">
          <View
            className="h-full bg-primary-deep"
            style={{ width: `${Math.min(test.progressPercentage || 0, 100)}%` }}
          />
        </View>

        <View className="flex-row justify-between">
          <View className="items-center flex-1">
            <Text className="text-ink dark:text-white font-semibold text-base">
              {test.totalItems || 0}
            </Text>
            <Text className="text-ink-soft dark:text-night-soft text-[11px] mt-0.5">
              Tests
            </Text>
          </View>
          <View className="w-px h-7 bg-line dark:bg-night-line" />
          <View className="items-center flex-1">
            <Text className="text-ink dark:text-white font-semibold text-base">
              {test.completedItems || 0}
            </Text>
            <Text className="text-ink-soft dark:text-night-soft text-[11px] mt-0.5">
              Completed
            </Text>
          </View>
          <View className="w-px h-7 bg-line dark:bg-night-line" />
          <View className="items-center flex-1">
            <Text className="text-ink dark:text-white font-semibold text-base">
              {formatScore(calculateAverageScore(test))}
            </Text>
            <Text className="text-ink-soft dark:text-night-soft text-[11px] mt-0.5">
              Avg score
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default EnrolledTestCard;
