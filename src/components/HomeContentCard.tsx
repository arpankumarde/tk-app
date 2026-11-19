import Blob from "@/components/Blob";
import Placeholder from "@/constants/placeholder";
import { KindTint, tintColors } from "@/constants/theme";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Image, Text, TouchableOpacity, View } from "react-native";

export type HomeContentKind = "course" | "test" | "note";

interface HomeContentItem {
  id: number;
  title: string;
  slug: string;
  price: number;
  discountPrice?: number | null;
  rating?: number | null;
  ratingsCount?: number;
  thumbnailUrl?: string | null;
  teacherName?: string;
  teacherIsVerified?: boolean;
  examName?: string | null;
}

const KIND_META: Record<
  HomeContentKind,
  {
    placeholder: string;
    href: (item: HomeContentItem) => string;
  }
> = {
  course: {
    placeholder: Placeholder.COURSE,
    href: (item) => `/course/${item.slug}`,
  },
  test: {
    placeholder: Placeholder.TEST,
    href: (item) => `/tests/${item.slug}`,
  },
  note: {
    placeholder: Placeholder.NOTE,
    href: (item) => `/product/${item.slug}`,
  },
};

const formatInr = (amount: number) => amount.toLocaleString("en-IN");

const HomeContentCard = ({
  kind,
  item,
}: {
  kind: HomeContentKind;
  item: HomeContentItem;
}) => {
  const { colorScheme } = useColorScheme();
  const tint = tintColors(KindTint[kind], colorScheme);
  const meta = KIND_META[kind];
  const showThumbnail = kind !== "note";
  const isCourse = kind === "course";
  const hasDiscount =
    typeof item.discountPrice === "number" && item.discountPrice < item.price;
  const actualPrice = hasDiscount ? (item.discountPrice as number) : item.price;
  const isFree = actualPrice === 0;
  const discountPercent =
    hasDiscount && item.price > 0
      ? Math.round(((item.price - actualPrice) / item.price) * 100)
      : null;
  const showExam =
    kind === "test" && !!item.examName && item.examName !== "Unspecified";
  const hasRatings = (item.ratingsCount ?? 0) > 0;
  const ratingDisplay =
    typeof item.rating === "number"
      ? Number.isInteger(item.rating)
        ? String(item.rating)
        : item.rating.toFixed(1)
      : null;

  return (
    <TouchableOpacity
      onPress={() => router.push(meta.href(item) as any)}
      activeOpacity={0.9}
      className="w-[172px] bg-white dark:bg-night-raised rounded-xl overflow-hidden border border-line dark:border-night-line"
    >
      {showThumbnail && (
        <View
          className="w-full aspect-video relative"
          style={{ backgroundColor: tint.bg }}
        >
          <Image
            source={{ uri: item.thumbnailUrl || meta.placeholder }}
            className="w-full h-full"
            resizeMode="cover"
          />

          {discountPercent !== null && (
            <View className="absolute top-2 left-2 bg-mint px-2 py-0.5 rounded-md">
              <Text className="text-white text-[9px] font-extrabold">
                {discountPercent}% OFF
              </Text>
            </View>
          )}

          {!isCourse && (
            <View className="absolute top-2 right-2 bg-white/95 dark:bg-night/90 px-2 py-1 rounded-md">
              {isFree ? (
                <Text className="text-mint dark:text-mint-light text-[10px] font-extrabold">
                  FREE
                </Text>
              ) : (
                <Text className="text-mint dark:text-mint-light text-[10px] font-extrabold">
                  ₹{formatInr(actualPrice)}
                </Text>
              )}
            </View>
          )}
        </View>
      )}

      {!showThumbnail && (
        <View
          className="h-20 items-center justify-center"
          style={{ backgroundColor: tint.bg }}
        >
          <Blob size={58} variant={item.id} color={tint.blob}>
            <Feather name="file-text" size={22} color={tint.fg} />
          </Blob>
        </View>
      )}

      <View className="p-3">
        {!showThumbnail && (
          <View className="flex-row items-center justify-between mb-2">
            {discountPercent !== null ? (
              <View className="bg-mint px-2 py-0.5 rounded-md">
                <Text className="text-white text-[9px] font-extrabold">
                  {discountPercent}% OFF
                </Text>
              </View>
            ) : (
              <View />
            )}
            {isFree ? (
              <Text className="text-mint dark:text-mint-light text-[10px] font-extrabold">
                FREE
              </Text>
            ) : (
              <Text className="text-mint dark:text-mint-light text-[10px] font-extrabold">
                ₹{formatInr(actualPrice)}
              </Text>
            )}
          </View>
        )}
        {showExam && (
          <Text
            className="text-[9px] font-extrabold uppercase tracking-widest mb-1"
            style={{ color: tint.fg }}
            numberOfLines={1}
          >
            {item.examName}
          </Text>
        )}

        <Text
          className="text-sm font-extrabold text-ink dark:text-white leading-[18px] mb-2 h-9"
          numberOfLines={2}
        >
          {item.title}
        </Text>

        <View className="flex-row items-center mb-2">
          <Text
            className="text-ink-soft dark:text-night-soft text-[11px] font-semibold flex-shrink"
            numberOfLines={1}
          >
            {item.teacherName || "Testkart Expert"}
          </Text>
          {item.teacherIsVerified && (
            <MaterialIcons
              name="verified"
              size={11}
              color="#22C55E"
              style={{ marginLeft: 3 }}
            />
          )}
        </View>

        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-shrink">
            {isCourse && hasRatings && (
              <View className="flex-row items-center">
                <Feather name="star" size={11} color="#C08A1E" />
                <Text className="ml-1 text-primary-deep dark:text-primary-light text-[10px] font-extrabold">
                  {ratingDisplay}
                </Text>
              </View>
            )}
          </View>
          {isCourse ? (
            <Text
              className={`text-mint dark:text-mint-light text-[11px] font-extrabold flex-shrink-0`}
            >
              {isFree ? "FREE" : `₹${formatInr(actualPrice)}`}
            </Text>
          ) : (
            typeof item.rating === "number" &&
            item.rating > 0 && (
              <View className="flex-row items-center">
                <Feather name="star" size={11} color="#C08A1E" />
                <Text className="ml-1 text-primary-deep dark:text-primary-light text-[10px] font-extrabold">
                  {item.rating}
                </Text>
              </View>
            )
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default HomeContentCard;
