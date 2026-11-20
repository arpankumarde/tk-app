import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { Fragment } from "react";
import { Text, View } from "react-native";

export type Fact = { icon: FeatherIconName; label: string; highlight?: boolean };

type Props = {
  facts: (Fact | null | false | undefined)[];
  compact?: boolean;
};

// Key numbers for a card. Three facts share one soft tile so they read as a set;
// one or two sit in small left-aligned pills instead of a mostly empty strip.
const FactStrip = ({ facts, compact = false }: Props) => {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const shown = facts.filter(Boolean) as Fact[];
  if (shown.length === 0) return null;
  const iconColor = (f: Fact) =>
    f.highlight ? (dark ? "#8FD3B6" : "#1E6B4F") : dark ? "#A9B0C2" : "#4A5063";

  if (compact) {
    return (
      <View className="flex-row flex-wrap items-center">
        {shown.map((f, i) => (
          <View key={f.label} className={`flex-row items-center ${i > 0 ? "ml-2.5" : ""}`}>
            <Feather name={f.icon} size={11} color={iconColor(f)} />
            <Text
              numberOfLines={1}
              className={`ml-1 text-[11px] font-semibold ${
                f.highlight ? "text-mint dark:text-mint-light" : "text-ink-soft dark:text-night-soft"
              }`}
            >
              {f.label}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  if (shown.length < 3) {
    return (
      <View className="flex-row flex-wrap items-center" style={{ gap: 8 }}>
        {shown.map((f) => (
          <View
            key={f.label}
            className={`flex-row items-center rounded-full px-3 py-1.5 ${
              f.highlight ? "bg-mint-tint dark:bg-mint-night" : "bg-sand dark:bg-night"
            }`}
          >
            <Feather name={f.icon} size={13} color={iconColor(f)} />
            <Text
              numberOfLines={1}
              className={`ml-1.5 text-xs font-bold ${
                f.highlight ? "text-mint dark:text-mint-light" : "text-ink dark:text-white"
              }`}
            >
              {f.label}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View className="flex-row items-center rounded-xl bg-sand dark:bg-night px-1 py-2.5">
      {shown.map((f, i) => (
        <Fragment key={f.label}>
          {i > 0 ? <View className="w-px self-stretch bg-line dark:bg-night-line" /> : null}
          <View className="flex-1 flex-row items-center justify-center px-1.5">
            <Feather
              name={f.icon}
              size={13}
              color={iconColor(f)}
            />
            <Text
              numberOfLines={1}
              className={`ml-1.5 text-xs font-bold flex-shrink ${
                f.highlight ? "text-mint dark:text-mint-light" : "text-ink dark:text-white"
              }`}
            >
              {f.label}
            </Text>
          </View>
        </Fragment>
      ))}
    </View>
  );
};

export default FactStrip;
