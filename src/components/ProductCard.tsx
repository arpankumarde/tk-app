import { ArtTile, GoButton, KindChip, RatingInline, TeacherLine } from "@/components/card/CardBits";
import FactStrip, { type Fact } from "@/components/card/FactStrip";
import OfferPrice from "@/components/card/OfferPrice";
import { router } from "expo-router";
import { memo } from "react";
import { Text, TouchableOpacity, View } from "react-native";

interface ProductCardProps {
  product: {
    id: number;
    title: string;
    slug: string;
    price: number;
    discountPrice?: number | null;
    teacherName?: string;
    teacherAvatar?: string | null;
    teacherIsVerified?: boolean;
    rating?: number | null;
    ratingsCount?: number;
    views?: number;
    pageCount?: number | null;
    fileCount?: number | null;
    totalPurchases?: number | null;
    category?: string | null;
    examName?: string | null;
    language?: string | null;
  };
  hideTeacher?: boolean;
}

const ProductCard = ({ product, hideTeacher = false }: ProductCardProps) => {
  const listPrice = product.price ?? 0;
  const price =
    typeof product.discountPrice === "number" && product.discountPrice < listPrice
      ? product.discountPrice
      : listPrice;
  const pages = product.pageCount ?? 0;
  const files = product.fileCount ?? 0;
  const bought = product.totalPurchases ?? 0;

  return (
    <TouchableOpacity
      onPress={() => router.push(`/product/${product.slug}` as any)}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-2xl mb-5 p-4 border border-line dark:border-night-line"
    >
      <View className="flex-row">
        <ArtTile
          tint="note"
          icon="file-text"
          caption={pages > 0 ? `${pages} pages` : null}
          variant={product.id}
        />

        <View className="flex-1 ml-3.5">
          <View className="flex-row items-center justify-between mb-1.5">
            <View className="flex-row flex-1 mr-2">
              <KindChip label={product.category || "Study notes"} tint="note" />
            </View>
            <RatingInline rating={product.rating} count={product.ratingsCount} small />
          </View>
          <Text numberOfLines={3} className="text-[15px] leading-5 font-extrabold text-ink dark:text-white">
            {product.title}
          </Text>
          {hideTeacher ? null : (
            <View className="mt-1.5">
              <TeacherLine
                name={product.teacherName}
                verified={product.teacherIsVerified}
                tint="note"
                small
              />
            </View>
          )}
        </View>
      </View>

      <View className="mt-3">
        <FactStrip
          facts={([
            !!product.examName && { icon: "target", label: product.examName },
            files > 1 && { icon: "folder", label: `${files} files` },
            bought > 0 && { icon: "shopping-bag", label: `${bought.toLocaleString("en-IN")} bought` },
            !!product.language && !(files > 1 && bought > 0) && { icon: "globe", label: product.language },
          ] as (Fact | false)[]).filter(Boolean).slice(0, 3)}
        />
      </View>

      <View className="flex-row items-end justify-between mt-3 pt-3 border-t border-line dark:border-night-line">
        <OfferPrice price={price} listPrice={listPrice} />
        <GoButton />
      </View>
    </TouchableOpacity>
  );
};

export default memo(ProductCard);
