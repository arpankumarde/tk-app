import Stars, { STAR_COLOR } from "@/components/detail/Stars";
import { formatPostDate } from "@/components/teacher/PostList";
import { useSocialAction } from "@/components/teacher/useSocialAction";
import type { OrgReview, OrgReviewsPage } from "@/types/organisation";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { fetchOrgReviews } from "./api";
import OrgReviewSheet from "./OrgReviewSheet";

type Props = {
  organizationId: string;
  orgName: string;
  returnTo: string;
  onSubmitted: () => void;
};

const ReviewRow = ({ review }: { review: OrgReview }) => (
  <View className="rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4 mb-3">
    <View className="flex-row items-center">
      <View className="w-9 h-9 rounded-full bg-sand dark:bg-night-line items-center justify-center">
        <Feather name="user" size={16} color="#7C8396" />
      </View>
      <View className="ml-3 flex-1">
        <Text className="font-bold text-ink dark:text-white">
          {review.isMine ? "Your review" : "Student"}
        </Text>
        <View className="flex-row items-center mt-0.5">
          <Stars rating={review.rating} size={12} />
          <Text className="text-xs text-ink-soft dark:text-night-soft ml-2">
            {formatPostDate(review.createdAt)}
          </Text>
        </View>
      </View>
    </View>
    {review.reviewText ? (
      <Text className="text-[15px] leading-6 text-ink dark:text-night-soft mt-3">
        {review.reviewText}
      </Text>
    ) : null}
  </View>
);

const OrgReviews = ({ organizationId, orgName, returnTo, onSubmitted }: Props) => {
  const { colorScheme } = useColorScheme();
  const { token, requireToken } = useSocialAction(returnTo);
  const [first, setFirst] = useState<OrgReviewsPage | null>(null);
  const [more, setMore] = useState<OrgReview[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetKey, setSheetKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchOrgReviews(organizationId, 1, token)
      .then((res) => {
        if (cancelled) return;
        setFirst(res);
        setMore([]);
        setPage(1);
        setHasMore(res.hasMore);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId, token, reloadKey]);

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchOrgReviews(organizationId, page + 1, token);
      setMore((m) => [...m, ...res.reviews]);
      setPage(page + 1);
      setHasMore(res.hasMore);
    } catch {
      setHasMore(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const openSheet = () => {
    if (!requireToken()) return;
    setSheetKey((k) => k + 1);
    setSheetOpen(true);
  };

  if (!first) {
    return (
      <View className="py-12 items-center">
        {failed ? (
          <TouchableOpacity onPress={() => setReloadKey((k) => k + 1)}>
            <Text className="font-bold text-primary-deep dark:text-primary-light">
              Could not load reviews. Tap to retry.
            </Text>
          </TouchableOpacity>
        ) : (
          <ActivityIndicator color="#3A9590" />
        )}
      </View>
    );
  }

  const reviews = [...first.reviews, ...more];
  const mine = first.myReview;
  const total = first.totalCount;
  const accent = colorScheme === "dark" ? "#86D0CA" : "#1F5C63";

  return (
    <View>
      {total > 0 && first.averageRating !== null ? (
        <View className="rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4 mb-4 flex-row items-center">
          <View className="items-center pr-4 mr-4 border-r border-line dark:border-night-line">
            <Text className="text-4xl font-extrabold text-ink dark:text-white">
              {first.averageRating.toFixed(1)}
            </Text>
            <Stars rating={first.averageRating} size={13} />
            <Text className="text-xs text-ink-soft dark:text-night-soft mt-1">
              {total} {total === 1 ? "review" : "reviews"}
            </Text>
          </View>
          <View className="flex-1">
            {first.distribution.map(({ stars, count }) => (
              <View key={stars} className="flex-row items-center mb-1">
                <Text className="w-3 text-xs font-bold text-ink-soft dark:text-night-soft">{stars}</Text>
                <View className="flex-1 h-2 rounded-full bg-sand dark:bg-night mx-2 overflow-hidden">
                  <View
                    className="h-2 rounded-full"
                    style={{
                      width: `${total > 0 ? (count / total) * 100 : 0}%`,
                      backgroundColor: colorScheme === "dark" ? STAR_COLOR.dark : STAR_COLOR.light,
                    }}
                  />
                </View>
                <Text className="w-6 text-right text-xs text-ink-soft dark:text-night-soft">{count}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View className="rounded-2xl border border-line dark:border-night-line bg-sand dark:bg-night-raised p-5 mb-4 items-center">
          <Feather name="message-square" size={22} color="#3A9590" />
          <Text className="text-base font-bold text-ink dark:text-white mt-2">No reviews yet</Text>
          <Text className="text-sm text-ink-soft dark:text-night-soft text-center mt-1">
            Be the first to share your experience.
          </Text>
        </View>
      )}

      <TouchableOpacity
        onPress={openSheet}
        activeOpacity={0.85}
        className="h-12 rounded-xl bg-primary-tint dark:bg-primary-night flex-row items-center justify-center mb-4"
      >
        <Feather name="edit-3" size={16} color={accent} />
        <Text className="ml-2 text-[15px] font-bold text-primary-deep dark:text-primary-light">
          {!token ? "Log in to write a review" : mine ? "Edit your review" : "Write a review"}
        </Text>
      </TouchableOpacity>

      {reviews.map((r) => (
        <ReviewRow key={r.id} review={r} />
      ))}

      {hasMore ? (
        <TouchableOpacity
          onPress={loadMore}
          disabled={loadingMore}
          className="h-11 rounded-xl border border-line dark:border-night-line items-center justify-center"
        >
          {loadingMore ? (
            <ActivityIndicator color="#3A9590" />
          ) : (
            <Text className="text-sm font-bold text-ink dark:text-white">Show more reviews</Text>
          )}
        </TouchableOpacity>
      ) : null}

      <OrgReviewSheet
        key={sheetKey}
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        organizationId={organizationId}
        orgName={orgName}
        initialRating={mine?.rating}
        initialText={mine?.reviewText}
        onSubmitted={() => {
          setReloadKey((k) => k + 1);
          onSubmitted();
        }}
      />
    </View>
  );
};

export default OrgReviews;
