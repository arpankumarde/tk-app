import DetailSection from "@/components/detail/DetailSection";
import ReviewSheet, { type ReviewTarget } from "@/components/detail/ReviewSheet";
import Stars, { STAR_COLOR } from "@/components/detail/Stars";
import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";

export type ReviewItem = {
  id: number;
  rating: number;
  reviewText: string | null;
  reviewerName: string | null;
  reviewerAvatarUrl?: string | null;
  createdAt: string | null;
  teacherReply?: string | null;
  userId?: number | null;
  /** Which part of the item the review is about, e.g. a test inside a series. */
  context?: string | null;
};

type Props = {
  reviews: ReviewItem[];
  rating: number | null;
  total: number;
  target: ReviewTarget;
  itemTitle: string;
  teacherName?: string | null;
  canReview: boolean;
  /** Shown to signed-in students who cannot review yet. */
  eligibilityHint: string;
  onSubmitted: () => void;
};

const PAGE = 3;

const formatDate = (value: string | null) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${d.getFullYear()}`;
};

const ReviewCard = ({
  review,
  teacherName,
}: {
  review: ReviewItem;
  teacherName?: string | null;
}) => {
  const [open, setOpen] = useState(false);
  const name = review.reviewerName?.trim() || "Student";
  const text = review.reviewText?.trim() ?? "";
  const long = text.length > 220;

  return (
    <View className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4 mb-3">
      <View className="flex-row items-center">
        {review.reviewerAvatarUrl && !review.reviewerAvatarUrl.includes("/svg") ? (
          <Image
            source={{ uri: review.reviewerAvatarUrl }}
            className="w-10 h-10 rounded-full bg-sand"
          />
        ) : (
          <View className="w-10 h-10 rounded-full bg-primary-tint dark:bg-primary-night items-center justify-center">
            <Text className="text-base font-extrabold text-primary-deep dark:text-primary-light">
              {name.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View className="ml-3 flex-1">
          <Text numberOfLines={1} className="text-[15px] font-bold text-ink dark:text-white">
            {name}
          </Text>
          <View className="flex-row items-center mt-0.5">
            <Stars rating={review.rating} size={12} />
            {review.createdAt ? (
              <Text className="text-xs text-ink-soft dark:text-night-soft ml-2">
                {formatDate(review.createdAt)}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      {review.context ? (
        <Text className="text-xs text-ink-soft dark:text-night-soft mt-3">
          On: <Text className="font-bold">{review.context}</Text>
        </Text>
      ) : null}

      {text ? (
        <TouchableOpacity activeOpacity={0.8} disabled={!long} onPress={() => setOpen((v) => !v)}>
          <Text
            numberOfLines={open ? undefined : 5}
            className="text-[15px] leading-6 text-ink dark:text-night-soft mt-3"
          >
            {text}
          </Text>
          {long && (
            <Text className="text-sm font-bold text-primary-deep dark:text-primary-light mt-1">
              {open ? "Show less" : "Read more"}
            </Text>
          )}
        </TouchableOpacity>
      ) : null}

      {review.teacherReply?.trim() ? (
        <View className="mt-3 rounded-xl bg-sand dark:bg-night px-3 py-3">
          <View className="flex-row items-center mb-1">
            <Feather name="corner-down-right" size={13} color="#3A9590" />
            <Text className="ml-1.5 text-xs font-extrabold text-ink dark:text-white">
              Reply from {teacherName || "the educator"}
            </Text>
          </View>
          <Text className="text-sm leading-5 text-ink-soft dark:text-night-soft">
            {review.teacherReply.trim()}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const ReviewsSection = ({
  reviews,
  rating,
  total,
  target,
  itemTitle,
  teacherName,
  canReview,
  eligibilityHint,
  onSubmitted,
}: Props) => {
  const { user } = useAuth();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const [shown, setShown] = useState(PAGE);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetKey, setSheetKey] = useState(0);

  const count = Math.max(total, reviews.length);
  const average =
    rating ??
    (reviews.length
      ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
      : null);
  const mine = user ? reviews.find((r) => r.userId === user.id) : undefined;
  const withText = [...reviews].sort(
    (a, b) => Number(!!b.reviewText?.trim()) - Number(!!a.reviewText?.trim()),
  );
  const distribution =
    reviews.length > 0 && reviews.length >= count
      ? [5, 4, 3, 2, 1].map((star) => ({
          star,
          n: reviews.filter((r) => Math.round(r.rating) === star).length,
        }))
      : null;

  const openSheet = () => {
    setSheetKey((k) => k + 1);
    setSheetOpen(true);
  };

  return (
    <DetailSection
      title="Student reviews"
      subtitle={
        count > 0
          ? "From students who enrolled or bought it"
          : undefined
      }
    >
      {count > 0 && average !== null ? (
        <View className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4 mb-4 flex-row items-center">
          <View className="items-center pr-4 mr-4 border-r border-line dark:border-night-line">
            <Text className="text-4xl font-extrabold text-ink dark:text-white">
              {average.toFixed(1)}
            </Text>
            <Stars rating={average} size={13} />
            <Text className="text-xs text-ink-soft dark:text-night-soft mt-1">
              {count} {count === 1 ? "review" : "reviews"}
            </Text>
          </View>
          <View className="flex-1">
            {distribution ? (
              distribution.map(({ star, n }) => (
                <View key={star} className="flex-row items-center mb-1">
                  <Text className="w-3 text-xs font-bold text-ink-soft dark:text-night-soft">
                    {star}
                  </Text>
                  <View className="flex-1 h-2 rounded-full bg-sand dark:bg-night mx-2 overflow-hidden">
                    <View
                      className="h-2 rounded-full"
                      style={{
                        width: `${(n / reviews.length) * 100}%`,
                        backgroundColor:
                          colorScheme === "dark" ? STAR_COLOR.dark : STAR_COLOR.light,
                      }}
                    />
                  </View>
                  <Text className="w-5 text-right text-xs text-ink-soft dark:text-night-soft">
                    {n}
                  </Text>
                </View>
              ))
            ) : (
              <Text className="text-sm leading-5 text-ink-soft dark:text-night-soft">
                Average rating from {count} verified{" "}
                {count === 1 ? "student" : "students"}.
              </Text>
            )}
          </View>
        </View>
      ) : (
        <View className="rounded-2xl border border-line dark:border-night-line bg-sand dark:bg-night-raised p-5 mb-4 items-center">
          <Feather name="message-square" size={22} color="#3A9590" />
          <Text className="text-base font-bold text-ink dark:text-white mt-2">
            No reviews yet
          </Text>
          <Text className="text-sm text-ink-soft dark:text-night-soft text-center mt-1">
            {canReview
              ? "You have access. Be the first to share how it went."
              : "Reviews appear here once students who enrolled share their experience."}
          </Text>
        </View>
      )}

      {withText.slice(0, shown).map((r) => (
        <ReviewCard key={r.id} review={r} teacherName={teacherName} />
      ))}

      {withText.length > shown && (
        <TouchableOpacity
          onPress={() => setShown((s) => s + 5)}
          className="h-11 rounded-xl border border-line dark:border-night-line items-center justify-center mb-3"
        >
          <Text className="text-sm font-bold text-ink dark:text-white">
            Show more reviews ({withText.length - shown})
          </Text>
        </TouchableOpacity>
      )}

      {canReview ? (
        <TouchableOpacity
          onPress={openSheet}
          className="h-12 rounded-xl bg-primary-tint dark:bg-primary-night flex-row items-center justify-center"
        >
          <Feather name="edit-3" size={16} color={colorScheme === "dark" ? "#86D0CA" : "#1F5C63"} />
          <Text className="ml-2 text-[15px] font-bold text-primary-deep dark:text-primary-light">
            {mine ? "Edit your review" : "Write a review"}
          </Text>
        </TouchableOpacity>
      ) : user ? (
        <Text className="text-xs text-ink-soft dark:text-night-soft text-center">
          {eligibilityHint}
        </Text>
      ) : (
        <TouchableOpacity onPress={() => router.push("/login")} className="items-center py-1">
          <Text className="text-xs text-ink-soft dark:text-night-soft text-center">
            {eligibilityHint}{" "}
            <Text className="font-bold text-primary-deep dark:text-primary-light">Log in</Text>
          </Text>
        </TouchableOpacity>
      )}

      <ReviewSheet
        key={sheetKey}
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        target={target}
        itemTitle={itemTitle}
        initialRating={mine?.rating}
        initialText={mine?.reviewText}
        onSubmitted={onSubmitted}
      />
    </DetailSection>
  );
};

export default ReviewsSection;
