import Stars from "@/components/detail/Stars";
import { liveGet } from "@/utils/liveApi";
import { useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

export type TeacherReview = {
  id: number;
  rating: number;
  body: string;
  author: string;
  posted: string | null;
  /** What the student bought, e.g. "Test series". */
  kind: string;
  title: string;
};

export type TeacherReviewPage = { items: TeacherReview[]; total: number };

const formatPosted = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/** 4 and 5 star ratings across everything a teacher sells. */
export default function StudentReviews({
  teacherId,
  initial,
}: {
  teacherId: number;
  initial: TeacherReviewPage;
}) {
  const [extra, setExtra] = useState<TeacherReview[]>([]);
  const [offset, setOffset] = useState(initial.items.length);
  const [total, setTotal] = useState(initial.total);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  // Ratings added between two pages shift the next one, so a row can repeat.
  const items = [
    ...new Map([...initial.items, ...extra].map((r) => [r.id, r])).values(),
  ];

  const loadMore = async () => {
    if (loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const page = await liveGet<TeacherReviewPage>(
        `experts/reviews?teacherId=${teacherId}&offset=${offset}`,
      );
      setExtra((prev) => [...prev, ...page.items]);
      setTotal(page.items.length > 0 ? page.total : offset);
      setOffset(offset + page.items.length);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className="mx-5 mt-6">
      <Text className="text-xl font-extrabold text-ink dark:text-white">
        Student reviews
      </Text>
      <Text className="mb-4 mt-1 text-sm leading-5 text-ink-soft dark:text-night-soft">
        Showing 4- and 5-star ratings from students. Written reviews appear
        first.
      </Text>

      {items.map((review) => (
        <View
          key={review.id}
          className="mb-3 rounded-2xl border border-line bg-white p-4 dark:border-night-line dark:bg-night-raised"
        >
          <View className="flex-row items-center">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-tint dark:bg-primary-night">
              <Text className="text-base font-extrabold text-primary-deep dark:text-primary-light">
                {Array.from(review.author || "S")[0]?.toUpperCase()}
              </Text>
            </View>
            <View className="ml-3 flex-1">
              <Text
                numberOfLines={1}
                className="text-[15px] font-bold text-ink dark:text-white"
              >
                {review.author || "Student"}
              </Text>
              <View className="mt-0.5 flex-row items-center">
                <Stars rating={review.rating} size={12} />
                {review.posted ? (
                  <Text className="ml-2 text-xs text-ink-soft dark:text-night-soft">
                    {formatPosted(review.posted)}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
          {review.body ? (
            <Text className="mt-3 text-[15px] leading-6 text-ink dark:text-night-soft">
              {review.body}
            </Text>
          ) : null}
          <Text className="mt-3 text-xs leading-5 text-ink-soft dark:text-night-soft">
            <Text className="font-bold">{review.kind}</Text>
            {`  ${review.title}`}
          </Text>
        </View>
      ))}

      <Text className="mt-1 text-center text-sm text-ink-soft dark:text-night-soft">
        {items.length} of {total} ratings
      </Text>
      {failed ? (
        <Text className="mt-2 text-center text-sm font-semibold text-red-700 dark:text-red-300">
          Reviews could not be loaded.
        </Text>
      ) : null}
      {offset < total ? (
        <TouchableOpacity
          onPress={loadMore}
          disabled={loading}
          activeOpacity={0.85}
          className="mt-3 h-12 items-center justify-center rounded-xl border border-line bg-white dark:border-night-line dark:bg-night-raised"
        >
          {loading ? (
            <ActivityIndicator color="#3A9590" />
          ) : (
            <Text className="font-bold text-primary-deep dark:text-primary-light">
              {failed ? "Try again" : "Show more reviews"}
            </Text>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
