import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { Text, View } from "react-native";

type Props = {
  items: string[];
  variant?: "check" | "dot";
};

const CheckList = ({ items, variant = "check" }: Props) => {
  const { colorScheme } = useColorScheme();
  const shown = items.map((i) => i?.trim()).filter(Boolean);
  if (shown.length === 0) return null;

  return (
    <View className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4">
      {shown.map((item, i) => (
        <View
          key={i}
          className={`flex-row items-start ${i < shown.length - 1 ? "mb-3" : ""}`}
        >
          {variant === "check" ? (
            <View className="w-5 h-5 mt-0.5 rounded-full bg-mint-tint dark:bg-mint-night items-center justify-center mr-3">
              <Feather
                name="check"
                size={12}
                color={colorScheme === "dark" ? "#8FD3B6" : "#1E6B4F"}
              />
            </View>
          ) : (
            <View className="w-1.5 h-1.5 mt-2.5 rounded-full bg-primary mr-3 ml-1" />
          )}
          <Text className="flex-1 text-[15px] leading-6 text-ink dark:text-night-soft">
            {item}
          </Text>
        </View>
      ))}
    </View>
  );
};

export default CheckList;
