import { View } from "react-native";
import Svg, { Path } from "react-native-svg";

export type DoodleName = "star" | "sparkle" | "asterisk" | "squiggle";

const PATHS: Record<DoodleName, string> = {
  star: "M12 2.5l2.6 6.1 6.6.5-5 4.3 1.6 6.4L12 16.3l-5.8 3.5 1.6-6.4-5-4.3 6.6-.5Z",
  sparkle: "M12 2c.7 5.2 2.8 8.4 9 10-6.2 1.6-8.3 4.8-9 10-.7-5.2-2.8-8.4-9-10 6.2-1.6 8.3-4.8 9-10Z",
  asterisk: "M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9",
  squiggle: "M2 14c2.5-5 5-5 7.5 0s5 5 7.5 0 3.5-4 5-2",
};

interface DoodleProps {
  name: DoodleName;
  color: string;
  size?: number;
  rotate?: number;
}

const Doodle = ({ name, color, size = 18, rotate = 0 }: DoodleProps) => (
  <View
    style={{ transform: [{ rotate: `${rotate}deg` }] }}
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  >
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={PATHS[name]}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  </View>
);

export default Doodle;
