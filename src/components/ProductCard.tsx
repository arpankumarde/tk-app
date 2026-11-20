import { memo } from "react";
import { View, Text, Image, TouchableOpacity } from "react-native";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { router } from "expo-router";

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
  };
}

const formatInr = (amount: number) => amount.toLocaleString("en-IN");

const ProductCard = ({ product }: ProductCardProps) => {
  const price = product.price ?? 0;
  const salePrice =
    typeof product.discountPrice === "number" && product.discountPrice < price
      ? product.discountPrice
      : price;
  const isFree = salePrice === 0;
  const hasRatings = (product.ratingsCount ?? 0) > 0;
  const facts = [
    product.category,
    product.pageCount ? `${product.pageCount} pages` : null,
    (product.fileCount ?? 0) > 1 ? `${product.fileCount} files` : null,
    product.totalPurchases ? `${product.totalPurchases.toLocaleString("en-IN")} bought` : null,
  ].filter(Boolean);
  const ratingDisplay =
    typeof product.rating === "number"
      ? Number.isInteger(product.rating)
        ? String(product.rating)
        : product.rating.toFixed(1)
      : null;
  const displayAuthor = product.teacherName || "Testkart Expert";
  const teacherInitials =
    displayAuthor
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "TE";

  const handlePress = () => {
    router.push(`/product/${product.slug}` as any);
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.9}
      className="bg-white dark:bg-night-raised rounded-xl overflow-hidden mb-6 border border-line dark:border-night-line"
    >
      {/* Post Header: teacher avatar + name */}
      <View className="flex-row items-center px-5 pt-4 pb-3">
        <View className="w-9 h-9 rounded-full bg-butter-tint dark:bg-butter-night items-center justify-center overflow-hidden mr-3">
          {product.teacherAvatar ? (
            <Image
              source={{ uri: product.teacherAvatar }}
              className="w-full h-full"
            />
          ) : (
            <Text className="text-butter dark:text-butter-light text-xs font-extrabold">
              {teacherInitials}
            </Text>
          )}
        </View>
        <View className="flex-row items-center flex-1">
          <Text
            className="text-ink dark:text-white font-bold text-sm"
            numberOfLines={1}
          >
            {displayAuthor}
          </Text>
          {product.teacherIsVerified && (
            <MaterialIcons
              name="verified"
              size={14}
              color="#22C55E"
              style={{ marginLeft: 4 }}
            />
          )}
        </View>
      </View>

      {/* Title */}
      <Text
        className="text-lg font-extrabold text-ink dark:text-white px-5 mb-4 leading-6"
        numberOfLines={2}
      >
        {product.title}
      </Text>
      {facts.length > 0 && (
        <Text className="text-xs text-ink-soft dark:text-night-soft px-5 -mt-2 mb-4" numberOfLines={1}>
          {facts.join(" · ")}
        </Text>
      )}

      {/* Footer: views / rating (left) — price (right) */}
      <View className="flex-row items-center justify-between px-5 py-4 border-t border-line dark:border-night-line">
        <View className="flex-row items-center">
          {hasRatings && (
            <View className="flex-row items-center">
              <Feather name="star" size={13} color="#B86E00" />
              <Text className="ml-1 text-ink dark:text-white text-sm font-extrabold">
                {ratingDisplay}
              </Text>
              <Text className="ml-1 text-ink-soft dark:text-night-soft text-xs">
                ({product.ratingsCount})
              </Text>
            </View>
          )}
        </View>

        <View className="flex-row items-baseline">
          {salePrice < price && (
            <Text className="mr-2 text-ink-soft dark:text-night-soft text-sm font-bold line-through">
              ₹{formatInr(price)}
            </Text>
          )}
          <Text
            className="text-ink dark:text-white text-lg font-extrabold"
          >
            {isFree ? "Free" : `₹${formatInr(salePrice)}`}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(ProductCard);
