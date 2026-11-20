import { KindTint, tintColors } from "@/constants/theme";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Text, TouchableOpacity, View } from "react-native";

export interface LiveSpotlightItem {
  id: number;
  slug: string;
  title: string;
  examName: string | null;
  price: number;
  enrolledCount: number;
  maxSeats: number;
  hasPrizes: boolean;
  totalPrizePool: number;
  startTime: string | null;
  endTime: string;
  teacherName: string;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

const LiveSpotlightCard = ({ item, now }: { item: LiveSpotlightItem; now: number }) => {
  const { colorScheme } = useColorScheme();
  const tint = tintColors(KindTint.live, colorScheme);
  const start = item.startTime ? new Date(item.startTime).getTime() : null;
  const end = new Date(item.endTime).getTime();
  const live = (start === null || start <= now) && end > now;
  const seatsLeft = item.maxSeats > 0 ? Math.max(0, item.maxSeats - item.enrolledCount) : null;
  const status = live
    ? `Open now · ends ${when(item.endTime)}`
    : start
      ? `Starts ${when(item.startTime!)}`
      : `Ends ${when(item.endTime)}`;

  return (
    <TouchableOpacity
      onPress={() => router.push(`/live/${item.slug}` as any)}
      style={{ width: 260 }}
      className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4"
    >
      <View className="flex-row items-center justify-between mb-3">
        <View
          className="flex-row items-center px-2.5 py-1 rounded-full"
          style={{ backgroundColor: tint.bg }}
        >
          {live && <View className="w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: tint.fg }} />}
          <Text className="text-xs font-extrabold" style={{ color: tint.fg }}>
            {live ? "LIVE" : "UPCOMING"}
          </Text>
        </View>
        <Text className="text-[15px] font-extrabold text-ink dark:text-white">
          {item.price === 0 ? "Free" : `₹${item.price.toLocaleString("en-IN")}`}
        </Text>
      </View>

      <Text numberOfLines={2} className="text-[15px] font-bold text-ink dark:text-white min-h-[40px]">
        {item.title}
      </Text>
      <Text numberOfLines={1} className="text-xs text-ink-soft dark:text-night-soft mt-1">
        {[item.examName, item.teacherName].filter(Boolean).join(" · ")}
      </Text>

      <View className="flex-row items-center mt-3">
        <Feather name="clock" size={13} color={tint.fg} />
        <Text numberOfLines={1} className="ml-1.5 text-xs font-bold text-ink dark:text-night-soft flex-1">
          {status}
        </Text>
      </View>

      <View className="flex-row items-center mt-2">
        {item.hasPrizes && item.totalPrizePool > 0 ? (
          <View className="flex-row items-center mr-4">
            <Feather name="award" size={13} color={tint.fg} />
            <Text className="ml-1.5 text-xs font-bold text-ink dark:text-night-soft">
              ₹{item.totalPrizePool.toLocaleString("en-IN")} prizes
            </Text>
          </View>
        ) : null}
        <View className="flex-row items-center">
          <Feather name="users" size={13} color={tint.fg} />
          <Text className="ml-1.5 text-xs text-ink-soft dark:text-night-soft">
            {seatsLeft !== null ? `${seatsLeft.toLocaleString("en-IN")} seats left` : `${item.enrolledCount} joined`}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default LiveSpotlightCard;
