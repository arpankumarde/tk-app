import Blob from "@/components/Blob";
import { KindChip, RatingInline, TeacherLine, Thumb } from "@/components/card/CardBits";
import FactStrip from "@/components/card/FactStrip";
import OfferPrice from "@/components/card/OfferPrice";
import { KindTint, tintColors } from "@/constants/theme";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Text, TouchableOpacity, View } from "react-native";

export type HomeContentKind = "course" | "test" | "note";

interface HomeContentItem {
  id: number;
  title: string;
  slug: string;
  price: number;
  discountPrice?: number | null;
  rating?: number | null;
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
}

const KIND_META: Record<
  HomeContentKind,
  { icon: FeatherIconName; label: string; href: (item: HomeContentItem) => string }
> = {
  course: { icon: "play-circle", label: "Course", href: (i) => `/course/${i.slug}` },
  test: { icon: "clipboard", label: "Test series", href: (i) => `/tests/${i.slug}` },
  note: { icon: "file-text", label: "Notes", href: (i) => `/product/${i.slug}` },
};

const HomeContentCard = ({ kind, item }: { kind: HomeContentKind; item: HomeContentItem }) => {
  const { colorScheme } = useColorScheme();
  const tint = tintColors(KindTint[kind], colorScheme);
  const meta = KIND_META[kind];
  const price =
    typeof item.discountPrice === "number" && item.discountPrice < item.price
      ? item.discountPrice
      : item.price;
  const exam = item.examName && item.examName !== "Unspecified" ? item.examName : meta.label;
  const learners = item.studentsEnrolled ?? item.totalPurchases ?? 0;
  const count =
    kind === "test"
      ? item.totalTests && { icon: "layers" as const, label: `${item.totalTests} tests` }
      : kind === "course"
        ? item.totalLessons && { icon: "play-circle" as const, label: `${item.totalLessons} lessons` }
        : item.pageCount && { icon: "file-text" as const, label: `${item.pageCount} pages` };

  return (
    <TouchableOpacity
      onPress={() => router.push(meta.href(item) as any)}
      activeOpacity={0.9}
      className="w-[188px] bg-white dark:bg-night-raised rounded-2xl p-2.5 border border-line dark:border-night-line"
    >
      {kind === "note" || !item.thumbnailUrl ? (
        <View
          className="aspect-video w-full rounded-lg items-center justify-center"
          style={{ backgroundColor: tint.bg }}
        >
          <Blob size={58} variant={item.id} color={tint.blob}>
            <Feather name={meta.icon} size={22} color={tint.fg} />
          </Blob>
        </View>
      ) : (
        <Thumb uri={item.thumbnailUrl} rounded="rounded-lg" />
      )}

      <View className="px-0.5 pt-2.5">
        <View className="flex-row mb-1.5">
          <KindChip label={exam} tint={KindTint[kind]} />
        </View>
        <Text
          numberOfLines={2}
          className="text-sm font-extrabold text-ink dark:text-white leading-[18px] h-9"
        >
          {item.title}
        </Text>
        <View className="mt-1.5">
          <TeacherLine name={item.teacherName} verified={item.teacherIsVerified} tint={KindTint[kind]} small />
        </View>
        <View className="mt-2 mb-2.5 flex-row items-center h-4">
          <RatingInline rating={item.rating} count={item.ratingsCount ?? item.reviewsCount} small />
          <View className={(item.ratingsCount ?? item.reviewsCount ?? 0) > 0 && Number(item.rating) > 0 ? "ml-2.5" : ""}>
            <FactStrip
              compact
              facts={[
                count || null,
                !count && learners > 0 && { icon: "users", label: learners.toLocaleString("en-IN") },
              ]}
            />
          </View>
        </View>
        <OfferPrice price={price} listPrice={item.price} size="sm" reserveBadge />
      </View>
    </TouchableOpacity>
  );
};

export default HomeContentCard;
