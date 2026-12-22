import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import DetailHeader from "@/components/DetailHeader";
import BottomTabs from "@/components/BottomTabs";
import PurchasedProductCard from "../_components/PurchasedProductCard";
import { PurchasedProduct } from "../types";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const PAGE_LIMIT = 20;

export default function PurchasedProductsScreen() {
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();

  const [products, setProducts] = useState<PurchasedProduct[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(!!token);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const fetchProducts = useCallback(
    async (pageNum: number, append: boolean) => {
      if (!token) return;

      try {
        if (append) setLoadingMore(true);
        else setLoading(true);

        const response = await fetch(
          `${BASE_URL}/_api/student/shop/purchases?page=${pageNum}&limit=${PAGE_LIMIT}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        if (!response.ok) throw new Error("Failed to fetch purchases");

        const data = await response.json();
        const payload = data.json || data;
        const purchases: PurchasedProduct[] = payload.purchases || [];

        if (append) {
          setProducts((prev) => [...prev, ...purchases]);
        } else {
          setProducts(purchases);
        }

        setHasMore(purchases.length === PAGE_LIMIT);
      } catch (error) {
        console.error("Error fetching purchased products:", error);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [token],
  );

  useEffect(() => {
    fetchProducts(1, false);
  }, [fetchProducts]);

  const loadMore = () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setPage(nextPage);
    fetchProducts(nextPage, true);
  };

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
      />
      <DetailHeader title="My notes" />

      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        <View className="px-4 pt-5">
          {loading ? (
            <View key="loading" className="py-20 items-center justify-center">
              <ActivityIndicator color="#3A9590" size="large" />
            </View>
          ) : products.length > 0 ? (
            <>
              {products.map((product) => (
                <PurchasedProductCard
                  key={product.purchaseId}
                  product={product}
                />
              ))}

              {hasMore && (
                <TouchableOpacity
                  onPress={loadMore}
                  disabled={loadingMore}
                  className="bg-sand dark:bg-night-raised h-12 rounded-full items-center justify-center mb-4"
                >
                  {loadingMore ? (
                    <ActivityIndicator color="#3A9590" />
                  ) : (
                    <Text className="text-ink dark:text-white font-semibold text-sm">
                      Show more
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </>
          ) : (
            <View className="items-center rounded-3xl bg-sand dark:bg-night-raised px-6 py-10">
              <View className="w-14 h-14 rounded-2xl bg-white dark:bg-night items-center justify-center">
                <Feather name="book-open" size={24} color="#3A9590" />
              </View>
              <Text className="mt-4 text-base font-semibold text-ink dark:text-white">
                No notes yet
              </Text>
            </View>
          )}
        </View>

        <View className="h-10" />
      </ScrollView>

      <BottomTabs />
    </SafeAreaView>
  );
}
