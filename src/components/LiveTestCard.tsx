import type { LiveTest } from "@/app/(main)/live/index";
import BlinkingDot from "@/components/BlinkingDot";
import ContentCover from "@/components/card/ContentCover";
import { useCountdown } from "@/hooks/useCountdown";
import { useNow } from "@/hooks/useNow";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router } from "expo-router";
import { Image, Text, TouchableOpacity, View } from "react-native";

const LiveTestCard = ({
  test,
  colorScheme,
}: {
  test: LiveTest;
  colorScheme: "light" | "dark" | undefined;
}) => {
  const normalizedStatus = test.status?.trim().toLowerCase() || "";
  const now = useNow();
  const startTimeMs = new Date(test.startTime).getTime();
  const endTimeMs = new Date(test.endTime).getTime();

  const isEnded =
    normalizedStatus.includes("ended") ||
    normalizedStatus.includes("completed") ||
    endTimeMs < now;

  const isLive =
    !isEnded &&
    (normalizedStatus.includes("live") ||
      (startTimeMs <= now && endTimeMs >= now));

  const isDeadlineActive =
    test.registrationDeadline &&
    new Date(test.registrationDeadline).getTime() > now;

  const countdownTarget = isDeadlineActive
    ? test.registrationDeadline
    : test.endTime;

  const timeLeft = useCountdown(countdownTarget);
  const countdownLabel = isDeadlineActive
    ? "Registration Closes In"
    : "Ends In";

  return (
    <TouchableOpacity
      onPress={() => router.push(`/live/${test.slug}` as any)}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-xl overflow-hidden mb-6 border border-line dark:border-night-line"
    >
      <View>
        <View className="px-3 pt-3">
          {test.thumbnailUrl ? (
            <View className="w-full aspect-video rounded-xl overflow-hidden bg-sand dark:bg-night border border-line dark:border-night-line">
              <Image source={{ uri: test.thumbnailUrl }} className="w-full h-full" resizeMode="cover" />
            </View>
          ) : (
            <ContentCover seed={test.id} kind="live" title={test.title} label="Live test" />
          )}
        </View>

        {/* Content Section */}
        <View className="p-4">
          <View className="flex-row items-center flex-wrap mb-2.5">
            {isLive ? (
              <View className="bg-peach-tint dark:bg-peach-night px-2 py-0.5 rounded-md flex-row items-center mr-2">
                <BlinkingDot color={colorScheme === "dark" ? "#F7A982" : "#B23A1C"} />
                <Text className="text-peach dark:text-peach-light font-extrabold text-[11px]">Live now</Text>
              </View>
            ) : isEnded ? (
              <View className="bg-sand dark:bg-night px-2 py-0.5 rounded-md flex-row items-center mr-2">
                <Feather name="check-circle" size={10} color={colorScheme === "dark" ? "#A9B0C2" : "#4A5063"} style={{ marginRight: 4 }} />
                <Text className="text-ink-soft dark:text-night-soft font-extrabold text-[11px]">Ended</Text>
              </View>
            ) : (
              <View className="bg-sky-tint dark:bg-sky-night px-2 py-0.5 rounded-md flex-row items-center mr-2">
                <Feather name="clock" size={10} color={colorScheme === "dark" ? "#9CC8EE" : "#2E598A"} style={{ marginRight: 4 }} />
                <Text className="text-sky dark:text-sky-light font-extrabold text-[11px]">Upcoming</Text>
              </View>
            )}
            {test.examSlug ? (
              <View className="bg-peach-tint dark:bg-peach-night px-2 py-0.5 rounded-md mr-2">
                <Text numberOfLines={1} className="text-peach dark:text-peach-light text-[11px] font-extrabold">
                  {test.examSlug.replace(/-/g, " ").toUpperCase()}
                </Text>
              </View>
            ) : null}
            {test.language ? (
              <Text className="text-xs text-ink-soft dark:text-night-soft">{test.language}</Text>
            ) : null}
          </View>

          {test.thumbnailUrl ? (
            <Text
              className="text-[17px] font-extrabold text-ink dark:text-white mb-1.5 leading-6"
              numberOfLines={2}
            >
              {test.title}
            </Text>
          ) : null}

          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-row items-center flex-1 mr-3">
              <Text numberOfLines={1} className="text-ink-soft dark:text-night-soft text-[13px] font-semibold flex-shrink">
                {test.teacherName}
              </Text>
              {test.teacherIsVerified && (
                <MaterialIcons name="verified" size={13} color="#1E6B4F" style={{ marginLeft: 3 }} />
              )}
            </View>
            {Number(test.rating) > 0 && (test.reviewsCount ?? 0) > 0 ? (
              <View className="flex-row items-center">
                <MaterialIcons name="star" size={14} color="#C77C02" />
                <Text className="ml-0.5 text-ink dark:text-white font-extrabold text-[13px]">
                  {Number(test.rating).toFixed(1)}
                </Text>
                <Text className="ml-1 text-ink-soft dark:text-night-soft text-xs">({test.reviewsCount})</Text>
              </View>
            ) : null}
          </View>

          {/* Grid Icon Stats (2x2) */}
          <View className="flex-row flex-wrap mb-4">
            <View className="w-1/2 flex-row items-center mb-4 pr-2">
              <Feather
                name="file-text"
                size={14}
                color={colorScheme === "dark" ? "#F7A982" : "#B23A1C"}
                style={{ top: -1 }}
              />
              <Text className="ml-2 text-xs font-bold text-ink-soft dark:text-night-soft flex-1">
                {test.actualQuestionCount} Questions
              </Text>
            </View>
            <View className="w-1/2 flex-row items-center mb-4">
              <Feather
                name="clock"
                size={14}
                color={colorScheme === "dark" ? "#F7A982" : "#B23A1C"}
                style={{ top: -1 }}
              />
              <Text className="ml-2 text-xs font-bold text-ink-soft dark:text-night-soft flex-1">
                {test.durationMinutes} Minutes
              </Text>
            </View>
            <View className="w-1/2 flex-row items-center pr-2">
              <Feather
                name="book-open"
                size={14}
                color={colorScheme === "dark" ? "#F7A982" : "#B23A1C"}
                style={{ top: -1 }}
              />
              <Text className="ml-2 text-xs font-bold text-ink-soft dark:text-night-soft flex-1">
                {test.subjects}
              </Text>
            </View>
          </View>

          {/* Countdown Highlighter */}
          {timeLeft && (
            <View className="bg-peach-tint dark:bg-peach-night px-4 py-3.5 rounded-lg border border-line dark:border-night-line flex-row items-center justify-between">
              <View className="flex-row items-center">
                <Feather
                  name="clock"
                  size={14}
                  color={colorScheme === "dark" ? "#F7A982" : "#B23A1C"}
                  style={{ marginRight: 6 }}
                />
                <Text className="text-peach dark:text-peach-light font-bold text-sm">
                  {countdownLabel}:
                </Text>
              </View>
              <Text className="text-peach dark:text-peach-light font-extrabold text-sm">
                {timeLeft}
              </Text>
            </View>
          )}

          <View
            className={`h-12 rounded-lg flex-row items-center justify-center ${timeLeft ? "mt-3" : ""} ${
              test.hasAttempted
                ? "bg-ink-soft dark:bg-night-line"
                : test.isEnrolled && isLive
                  ? "bg-mint"
                  : isEnded ||
                      (!test.isEnrolled && test.enrolledCount >= test.maxSeats)
                    ? "bg-line dark:bg-night-line"
                    : test.isEnrolled
                      ? "bg-mint"
                      : test.price === 0
                        ? "bg-mint"
                        : "bg-primary-deep"
            }`}
          >
            <Feather
              name={
                test.hasAttempted
                  ? "check-circle"
                  : test.isEnrolled && isLive
                    ? "play-circle"
                    : isEnded ||
                        (!test.isEnrolled &&
                          test.enrolledCount >= test.maxSeats)
                      ? "x-circle"
                      : test.isEnrolled
                        ? "check-circle"
                        : "zap"
              }
              size={16}
              color="white"
            />
            <Text className="text-white text-sm font-extrabold ml-2">
              {test.hasAttempted
                ? "Already Attempted"
                : test.isEnrolled && isLive
                  ? "Start Test"
                  : isEnded
                    ? "Enrollment Closed"
                    : !test.isEnrolled && test.enrolledCount >= test.maxSeats
                      ? "Registration Closed"
                      : test.isEnrolled
                        ? "Already Enrolled"
                        : test.price === 0
                          ? "Enroll for Free"
                          : `Enroll for ₹${test.price}`}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default LiveTestCard;
