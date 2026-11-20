import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { Text, View } from "react-native";

type Props = {
  price: number;
  listPrice?: number | null;
  size?: "sm" | "md" | "lg";
  showSaving?: boolean;
  reserveBadge?: boolean;
};

export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export const offerOf = (price: number, listPrice?: number | null) => {
  const hasOffer = typeof listPrice === "number" && listPrice > price;
  const saving = hasOffer ? (listPrice as number) - price : 0;
  const percent = hasOffer ? Math.round((saving / (listPrice as number)) * 100) : 0;
  return { hasOffer: hasOffer && percent > 0, saving, percent };
};

const SIZES = {
  sm: { price: "text-base", list: "text-[11px]", badge: "text-[10px]", icon: 10 },
  md: { price: "text-xl", list: "text-xs", badge: "text-[11px]", icon: 11 },
  lg: { price: "text-2xl", list: "text-sm", badge: "text-xs", icon: 12 },
} as const;

// Offer tag on its own line, then the price with the list price struck beside it.
const OfferPrice = ({
  price,
  listPrice,
  size = "md",
  showSaving = false,
  reserveBadge = false,
}: Props) => {
  const { colorScheme } = useColorScheme();
  const s = SIZES[size];
  const { hasOffer, saving, percent } = offerOf(price, listPrice);
  const isFree = price === 0;
  const mintFg = colorScheme === "dark" ? "#8FD3B6" : "#1E6B4F";

  return (
    <View>
      {hasOffer ? (
        <View className="flex-row items-center mb-1">
          <View className="flex-row items-center rounded-full bg-mint-tint dark:bg-mint-night px-2 py-0.5">
            <Feather name="tag" size={s.icon} color={mintFg} />
            <Text className={`${s.badge} ml-1 font-extrabold text-mint dark:text-mint-light`}>
              {isFree ? "FREE" : `${percent}% OFF`}
            </Text>
          </View>
          {showSaving && !isFree ? (
            <Text className={`${s.badge} ml-2 font-bold text-mint dark:text-mint-light`}>
              Save {inr(saving)}
            </Text>
          ) : null}
        </View>
      ) : reserveBadge ? (
        <View className="h-[19px] mb-1" />
      ) : null}
      <View className="flex-row items-baseline flex-wrap">
        <Text
          className={`${s.price} font-extrabold ${
            isFree ? "text-mint dark:text-mint-light" : "text-ink dark:text-white"
          }`}
        >
          {isFree ? "Free" : inr(price)}
        </Text>
        {hasOffer ? (
          <Text
            className={`${s.list} ml-1.5 font-semibold text-ink-soft dark:text-night-soft line-through`}
          >
            {inr(listPrice as number)}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

export default OfferPrice;
