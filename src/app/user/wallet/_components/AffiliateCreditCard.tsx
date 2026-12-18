import { affiliateMoney, type AffiliateRewards } from "@/types/affiliate";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { Text, TouchableOpacity, View } from "react-native";

/** Education credits from the affiliate programme. Kept apart from the cash balance. */
export default function AffiliateCreditCard({ rewards }: { rewards: AffiliateRewards }) {
  return (
    <TouchableOpacity
      onPress={() => router.push("/user/affiliate" as any)}
      activeOpacity={0.85}
      accessibilityRole="button"
      className="mx-4 mb-6 rounded-2xl border border-line bg-white p-4 dark:border-night-line dark:bg-night-raised"
    >
      <View className="flex-row items-center">
        <View className="h-9 w-9 items-center justify-center rounded-full bg-mint-tint dark:bg-mint-night">
          <Feather name="gift" size={16} color="#3A9590" />
        </View>
        <View className="ml-3 flex-1">
          <Text className="text-xs text-ink-soft dark:text-night-soft">Affiliate rewards</Text>
          <Text className="text-xl font-extrabold text-ink dark:text-white">
            {affiliateMoney(rewards.credited)}
          </Text>
        </View>
        <Feather name="chevron-right" size={18} color="#7C8396" />
      </View>
      <Text className="mt-3 text-xs leading-5 text-ink-soft dark:text-night-soft">
        Separate education credits. They are not part of your cash balance and cannot be spent or
        withdrawn yet.
        {rewards.pending > 0
          ? ` Approved, awaiting credit: ${affiliateMoney(rewards.pending)}.`
          : ""}
      </Text>
    </TouchableOpacity>
  );
}
