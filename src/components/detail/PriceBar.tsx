import OfferPrice, { offerOf } from "@/components/card/OfferPrice";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

type Props = {
  price: number;
  listPrice?: number | null;
  note?: string | null;
  children: ReactNode;
};

const PriceBar = ({ price, listPrice, note, children }: Props) => {
  const { hasOffer } = offerOf(price, listPrice);

  return (
    <View className="bg-paper dark:bg-night border-t border-line dark:border-night-line px-5 py-3 flex-row items-center">
      <View className="flex-1 pr-3">
        <OfferPrice price={price} listPrice={listPrice} size="lg" showSaving />
        {!hasOffer && note ? (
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
