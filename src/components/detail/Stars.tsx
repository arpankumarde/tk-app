import Ionicons from "@react-native-vector-icons/ionicons";
import { useColorScheme } from "nativewind";
import { View } from "react-native";

export const STAR_COLOR = { light: "#B86E00", dark: "#EFCB6E" } as const;

type Props = {
  rating: number;
  size?: number;
};

const Stars = ({ rating, size = 14 }: Props) => {
  const { colorScheme } = useColorScheme();
  const color = colorScheme === "dark" ? STAR_COLOR.dark : STAR_COLOR.light;
  const rounded = Math.round(rating * 2) / 2;

  return (
    <View
      className="flex-row items-center"
      accessibilityLabel={`${rating.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons
          key={i}
          name={
            rounded >= i ? "star" : rounded >= i - 0.5 ? "star-half" : "star-outline"
          }
          size={size}
          color={color}
          style={{ marginRight: 1 }}
        />
      ))}
    </View>
  );
};

export default Stars;
