import { RatingInline } from "@/components/card/CardBits";
import { inr } from "@/components/card/OfferPrice";
import { tintColors } from "@/constants/theme";
import type { Tutor } from "@/types/live";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { memo } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";

export const subjectLabel = (s: string) =>
  s === s.toUpperCase() && s.length > 3
    ? s.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase())
    : s;

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

// A tutor who takes 1:1 classes: who they are, what they teach, and what a
// trial costs next to their regular class price.
const TutorCard = ({ tutor }: { tutor: Tutor }) => {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const rose = tintColors("rose", colorScheme);
  const soft = dark ? "#A9B0C2" : "#4A5063";
  const open = () => router.push(`/tutor/${tutor.slug}` as any);

  const subjects = (tutor.expertiseAreas ?? []).map(subjectLabel);
  const shownSubjects = subjects.slice(0, 3);
  const students = tutor.studentsCount ?? 0;
  const years = tutor.yearsOfExperience ?? 0;
  const classPrice = tutor.priceFull ?? null;
  const trialFull = tutor.trialPriceFull ?? null;
  const mainPrice = trialFull ?? tutor.trialFrom;
  const shortFrom =
    trialFull != null && tutor.trialFrom != null && tutor.trialFrom < trialFull ? tutor.trialFrom : null;
  const trialOff =
    classPrice && trialFull != null && trialFull < classPrice
      ? Math.round(((classPrice - trialFull) / classPrice) * 100)
      : 0;
  const trust = [
    students > 0 && `${students.toLocaleString("en-IN")} ${students === 1 ? "student" : "students"}`,
    years > 0 && `${years} ${years === 1 ? "yr" : "yrs"} teaching`,
    tutor.lessonsCount > 0 && `${tutor.lessonsCount} ${tutor.lessonsCount === 1 ? "class" : "classes"} taught`,
  ].filter(Boolean) as string[];

  return (
    <TouchableOpacity
      onPress={open}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-2xl p-4 border border-line dark:border-night-line"
    >
      <View className="flex-row">
        <View
          className="w-16 h-16 rounded-2xl overflow-hidden items-center justify-center border border-line dark:border-night-line"
          style={{ backgroundColor: rose.bg }}
        >
          {tutor.avatarUrl ? (
            <Image source={{ uri: tutor.avatarUrl }} className="w-full h-full" resizeMode="cover" />
          ) : (
            <Text className="text-lg font-extrabold" style={{ color: rose.fg }}>
              {initialsOf(tutor.displayName)}
            </Text>
          )}
        </View>

        <View className="flex-1 ml-3.5">
          <View className="flex-row items-center">
            <Text numberOfLines={1} className="shrink text-[17px] font-extrabold text-ink dark:text-white">
              {tutor.displayName}
            </Text>
            {tutor.isVerified ? (
              <MaterialIcons name="verified" size={16} color="#1E6B4F" style={{ marginLeft: 4 }} />
            ) : null}
          </View>
          {tutor.tagline ? (
            <Text numberOfLines={2} className="mt-0.5 text-[13px] leading-[18px] text-ink-soft dark:text-night-soft">
              {tutor.tagline}
            </Text>
          ) : null}
          {(tutor.reviewsCount ?? 0) > 0 || trust.length > 0 ? (
            <View className="mt-1.5 flex-row items-center flex-wrap">
              <RatingInline rating={tutor.rating} count={tutor.reviewsCount} small />
              {trust.length > 0 ? (
                <Text
                  numberOfLines={1}
                  className={`text-[11px] text-ink-soft dark:text-night-soft ${
                    (tutor.reviewsCount ?? 0) > 0 && Number(tutor.rating) > 0 ? "ml-2" : ""
                  }`}
                >
                  {trust.slice(0, 2).join(" · ")}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      {shownSubjects.length > 0 || (tutor.languages ?? []).length > 0 ? (
        <View className="mt-3.5 flex-row flex-wrap items-center" style={{ gap: 6 }}>
          {shownSubjects.map((s) => (
            <View key={s} className="px-2.5 py-1 rounded-full" style={{ backgroundColor: rose.bg }}>
              <Text numberOfLines={1} className="text-[11px] font-bold" style={{ color: rose.fg }}>
                {s}
              </Text>
            </View>
          ))}
          {subjects.length > shownSubjects.length ? (
            <Text className="text-[11px] font-bold text-ink-soft dark:text-night-soft">
              +{subjects.length - shownSubjects.length}
            </Text>
          ) : null}
          {(tutor.languages ?? []).length > 0 ? (
            <View className="flex-row items-center px-2.5 py-1 rounded-full bg-sand dark:bg-night">
              <Feather name="globe" size={11} color={soft} />
              <Text numberOfLines={1} className="ml-1 text-[11px] font-bold text-ink dark:text-white">
                {tutor.languages.slice(0, 3).join(", ")}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View className="mt-3.5 pt-3.5 border-t border-line dark:border-night-line flex-row items-end justify-between">
        <View className="flex-1 pr-3">
          {trialOff > 0 ? (
            <View className="self-start flex-row items-center rounded-full bg-mint-tint dark:bg-mint-night px-2 py-0.5 mb-1">
              <Feather name="tag" size={11} color={dark ? "#8FD3B6" : "#1E6B4F"} />
              <Text className="ml-1 text-[11px] font-extrabold text-mint dark:text-mint-light">
                Trial {trialOff}% off
              </Text>
            </View>
          ) : null}
          <View className="flex-row items-baseline flex-wrap">
            <Text className="text-xl font-extrabold text-ink dark:text-white">
              {mainPrice != null ? inr(mainPrice) : "-"}
            </Text>
            {trialOff > 0 && classPrice ? (
              <Text className="ml-1.5 text-xs font-semibold text-ink-soft dark:text-night-soft line-through">
                {inr(classPrice)}
              </Text>
            ) : null}
            <Text className="ml-1.5 text-xs font-semibold text-ink-soft dark:text-night-soft">
              {trialFull != null ? "50 min trial" : "trial class"}
            </Text>
          </View>
          {shortFrom != null ? (
            <Text className="mt-0.5 text-[11px] text-ink-soft dark:text-night-soft">
              25 min trial {inr(shortFrom)}
            </Text>
          ) : trialFull == null && classPrice ? (
            <Text className="mt-0.5 text-[11px] text-ink-soft dark:text-night-soft">
              Then {inr(classPrice)} for a 50 min class
            </Text>
          ) : null}
        </View>
        <View className="h-10 px-4 rounded-full bg-primary-deep flex-row items-center">
          <Text className="text-white font-bold text-sm">Book trial</Text>
          <Feather name="arrow-right" size={15} color="#FFFFFF" style={{ marginLeft: 6 }} />
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(TutorCard);
