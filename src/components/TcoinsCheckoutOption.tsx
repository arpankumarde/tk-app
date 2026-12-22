import { Alert, View, Text, TouchableOpacity } from "react-native";
import Feather from "@react-native-vector-icons/feather";
import {
  tcoinsCashbackFor,
  tcoinsRedeemableFor,
  type TcoinsSummary,
} from "@/utils/tcoins";

interface Props {
  summary: TcoinsSummary;
  /** The order value before promo codes. Coins can cover redeemPercent of it, up to maxRedeem coins. */
  orderValue: number;
  /** What the student pays in cash with the current choice. Cashback is earned on this. */
  amountToPay: number;
  checked: boolean;
  onToggle: () => void;
  promoApplied: boolean;
  /** Removes the promo code and ticks Tcoins, after the student confirms. */
  onReplacePromo: () => void;
}

/**
 * Renders nothing while Tcoins are switched off. With no coins to spend there
 * is no checkbox, only the cashback note (or nothing when there is no cashback
 * either).
 */
const TcoinsCheckoutOption = ({
  summary,
  orderValue,
  amountToPay,
  checked,
  onToggle,
  promoApplied,
  onReplacePromo,
}: Props) => {
  if (!summary.enabled) return null;

  const redeemable = tcoinsRedeemableFor(summary, orderValue);
  const canUse = redeemable > 0 && !promoApplied;
  const blockedByPromo = redeemable > 0 && promoApplied;
  const isOn = checked && canUse;
  const cashback = tcoinsCashbackFor(summary, amountToPay);

  const cashbackNote =
    cashback > 0 ? (
      <View className="rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-3 py-2">
        <Text className="text-sm font-bold text-green-700 dark:text-green-400 text-center">
          You earn {cashback} Tcoins cashback on this order
        </Text>
      </View>
    ) : null;

  if (summary.balance < 1) {
    return cashbackNote ? <View className="mb-3">{cashbackNote}</View> : null;
  }

  const offerSwap = () =>
    Alert.alert(
      "Use Tcoins instead?",
      `Tcoins can't be combined with a promo code. Remove the code and use ${redeemable} Tcoins to save ₹${redeemable}?`,
      [
        { text: "Keep code", style: "cancel" },
        { text: "Use Tcoins", onPress: onReplacePromo },
      ],
    );

  const hint =
    blockedByPromo
      ? "Tcoins can't be combined with a promo code. Tap to use them instead."
      : canUse
        ? `Balance ${summary.balance} Tcoins. Pay up to ${summary.redeemPercent}% of an order (at most ${summary.maxRedeem} Tcoins) with Tcoins.`
        : `Balance ${summary.balance} Tcoins. This order is too small to use them.`;

  return (
    <View className="mb-3 rounded-xl border border-line dark:border-night-line bg-sand dark:bg-night-line/40 p-4">
      <TouchableOpacity
        className="flex-row items-start"
        onPress={blockedByPromo ? offerSwap : onToggle}
        disabled={!canUse && !blockedByPromo}
        activeOpacity={0.7}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isOn, disabled: !canUse && !blockedByPromo }}
      >
        <View
          className={`w-6 h-6 rounded-md border-2 items-center justify-center mt-0.5 ${
            isOn
              ? "bg-primary-deep border-primary"
              : "border-ink-soft dark:border-night-line"
          }`}
        >
          {isOn && <Feather name="check" size={14} color="white" />}
        </View>
        <View className="flex-1 ml-3">
          <View className="flex-row items-center">
            <Feather name="disc" size={16} color="#3A9590" />
            <Text className="ml-2 text-base font-extrabold text-ink dark:text-white">
              {canUse
                ? `Use ${redeemable} Tcoins and save ₹${redeemable}`
                : "Tcoins"}
            </Text>
          </View>
          <Text className="mt-1 text-sm font-bold text-ink-soft dark:text-night-soft">
            {hint}
          </Text>
        </View>
      </TouchableOpacity>
      {cashbackNote && <View className="mt-3">{cashbackNote}</View>}
    </View>
  );
};

export default TcoinsCheckoutOption;
