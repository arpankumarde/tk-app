import ContentCover from "@/components/card/ContentCover";
import Stars from "@/components/detail/Stars";
import { tintColors, type ContentKind, type TintName } from "@/constants/theme";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { Image, Text, TouchableOpacity, View } from "react-native";

export type HeroChip = { icon?: FeatherIconName; label: string };

type Props = {
  tint: TintName;
  kindLabel: string;
  chips?: (HeroChip | null | false | undefined)[];
  title: string;
  summary?: string | null;
  imageUrl?: string | null;
  /** With no image, draw a cover of this kind that carries the title. */
  coverKind?: ContentKind;
  coverSeed?: number | string;
  coverStat?: string | null;
  /** The page draws its own cover with the title above the hero. */
  hideTitle?: boolean;
  rating?: number | null;
  reviewsCount?: number;
  learners?: number | null;
  learnersLabel?: string;
  teacherName?: string | null;
  teacherSlug?: string | null;
  teacherVerified?: boolean;
  onRatingPress?: () => void;
};

const plain = (s: string) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const DetailHero = ({
  tint,
  kindLabel,
  chips = [],
  title,
  summary,
  imageUrl,
  coverKind,
  coverSeed,
  coverStat,
  hideTitle = false,
  rating,
  reviewsCount = 0,
  learners,
  learnersLabel = "students",
  teacherName,
  teacherSlug,
  teacherVerified,
  onRatingPress,
}: Props) => {
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const c = tintColors(tint, colorScheme);
  const shownChips = chips.filter(Boolean) as HeroChip[];
  const cover = !imageUrl && !!coverKind;
  const hasRating = typeof rating === "number" && rating > 0 && reviewsCount > 0;

  return (
    <View className="px-5 pt-4 pb-2">
      {imageUrl ? (
        <View className="aspect-video w-full rounded-2xl overflow-hidden bg-sand dark:bg-night-raised mb-5">
          <Image source={{ uri: imageUrl }} className="w-full h-full" resizeMode="cover" />
        </View>
      ) : cover ? (
        <View className="mb-4">
          <ContentCover
            size="hero"
            kind={coverKind!}
            seed={coverSeed}
            title={title}
            label={kindLabel}
            stat={coverStat}
          />
        </View>
      ) : null}

      {cover && shownChips.length === 0 ? null : (
      <View className="flex-row flex-wrap -m-1 mb-2">
        {cover ? null : (
          <View className="m-1 px-2.5 py-1 rounded-md" style={{ backgroundColor: c.bg }}>
            <Text className="text-xs font-extrabold" style={{ color: c.fg }}>
              {kindLabel}
            </Text>
          </View>
        )}
        {shownChips.map((chip) => (
          <View
            key={chip.label}
            className="m-1 px-2.5 py-1 rounded-md bg-sand dark:bg-night-raised flex-row items-center"
          >
            {chip.icon ? (
              <Feather
                name={chip.icon}
                size={11}
                color={colorScheme === "dark" ? "#A9B0C2" : "#4A5063"}
                style={{ marginRight: 4 }}
              />
            ) : null}
            <Text className="text-xs font-bold text-ink-soft dark:text-night-soft">
              {chip.label}
            </Text>
          </View>
        ))}
      </View>
      )}

      {cover || hideTitle ? null : (
        <Text className="text-2xl leading-8 font-extrabold text-ink dark:text-white">
          {title}
        </Text>
      )}

      {summary && plain(summary) ? (
        <Text className="text-[15px] leading-6 text-ink-soft dark:text-night-soft mt-2">
          {plain(summary)}
        </Text>
      ) : null}

      {(hasRating || (learners ?? 0) > 0) && (
        <View className="flex-row items-center flex-wrap mt-3">
          {hasRating ? (
            <TouchableOpacity
              onPress={onRatingPress}
              disabled={!onRatingPress}
              className="flex-row items-center mr-3"
            >
              <Text className="text-[15px] font-extrabold text-ink dark:text-white mr-1.5">
                {rating!.toFixed(1)}
              </Text>
              <Stars rating={rating!} size={14} />
              <Text className="text-sm text-primary-deep dark:text-primary-light font-bold ml-1.5 underline">
                {reviewsCount} {reviewsCount === 1 ? "review" : "reviews"}
              </Text>
            </TouchableOpacity>
          ) : null}
          {(learners ?? 0) > 0 ? (
            <View className="flex-row items-center">
              <Feather
                name="users"
                size={13}
                color={colorScheme === "dark" ? "#A9B0C2" : "#4A5063"}
              />
              <Text className="text-sm text-ink-soft dark:text-night-soft ml-1.5">
                {learners!.toLocaleString("en-IN")} {learnersLabel}
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {teacherName ? (
        <TouchableOpacity
          onPress={() => teacherSlug && router.push(`/expert/${teacherSlug}` as any)}
          disabled={!teacherSlug}
          className="flex-row items-center mt-3"
        >
          <Text className="text-sm text-ink-soft dark:text-night-soft">By </Text>
          <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
            {teacherName}
          </Text>
          {teacherVerified ? (
            <MaterialIcons name="verified" size={14} color="#1E6B4F" style={{ marginLeft: 3 }} />
          ) : null}
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

export default DetailHero;
