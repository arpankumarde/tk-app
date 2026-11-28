import { GoButton, KindChip, RatingInline, TeacherLine, Thumb } from "@/components/card/CardBits";
import FactStrip from "@/components/card/FactStrip";
import OfferPrice from "@/components/card/OfferPrice";
import ContentCover from "@/components/card/ContentCover";
import { router } from "expo-router";
import { memo } from "react";
import { Text, TouchableOpacity, View } from "react-native";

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
    examName?: string | null;
    language?: string | null;
  };
  hideTeacher?: boolean;
}

const MockTestCard = ({ test, hideTeacher = false }: MockTestCardProps) => {
  const price =
    typeof test.discountPrice === "number" && test.discountPrice < test.price
      ? test.discountPrice
      : test.price;
  const total = test.totalTests ?? 0;
  const free = test.freeTestsCount ?? 0;
  const joined = test.studentsEnrolled ?? 0;
  const exam = test.examName && test.examName !== "Unspecified" ? test.examName : "Test series";

  const meta = (
    <View className="flex-row items-center justify-between mb-2">
      <View className="flex-row items-center flex-1 mr-3">
        <KindChip label={exam} tint="test" />
        {test.language ? (
          <Text numberOfLines={1} className="ml-2 text-xs text-ink-soft dark:text-night-soft flex-shrink">
            {test.language}
          </Text>
        ) : null}
      </View>
      <RatingInline rating={test.rating} count={test.reviewsCount} />
    </View>
  );
  const title = (
    <Text numberOfLines={3} className="text-[17px] leading-6 font-extrabold text-ink dark:text-white">
      {test.title}
    </Text>
  );
  const teacher = hideTeacher ? null : (
    <View className="mt-2">
      <TeacherLine
        name={test.teacherName || test.creatorName}
        avatarUrl={test.teacherAvatarUrl}
        verified={test.teacherIsVerified}
        tint="test"
      />
    </View>
  );

  return (
    <TouchableOpacity
      onPress={() => router.push(`/(main)/tests/${test.slug}` as any)}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-2xl mx-4 mb-5 p-3 border border-line dark:border-night-line"
    >
      {test.thumbnailUrl ? (
        <>
          <Thumb uri={test.thumbnailUrl} />
          <View className="px-1 pt-3">
            {meta}
            {title}
            {teacher}
          </View>
        </>
      ) : (
        <>
          <ContentCover seed={test.id} kind="test" title={test.title} label={exam} />
          <View className="px-1 flex-row items-center justify-between">
            <View className="flex-1 mr-3">{teacher}</View>
            <View className="mt-2">
              <RatingInline rating={test.rating} count={test.reviewsCount} />
            </View>
          </View>
        </>
      )}

      <View className="px-1">
        <View className="mt-3">
          <FactStrip
            facts={[
              total > 0 && { icon: "layers", label: `${total} ${total === 1 ? "test" : "tests"}` },
              free > 0 && { icon: "unlock", label: `${free} free`, highlight: true },
              joined > 0 && { icon: "users", label: `${joined.toLocaleString("en-IN")} joined` },
            ]}
          />
        </View>

        <View className="flex-row items-end justify-between mt-3 pt-3 border-t border-line dark:border-night-line">
          <OfferPrice price={price} listPrice={test.price} />
          <GoButton />
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(MockTestCard);
