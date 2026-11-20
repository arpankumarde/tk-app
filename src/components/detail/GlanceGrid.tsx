import { tintColors, type TintName } from "@/constants/theme";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { Text, View } from "react-native";

export type GlanceItem = {
  icon: FeatherIconName;
  value: string;
  label: string;
};

type Props = {
  items: GlanceItem[];
  tint: TintName;
};

const GlanceGrid = ({ items, tint }: Props) => {
  const { colorScheme } = useColorScheme();
  const c = tintColors(tint, colorScheme);
  const shown = items.filter((i) => i.value);
  if (shown.length === 0) return null;

  return (
    <View className="flex-row flex-wrap -mx-1.5">
      {shown.map((item) => (
        <View key={item.label} className="w-1/2 p-1.5">
          <View className="flex-row items-center rounded-xl border border-line dark:border-night-line bg-paper dark:bg-night-raised px-3 py-3">
            <View
              className="w-9 h-9 rounded-lg items-center justify-center mr-3"
              style={{ backgroundColor: c.bg }}
            >
              <Feather name={item.icon} size={16} color={c.fg} />
            </View>
            <View className="flex-1">
              <Text
                numberOfLines={1}
                className="text-[15px] font-extrabold text-ink dark:text-white"
              >
                {item.value}
              </Text>
              <Text
                numberOfLines={1}
                className="text-xs text-ink-soft dark:text-night-soft"
              >
                {item.label}
              </Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
};

export default GlanceGrid;
