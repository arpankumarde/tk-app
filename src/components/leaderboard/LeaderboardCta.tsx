import { themeColors } from "@/constants/theme";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Text, TouchableOpacity, View } from "react-native";

// The public series page never shows rankings: it sends eligible students to
// their leaderboards and asks everyone else to log in or enrol, as the web's
// TestLeaderboardCta does. The server enforces the same rule.
export default function LeaderboardCta({
  seriesId,
  signedIn,
  canViewLeaderboard,
  canEnrol,
  onEnrol,
}: {
  seriesId: number;
  signedIn: boolean;
  canViewLeaderboard: boolean;
  canEnrol: boolean;
  onEnrol: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const open = signedIn && canViewLeaderboard;

  const headline = !signedIn
    ? "See where you rank"
    : open
      ? "Your leaderboard is ready"
      : canEnrol
        ? "Enrol to unlock the leaderboard"
        : "Leaderboard locked";
  const text = !signedIn
    ? "Log in and enrol in this series, or attempt one of its tests, to see rankings, scores and timings."
    : open
      ? "See your rank, score and time against other students in this series."
      : "Rankings are open to students enrolled in this series or who have attempted one of its tests.";

  const action = !signedIn
    ? { label: "Log in", onPress: () => router.push("/login") }
    : open
      ? {
          label: "Open leaderboard",
          onPress: () =>
            router.push({
              pathname: "/user/tests/leaderboards",
              params: { series: String(seriesId) },
            }),
        }
      : canEnrol
        ? { label: "Enrol now", onPress: onEnrol }
        : null;

  return (
    <View className="rounded-3xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-4">
      <View className="flex-row items-start">
        <View className="w-11 h-11 rounded-2xl bg-butter-tint dark:bg-butter-night items-center justify-center">
          <Feather
            name={open ? "award" : "lock"}
            size={20}
            color={colorScheme === "dark" ? "#EFCB6E" : "#8F4E0E"}
          />
        </View>
        <View className="ml-3 flex-1">
          <Text className="text-base font-extrabold text-ink dark:text-white">{headline}</Text>
          <Text className="mt-1 text-sm leading-5" style={{ color: c.inkSoft }}>
            {text}
          </Text>
        </View>
      </View>
      {action ? (
        <TouchableOpacity
          onPress={action.onPress}
          className="mt-4 h-11 rounded-xl bg-primary-deep items-center justify-center"
        >
          <Text className="font-bold text-white">{action.label}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
