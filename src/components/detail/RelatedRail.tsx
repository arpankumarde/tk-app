import Stars from "@/components/detail/Stars";
import { tintColors, type TintName } from "@/constants/theme";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { Image, ScrollView, Text, TouchableOpacity, View } from "react-native";

export type RelatedItem = {
  id: number;
  title: string;
  href: string;
  imageUrl?: string | null;
  price: number;
  discountPrice?: number | null;
  rating?: number | null;
  ratingsCount?: number;
  teacherName?: string | null;
  meta?: string | null;
};

type Props = {
  title: string;
  items: RelatedItem[];
  tint: TintName;
  icon: FeatherIconName;
};

const RelatedRail = ({ title, items, tint, icon }: Props) => {
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const c = tintColors(tint, colorScheme);
  if (items.length === 0) return null;

  return (
    <View className="mb-9">
      <Text className="px-5 mb-4 text-xl font-extrabold text-ink dark:text-white">
        {title}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
      >
        {items.map((item) => {
          const pay =
            typeof item.discountPrice === "number" && item.discountPrice < item.price
              ? item.discountPrice
              : item.price;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => router.push(item.href as any)}
              style={{ width: 224 }}
              className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised overflow-hidden"
            >
              {item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} className="w-full h-28 bg-sand" />
              ) : (
                <View
                  className="w-full h-28 items-center justify-center"
                  style={{ backgroundColor: c.bg }}
                >
                  <Feather name={icon} size={28} color={c.fg} />
                </View>
              )}
              <View className="p-3">
                <Text
                  numberOfLines={2}
                  className="text-sm font-bold text-ink dark:text-white min-h-[40px]"
                >
                  {item.title.trim()}
                </Text>
                {item.teacherName ? (
                  <Text numberOfLines={1} className="text-xs text-ink-soft dark:text-night-soft mt-1">
                    {item.teacherName.trim()}
                  </Text>
                ) : null}
                <View className="flex-row items-center justify-between mt-2">
                  <Text className="text-[15px] font-extrabold text-ink dark:text-white">
                    {pay === 0 ? "Free" : `₹${pay.toLocaleString("en-IN")}`}
                  </Text>
                  {item.rating && (item.ratingsCount ?? 0) > 0 ? (
                    <View className="flex-row items-center">
                      <Stars rating={item.rating} size={10} />
                      <Text className="text-xs text-ink-soft dark:text-night-soft ml-1">
                        ({item.ratingsCount})
                      </Text>
                    </View>
                  ) : item.meta ? (
                    <Text className="text-xs text-ink-soft dark:text-night-soft">{item.meta}</Text>
                  ) : null}
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

export default RelatedRail;
