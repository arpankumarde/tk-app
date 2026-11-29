import { RatingInline } from "@/components/card/CardBits";
import { tintColors } from "@/constants/theme";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { memo } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";

interface TeacherItem {
  id: number;
  slug: string;
  displayName: string;
  avatarUrl?: string | null;
  isVerified?: boolean;
  tagline?: string | null;
  followerCount?: number;
  courseCount?: number;
  testCount?: number;
  productCount?: number;
  resourceCount?: number;
  targetExams?: string[] | null;
  rating?: number | string | null;
  reviewsCount?: number | null;
}

const CARD_WIDTH = 280;

// Instagram style: 933, 9,876, 12.3K, 1.2M.
const socialCount = (n: number) => {
  if (n < 10000) return n.toLocaleString("en-IN");
  const [v, unit] = n < 1000000 ? [n / 1000, "K"] : [n / 1000000, "M"];
  return `${v < 100 ? v.toFixed(1).replace(/\.0$/, "") : Math.floor(v)}${unit}`;
};

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

// Google avatars come as 96px; ask for a size that stays sharp at 64dp.
const sharpAvatar = (uri: string) => uri.replace(/=s\d+-c$/, "=s240-c");

// A teacher card for the home rail and search: who they are, whether they teach live,
// how many follow them, how much their store holds, and one clear way in. `fill` takes
// the full width instead of the rail width; `match` says why it showed up in a search.
const TeacherRailCard = ({
  teacher,
  teachesLive = false,
  fill = false,
  match,
}: {
  teacher: TeacherItem;
  teachesLive?: boolean;
  fill?: boolean;
  match?: string | null;
}) => {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const rose = tintColors("rose", colorScheme);
  const peach = tintColors("peach", colorScheme);

  const exams = (teacher.targetExams ?? []).filter(Boolean);
  const subline = exams.length
    ? exams.slice(0, 2).join(" · ") + (exams.length > 2 ? ` +${exams.length - 2}` : "")
    : teacher.tagline || null;

  const followers = Number(teacher.followerCount) || 0;
  const resources =
    Number(teacher.resourceCount) ||
    (Number(teacher.testCount) || 0) + (Number(teacher.productCount) || 0) + (Number(teacher.courseCount) || 0);
  const reviews = Number(teacher.reviewsCount) || 0;

  const stats = [
    { value: followers, label: followers === 1 ? "follower" : "followers" },
    { value: resources, label: resources === 1 ? "learning resource" : "learning resources" },
  ];

  return (
    <TouchableOpacity
      onPress={() => router.push(`/expert/${teacher.slug}` as any)}
      activeOpacity={0.92}
      accessibilityRole="button"
      accessibilityLabel={`${teacher.displayName}, visit store`}
      style={fill ? undefined : { width: CARD_WIDTH }}
      className="bg-white dark:bg-night-raised rounded-2xl p-4 border border-line dark:border-night-line"
    >
      <View className="flex-row items-center">
        <View
          className="w-16 h-16 rounded-2xl overflow-hidden items-center justify-center border border-line dark:border-night-line"
          style={{ backgroundColor: rose.bg }}
        >
          {teacher.avatarUrl ? (
            <Image source={{ uri: sharpAvatar(teacher.avatarUrl) }} className="w-full h-full" resizeMode="cover" />
          ) : (
            <Text className="text-lg font-extrabold" style={{ color: rose.fg }}>
              {initialsOf(teacher.displayName)}
            </Text>
          )}
        </View>

        <View className="flex-1 ml-3">
          <View className="flex-row items-center">
            <Text numberOfLines={1} className="shrink text-[16px] font-extrabold text-ink dark:text-white">
              {teacher.displayName}
            </Text>
            {teacher.isVerified ? (
              <MaterialIcons
                name="verified"
                size={16}
                color={dark ? "#8FD3B6" : "#1E6B4F"}
                style={{ marginLeft: 4 }}
              />
            ) : null}
          </View>
          <Text
            numberOfLines={1}
            className="mt-0.5 text-[12px] leading-[17px] text-ink-soft dark:text-night-soft"
          >
            {subline ?? (teacher.isVerified ? "Verified educator" : "Educator on Testkart")}
          </Text>
          {teachesLive ? (
            <View
              className="mt-1.5 self-start flex-row items-center rounded-full px-2 py-0.5"
              style={{ backgroundColor: peach.bg }}
            >
              <Feather name="radio" size={11} color={peach.fg} />
              <Text className="ml-1 text-[11px] font-extrabold" style={{ color: peach.fg }}>
                Teaches live
              </Text>
            </View>
          ) : reviews > 0 && Number(teacher.rating) > 0 ? (
            <View className="mt-1">
              <RatingInline rating={teacher.rating} count={reviews} small />
            </View>
          ) : null}
        </View>
      </View>

      <Text numberOfLines={1} className="mt-3.5 text-[13px] text-ink-soft dark:text-night-soft">
        {stats.map((s, i) => (
          <Text key={s.label}>
            {i > 0 ? "  ·  " : ""}
            <Text className="text-[15px] font-extrabold text-ink dark:text-white">{socialCount(s.value)}</Text>
            {` ${s.label}`}
          </Text>
        ))}
      </Text>

      {match ? (
        <View className="mt-3 flex-row items-center rounded-lg px-2.5 py-1.5 bg-mint-tint dark:bg-mint-night">
          <Feather name="check-circle" size={13} color={dark ? "#8FD3B6" : "#1E6B4F"} />
          <Text numberOfLines={1} className="ml-1.5 flex-1 text-[12px] font-bold text-mint dark:text-mint-light">
            {match}
          </Text>
        </View>
      ) : null}

      <View className="mt-3.5 h-11 rounded-xl bg-primary-deep flex-row items-center justify-center">
        <Text className="text-white font-bold text-[15px]">Visit store</Text>
        <Feather name="arrow-right" size={16} color="#FFFFFF" style={{ marginLeft: 6 }} />
      </View>
    </TouchableOpacity>
  );
};

export default memo(TeacherRailCard);
