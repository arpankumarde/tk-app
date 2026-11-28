import { GoButton, KindChip, TeacherLine, Thumb } from "@/components/card/CardBits";
import ContentCover from "@/components/card/ContentCover";
import OfferPrice from "@/components/card/OfferPrice";
import type { ContentKind } from "@/constants/theme";
import type { OrgCatalogueItem, OrgCatalogueKind } from "@/types/organisation";
import { router } from "expo-router";
import { memo } from "react";
import { Text, TouchableOpacity, View } from "react-native";

export const CATALOGUE_KINDS: {
  kind: OrgCatalogueKind;
  label: string;
  chip: string;
  tint: ContentKind;
  route: string;
}[] = [
  { kind: "course", label: "Courses", chip: "Course", tint: "course", route: "/course/" },
  { kind: "test", label: "Mock Tests", chip: "Mock test", tint: "test", route: "/tests/" },
  { kind: "live_test", label: "Live Tests", chip: "Live test", tint: "live", route: "/live/" },
  { kind: "product", label: "Study Notes", chip: "Study notes", tint: "note", route: "/product/" },
  { kind: "bundle", label: "Bundles", chip: "Bundle", tint: "bundle", route: "/bundles/" },
];

const CatalogueCard = ({ item }: { item: OrgCatalogueItem }) => {
  const meta = CATALOGUE_KINDS.find((k) => k.kind === item.kind) ?? CATALOGUE_KINDS[0];
  const offer = item.couponOffer?.finalPrice;
  const sale =
    typeof item.discountPrice === "number" && item.discountPrice < item.price
      ? item.discountPrice
      : item.price;
  const price = typeof offer === "number" && offer < sale ? offer : sale;
  const noteCover = !item.thumbnailUrl;

  return (
    <TouchableOpacity
      onPress={() => router.push(`${meta.route}${item.slug}` as any)}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-2xl mb-5 p-3 border border-line dark:border-night-line"
    >
      {noteCover ? (
        <ContentCover seed={item.id} kind={meta.tint} title={item.title} label={item.examName || meta.chip} />
      ) : (
        <Thumb uri={item.thumbnailUrl!} />
      )}

      <View className="px-1 pt-3">
        {noteCover ? null : (
          <>
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center flex-1 mr-3">
                <KindChip label={item.examName || meta.chip} tint={meta.tint} />
              </View>
            </View>

            <Text numberOfLines={2} className="text-[17px] leading-6 font-extrabold text-ink dark:text-white">
              {item.title}
            </Text>
          </>
        )}

        <View className={noteCover ? "" : "mt-2"}>
          <TeacherLine
            name={item.teacherName}
            avatarUrl={item.teacherAvatarUrl}
            verified={item.teacherIsVerified}
            tint={meta.tint}
          />
        </View>

        <View className="flex-row items-end justify-between mt-3 pt-3 border-t border-line dark:border-night-line">
          <OfferPrice price={price} listPrice={item.price} />
          <GoButton />
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(CatalogueCard);
