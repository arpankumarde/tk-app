import Blob from "@/components/Blob";
import { KindTint, tintColors, type ContentKind, type TintName } from "@/constants/theme";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

const KIND: Record<ContentKind, { icon: FeatherIconName; label: string }> = {
  note: { icon: "book-open", label: "Study material" },
  test: { icon: "clipboard", label: "Test series" },
  course: { icon: "play-circle", label: "Course" },
  live: { icon: "radio", label: "Live" },
  bundle: { icon: "package", label: "Bundle" },
  teacher: { icon: "user", label: "Educator" },
};

const PALETTE: TintName[] = ["butter", "mint", "lavender", "peach", "sky", "rose"];

export const paletteFor = (seed: number | string) => {
  const n =
    typeof seed === "number"
      ? Math.abs(Math.trunc(seed))
      : [...seed].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return PALETTE[n % PALETTE.length];
};

export type CoverSize = "mini" | "rail" | "grid" | "card" | "hero";

// mini: no title, fills the height its parent gives it. rail: fixed height for horizontal rails.
// grid: rail look that grows with a grid cell. card: full-width list card. hero: top of a detail page.
const SIZES = {
  mini: { pad: "p-2.5", round: "rounded-none", box: "w-8 h-8 rounded-lg", icon: 15, pill: "ml-2 px-2 py-0.5", pillText: "text-[9px] tracking-wider", title: "", blob: 90, wave: 30, frame: {} },
  rail: { pad: "p-3", round: "rounded-lg", box: "w-8 h-8 rounded-lg", icon: 15, pill: "ml-2 px-2 py-0.5", pillText: "text-[9px] tracking-wider", title: "mt-2.5 text-[15px] leading-[19px]", blob: 96, wave: 30, frame: { height: 156 } },
  grid: { pad: "p-3", round: "rounded-lg", box: "w-8 h-8 rounded-lg", icon: 15, pill: "ml-2 px-2 py-0.5", pillText: "text-[9px] tracking-normal", title: "mt-2.5 text-[14px] leading-[18px]", blob: 90, wave: 30, frame: { minHeight: 136 } },
  card: { pad: "p-4", round: "rounded-xl", box: "w-11 h-11 rounded-xl", icon: 20, pill: "ml-3 px-3 py-1", pillText: "text-[11px] tracking-widest", title: "mt-4 text-[19px] leading-[25px]", blob: 130, wave: 40, frame: { minHeight: 170 } },
  hero: { pad: "p-5", round: "rounded-2xl", box: "w-14 h-14 rounded-2xl", icon: 26, pill: "ml-3 px-3.5 py-1.5", pillText: "text-xs tracking-widest", title: "mt-5 text-[26px] leading-[33px]", blob: 190, wave: 52, frame: { minHeight: 210 } },
} as const;

// Stands in for a thumbnail when content has none (study notes never do).
const ContentCover = ({
  kind,
  title,
  label,
  seed,
  stat,
  size = "card",
}: {
  kind: ContentKind;
  title?: string;
  label?: string | null;
  /** Picks the colour, so each item keeps its own. Without it the kind's colour is used. */
  seed?: number | string;
  /** A short fact shown at the bottom, for example "266 pages". Not shown on mini, rail or grid. */
  stat?: string | null;
  size?: CoverSize;
}) => {
  const { colorScheme } = useColorScheme();
  const tint = seed == null ? null : paletteFor(seed);
  const c = tintColors(tint ?? KindTint[kind], colorScheme);
  const meta = KIND[kind];
  const s = SIZES[size];
  const showStat = !!stat && (size === "card" || size === "hero");

  return (
    <View
      className={`w-full overflow-hidden ${s.round} ${s.pad} ${size === "mini" ? "h-full" : "border"}`}
      style={{ backgroundColor: c.bg, borderColor: c.blob, ...s.frame }}
    >
      <View pointerEvents="none" style={{ position: "absolute", right: -s.blob * 0.28, bottom: -s.blob * 0.34 }}>
        <Blob size={s.blob} variant={typeof seed === "number" ? seed : 0} color={c.blob} />
      </View>

      <View className="flex-row items-start justify-between">
        <View
          className={`${s.box} items-center justify-center bg-white dark:bg-night-raised border-[1.5px]`}
          style={{ borderColor: c.fg }}
        >
          <Feather name={meta.icon} size={s.icon} color={c.fg} />
        </View>
        <View
          className={`${s.pill} flex-shrink rounded-full bg-white dark:bg-night-raised border-[1.5px]`}
          style={{ borderColor: c.fg }}
        >
          <Text numberOfLines={1} className={`${s.pillText} font-extrabold uppercase`} style={{ color: c.fg }}>
            {label || meta.label}
          </Text>
        </View>
      </View>

      {title && size !== "mini" ? (
        <Text
          numberOfLines={size === "hero" ? 4 : 3}
          className={`${s.title} font-extrabold text-ink dark:text-white`}
        >
          {title}
        </Text>
      ) : null}

      <View className={size === "card" || size === "hero" ? "flex-1 min-h-3" : "flex-1 min-h-1"} />
      <View className="flex-row items-end justify-between">
        {showStat ? (
          <View className="px-2.5 py-1 rounded-md bg-white dark:bg-night-raised">
            <Text className={`${size === "hero" ? "text-sm" : "text-xs"} font-extrabold`} style={{ color: c.fg }}>
              {stat}
            </Text>
          </View>
        ) : (
          <View />
        )}
        <Svg width={s.wave} height={s.wave * 0.3} viewBox="0 0 40 12">
          <Path
            d="M2 6 Q 7 1, 12 6 T 22 6 T 32 6 T 38 6"
            stroke={c.fg}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </View>
    </View>
  );
};

export default ContentCover;
