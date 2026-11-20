import { KindTint, tintColors, type ContentKind, type TintName } from "@/constants/theme";
import Blob from "@/components/Blob";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { useColorScheme } from "nativewind";
import { Image, Text, View } from "react-native";

type Tone = TintName | ContentKind;
const toneColors = (tone: Tone, scheme: string | undefined) =>
  tintColors(tone in KindTint ? KindTint[tone as ContentKind] : (tone as TintName), scheme);

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "TE";

export const TeacherLine = ({
  name,
  avatarUrl,
  verified,
  tint,
  small = false,
}: {
  name?: string | null;
  avatarUrl?: string | null;
  verified?: boolean;
  tint: Tone;
  small?: boolean;
}) => {
  const { colorScheme } = useColorScheme();
  const c = toneColors(tint, colorScheme);
  const display = name || "Testkart Expert";
  const box = small ? "w-4 h-4" : "w-6 h-6";

  return (
    <View className="flex-row items-center">
      {small ? null : (
        <View
          className={`${box} rounded-full items-center justify-center overflow-hidden mr-2 border border-line dark:border-night-line`}
          style={{ backgroundColor: c.bg }}
        >
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} className="w-full h-full" />
          ) : (
            <Text className="text-[9px] font-extrabold" style={{ color: c.fg }}>
              {initialsOf(display)}
            </Text>
          )}
        </View>
      )}
      <Text
        numberOfLines={1}
        className={`${small ? "text-[11px]" : "text-[13px]"} font-semibold text-ink-soft dark:text-night-soft flex-shrink`}
      >
        {display}
      </Text>
      {verified ? (
        <MaterialIcons name="verified" size={small ? 11 : 13} color="#1E6B4F" style={{ marginLeft: 3 }} />
      ) : null}
    </View>
  );
};

export const KindChip = ({ label, tint }: { label: string; tint: Tone }) => {
  const { colorScheme } = useColorScheme();
  const c = toneColors(tint, colorScheme);
  return (
    <View className="px-2 py-0.5 rounded-md flex-shrink" style={{ backgroundColor: c.bg }}>
      <Text numberOfLines={1} className="text-[11px] font-extrabold" style={{ color: c.fg }}>
        {label}
      </Text>
    </View>
  );
};

export const RatingInline = ({
  rating,
  count,
  small = false,
}: {
  rating?: number | string | null;
  count?: number | null;
  small?: boolean;
}) => {
  const value = rating == null ? 0 : Number(rating);
  if (!(value > 0) || !count) return null;
  return (
    <View className="flex-row items-center">
      <MaterialIcons name="star" size={small ? 12 : 14} color="#C77C02" />
      <Text className={`${small ? "text-[11px]" : "text-[13px]"} ml-0.5 font-extrabold text-ink dark:text-white`}>
        {value.toFixed(1)}
      </Text>
      <Text className={`${small ? "text-[11px]" : "text-xs"} ml-1 text-ink-soft dark:text-night-soft`}>
        ({count.toLocaleString("en-IN")})
      </Text>
    </View>
  );
};

export const GoButton = () => (
  <View className="w-10 h-10 rounded-full bg-primary-deep items-center justify-center">
    <Feather name="arrow-right" size={18} color="#FFFFFF" />
  </View>
);

export const Thumb = ({ uri, rounded = "rounded-xl" }: { uri: string; rounded?: string }) => (
  <View className={`aspect-video w-full ${rounded} overflow-hidden bg-sand dark:bg-night border border-line dark:border-night-line`}>
    <Image source={{ uri }} className="w-full h-full" resizeMode="cover" />
  </View>
);

export const ArtTile = ({
  tint,
  icon,
  caption,
  variant = 0,
}: {
  tint: Tone;
  icon: FeatherIconName;
  caption?: string | null;
  variant?: number;
}) => {
  const { colorScheme } = useColorScheme();
  const c = toneColors(tint, colorScheme);
  return (
    <View
      className="w-[76px] h-[92px] rounded-xl items-center justify-center"
      style={{ backgroundColor: c.bg }}
    >
      <Blob size={50} variant={variant} color={c.blob}>
        <Feather name={icon} size={20} color={c.fg} />
      </Blob>
      {caption ? (
        <Text numberOfLines={1} className="text-[10px] font-extrabold mt-1 px-1" style={{ color: c.fg }}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
};
