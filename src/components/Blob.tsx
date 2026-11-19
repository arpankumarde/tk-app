import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";

// Hand-drawn pastel shapes on a 100x100 grid, as on testkart.in/app.
const SHAPES = [
  "M30 7C46-1 71 3 85 16s15 35 9 51-23 29-43 29S13 88 6 70 13 15 30 7Z",
  "M55 4c17 2 33 12 38 30 5 17 0 38-13 50S46 101 30 94 4 74 3 54 12 16 28 8c8-4 18-5 27-4Z",
  "M20 14C33 2 58 0 76 8s22 30 20 46-12 34-30 40-42 0-54-14S7 27 20 14Z",
  "M48 3c20 0 40 8 46 26 6 19-2 42-18 56-15 13-40 16-57 5C3 79-2 56 6 37 13 19 28 3 48 3Z",
] as const;

interface BlobProps {
  size: number;
  color: string;
  variant?: number;
  children?: ReactNode;
}

const Blob = ({ size, color, variant = 0, children }: BlobProps) => (
  <View
    style={{ width: size, height: size }}
    className="items-center justify-center"
  >
    <Svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ position: "absolute" }}
    >
      <Path d={SHAPES[variant % SHAPES.length]} fill={color} />
    </Svg>
    {children}
  </View>
);

export default Blob;
