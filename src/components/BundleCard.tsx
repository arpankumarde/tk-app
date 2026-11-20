import Blob from "@/components/Blob";
import { ArtTile, GoButton, KindChip, TeacherLine, Thumb } from "@/components/card/CardBits";
import FactStrip from "@/components/card/FactStrip";
import OfferPrice, { inr } from "@/components/card/OfferPrice";
import { tintColors } from "@/constants/theme";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import type { BundleListItem } from "@/types/bundle";
import { router } from "expo-router";
import { memo } from "react";
import { Text, TouchableOpacity, View } from "react-native";

interface BundleCardProps {
  bundle: BundleListItem;
  /** "rail" is the compact variant used in horizontal home rails. */
  variant?: "list" | "rail";
  hideTeacher?: boolean;
}

export const bundleSavings = (price: number, originalPrice: number) => {
  const savings = Math.max(0, (originalPrice || 0) - (price || 0));
  const percent =
    originalPrice > 0 ? Math.round((savings / originalPrice) * 100) : 0;
  return { savings, percent };
};

const BundleCard = ({ bundle, variant = "list", hideTeacher = false }: BundleCardProps) => {
  const { colorScheme } = useColorScheme();
  const tint = tintColors("sky", colorScheme);
  const { savings } = bundleSavings(bundle.price, bundle.originalPrice);
  const itemCount = bundle.itemCount ?? 0;
  const itemLabel = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
  const open = () => router.push(`/bundles/${bundle.slug}` as any);

  if (variant === "rail") {
    return (
      <TouchableOpacity
        onPress={open}
        activeOpacity={0.9}
        className="w-[188px] bg-white dark:bg-night-raised rounded-2xl p-2.5 border border-line dark:border-night-line"
      >
        {bundle.thumbnailUrl ? (
          <Thumb uri={bundle.thumbnailUrl} rounded="rounded-lg" />
        ) : (
          <View className="aspect-video w-full rounded-lg items-center justify-center" style={{ backgroundColor: tint.bg }}>
            <Blob size={58} variant={bundle.id} color={tint.blob}>
              <Feather name="package" size={22} color={tint.fg} />
            </Blob>
          </View>
        )}
        <View className="px-0.5 pt-2.5">
          <View className="flex-row mb-1.5">
            <KindChip label={`Bundle · ${itemLabel}`} tint="bundle" />
          </View>
          <Text
            numberOfLines={2}
            className="text-sm font-extrabold text-ink dark:text-white leading-[18px] h-9"
          >
            {bundle.title}
          </Text>
          <View className="mt-1.5 mb-2.5">
            <TeacherLine name={bundle.teacherName} verified={bundle.teacherIsVerified} tint="bundle" small />
          </View>
          <OfferPrice price={bundle.price} listPrice={bundle.originalPrice} size="sm" reserveBadge />
        </View>
      </TouchableOpacity>
    );
  }

  const head = (
    <>
      <View className="flex-row mb-2">
        <KindChip label="Bundle" tint="bundle" />
      </View>
      <Text numberOfLines={3} className="text-[17px] leading-6 font-extrabold text-ink dark:text-white">
        {bundle.title}
      </Text>
      {hideTeacher ? null : (
        <View className="mt-2">
          <TeacherLine
            name={bundle.teacherName}
            avatarUrl={bundle.teacherAvatarUrl}
            verified={bundle.teacherIsVerified}
            tint="bundle"
          />
        </View>
      )}
    </>
  );

  return (
    <TouchableOpacity
      onPress={open}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-2xl mb-5 p-3 border border-line dark:border-night-line"
    >
      {bundle.thumbnailUrl ? (
        <>
          <Thumb uri={bundle.thumbnailUrl} />
          <View className="px-1 pt-3">{head}</View>
        </>
      ) : (
        <View className="flex-row p-1">
          <ArtTile tint="bundle" icon="package" caption={itemLabel} variant={bundle.id} />
          <View className="flex-1 ml-3.5">{head}</View>
        </View>
      )}

      <View className="px-1">
        <View className="mt-3">
          <FactStrip
            facts={[
              { icon: "package", label: `${itemLabel} inside` },
              savings > 0 && { icon: "tag", label: `Save ${inr(savings)}`, highlight: true },
              { icon: "zap", label: "One checkout" },
            ]}
          />
        </View>

        <View className="flex-row items-end justify-between mt-3 pt-3 border-t border-line dark:border-night-line">
          <OfferPrice price={bundle.price} listPrice={bundle.originalPrice} />
          <GoButton />
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(BundleCard);
