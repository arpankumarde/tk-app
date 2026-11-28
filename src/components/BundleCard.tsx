import { GoButton, KindChip, TeacherLine, Thumb } from "@/components/card/CardBits";
import FactStrip from "@/components/card/FactStrip";
import OfferPrice, { inr } from "@/components/card/OfferPrice";
import ContentCover from "@/components/card/ContentCover";
import type { BundleListItem } from "@/types/bundle";
import { router } from "expo-router";
import { memo } from "react";
import { Text, TouchableOpacity, View } from "react-native";

interface BundleCardProps {
  bundle: BundleListItem;
  /** "rail" is the compact card of the horizontal home rails; "grid" is the same card filling a grid cell. */
  variant?: "list" | "rail" | "grid";
  hideTeacher?: boolean;
}

export const bundleSavings = (price: number, originalPrice: number) => {
  const savings = Math.max(0, (originalPrice || 0) - (price || 0));
  const percent =
    originalPrice > 0 ? Math.round((savings / originalPrice) * 100) : 0;
  return { savings, percent };
};

const BundleCard = ({ bundle, variant = "list", hideTeacher = false }: BundleCardProps) => {
  const { savings } = bundleSavings(bundle.price, bundle.originalPrice);
  const itemCount = bundle.itemCount ?? 0;
  const itemLabel = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
  const open = () => router.push(`/bundles/${bundle.slug}` as any);

  if (variant !== "list") {
    const fill = variant === "grid";
    return (
      <TouchableOpacity
        onPress={open}
        activeOpacity={0.9}
        className={`${fill ? "flex-1" : "w-[188px]"} bg-white dark:bg-night-raised rounded-2xl p-2.5 border border-line dark:border-night-line`}
      >
        {bundle.thumbnailUrl ? (
          <Thumb uri={bundle.thumbnailUrl} rounded="rounded-lg" />
        ) : (
          <ContentCover size={fill ? "grid" : "rail"} seed={bundle.id} kind="bundle" title={bundle.title} label={fill ? itemLabel : `Bundle · ${itemLabel}`} />
        )}
        <View className={`px-0.5 pt-2.5 ${fill ? "flex-1" : ""}`}>
          {bundle.thumbnailUrl ? (
            <>
              <View className="flex-row mb-1.5">
                <KindChip label={`Bundle · ${itemLabel}`} tint="bundle" />
              </View>
              <Text
                numberOfLines={2}
                className="text-sm font-extrabold text-ink dark:text-white leading-[18px] h-9"
              >
                {bundle.title}
              </Text>
            </>
          ) : null}
          <View className={bundle.thumbnailUrl ? "mt-1.5 mb-2.5" : "mb-2.5"}>
            <TeacherLine name={bundle.teacherName} verified={bundle.teacherIsVerified} tint="bundle" small />
          </View>
          {fill ? <View className="flex-1" /> : null}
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
        <>
          <ContentCover seed={bundle.id} kind="bundle" title={bundle.title} />
          {hideTeacher ? null : (
            <View className="px-1 mt-3">
              <TeacherLine
                name={bundle.teacherName}
                avatarUrl={bundle.teacherAvatarUrl}
                verified={bundle.teacherIsVerified}
                tint="bundle"
              />
            </View>
          )}
        </>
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
