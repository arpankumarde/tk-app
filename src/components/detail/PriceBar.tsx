import type { ReactNode } from "react";
import { Text, View } from "react-native";

type Props = {
  price: number;
  listPrice?: number | null;
  note?: string | null;
  children: ReactNode;
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const PriceBar = ({ price, listPrice, note, children }: Props) => {
  const hasDiscount = typeof listPrice === "number" && listPrice > price;
  const off =
    hasDiscount && listPrice ? Math.round(((listPrice - price) / listPrice) * 100) : 0;

  return (
    <View className="bg-paper dark:bg-night border-t border-line dark:border-night-line px-5 py-3 flex-row items-center">
      <View className="flex-1 pr-3">
        <View className="flex-row items-baseline flex-wrap">
          <Text className="text-2xl font-extrabold text-ink dark:text-white">
            {price === 0 ? "Free" : inr(price)}
          </Text>
          {hasDiscount && listPrice ? (
            <Text className="ml-2 text-sm text-ink-soft dark:text-night-soft line-through">
              {inr(listPrice)}
            </Text>
          ) : null}
        </View>
        {off > 0 ? (
          <Text className="text-xs font-bold text-mint dark:text-mint-light mt-0.5">
            You save {inr((listPrice ?? 0) - price)} ({off}% off)
          </Text>
        ) : note ? (
          <Text numberOfLines={1} className="text-xs text-ink-soft dark:text-night-soft mt-0.5">
            {note}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
};

export default PriceBar;
