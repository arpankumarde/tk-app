import { KindChip, RatingInline, TeacherLine, Thumb } from "@/components/card/CardBits";
import FactStrip from "@/components/card/FactStrip";
import ContentCover from "@/components/card/ContentCover";
import OfferPrice from "@/components/card/OfferPrice";
import { KindTint } from "@/constants/theme";
import { effectivePricing } from "@/utils/searchPricing";
import { router } from "expo-router";
import { Text, TouchableOpacity, View } from "react-native";

export type HomeContentKind = "course" | "test" | "note";

interface HomeContentItem {
  id: number;
  title: string;
  slug: string;
  price: number;
  discountPrice?: number | null;
  rating?: number | string | null;
  ratingsCount?: number;
  reviewsCount?: number;
  thumbnailUrl?: string | null;
  teacherName?: string;
  teacherIsVerified?: boolean;
  examName?: string | null;
  totalTests?: number | null;
  totalLessons?: number | null;
  pageCount?: number | null;
  studentsEnrolled?: number | null;
  totalPurchases?: number | null;
  couponOffer?: { finalPrice: number; originalPrice: number } | null;
}

const KIND_META: Record<
  HomeContentKind,
  { label: string; href: (item: HomeContentItem) => string }
> = {
  course: { label: "Course", href: (i) => `/course/${i.slug}` },
  test: { label: "Test series", href: (i) => `/tests/${i.slug}` },
  note: { label: "Notes", href: (i) => `/product/${i.slug}` },
};

const HomeContentCard = ({
  kind,
  item,
  fill = false,
}: {
  kind: HomeContentKind;
  item: HomeContentItem;
  /** Fill a grid cell instead of the rail's fixed width. */
  fill?: boolean;
}) => {
  const meta = KIND_META[kind];
  const { price, listPrice } = effectivePricing(item);
  const cover = kind === "note" || !item.thumbnailUrl;
  const exam = item.examName && item.examName !== "Unspecified" ? item.examName : meta.label;
  const learners = item.studentsEnrolled ?? item.totalPurchases ?? 0;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const rated = (item.ratingsCount ?? item.reviewsCount ?? 0) > 0 && Number(item.rating) > 0;
  const proof = learners >= 10 && { icon: "users" as const, label: `${learners.toLocaleString("en-IN")} ${kind === "note" ? "bought" : "joined"}`, highlight: true };
  const count =
    kind === "test"
      ? item.totalTests && { icon: "layers" as const, label: plural(item.totalTests, "test", "tests") }
      : kind === "course"
        ? item.totalLessons && { icon: "play-circle" as const, label: plural(item.totalLessons, "lesson", "lessons") }
        : item.pageCount && { icon: "file-text" as const, label: plural(item.pageCount, "page", "pages") };

  return (
    <TouchableOpacity
      onPress={() => router.push(meta.href(item) as any)}
      activeOpacity={0.9}
      className={`${fill ? "flex-1" : "w-[188px]"} bg-white dark:bg-night-raised rounded-2xl p-2.5 border border-line dark:border-night-line`}
    >
      {cover ? (
        <ContentCover size={fill ? "grid" : "rail"} seed={item.id} kind={kind} title={item.title} label={exam} />
      ) : (
        <Thumb uri={item.thumbnailUrl!} rounded="rounded-lg" />
      )}

      <View className={`px-0.5 pt-2.5 ${fill ? "flex-1" : ""}`}>
        {cover ? null : (
          <>
            <View className="flex-row mb-1.5">
              <KindChip label={exam} tint={KindTint[kind]} />
            </View>
            <Text
              numberOfLines={2}
              className="text-sm font-extrabold text-ink dark:text-white leading-[18px] h-9"
            >
              {item.title}
            </Text>
          </>
        )}
        <View className={cover ? "" : "mt-1.5"}>
          <TeacherLine name={item.teacherName} verified={item.teacherIsVerified} tint={KindTint[kind]} small />
        </View>
        <View className="mt-2 mb-2.5 flex-row items-center h-4">
          <RatingInline rating={item.rating} count={item.ratingsCount ?? item.reviewsCount} small />
          <View className={rated ? "ml-2.5" : ""}>
            <FactStrip
              compact
              facts={[
                rated && proof ? proof : count || null,
                !rated && proof,
                !count && !proof && learners > 0 && { icon: "users", label: learners.toLocaleString("en-IN") },
              ]}
            />
          </View>
        </View>
        {fill ? <View className="flex-1" /> : null}
        <OfferPrice price={price} listPrice={listPrice} size="sm" reserveBadge />
      </View>
    </TouchableOpacity>
  );
};

export default HomeContentCard;
