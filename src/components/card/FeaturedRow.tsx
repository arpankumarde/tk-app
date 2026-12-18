import CardGrid from "@/components/card/CardGrid";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

const FeaturedRow = ({ title, children }: { title: string; children: ReactNode }) => (
  <View className="mb-6 rounded-3xl bg-primary-tint p-3 dark:bg-primary-night">
    <Text className="px-1 pt-1 text-lg font-extrabold text-ink dark:text-white">{title}</Text>
    <Text className="mb-3 mt-0.5 px-1 text-[13px] text-ink-soft dark:text-night-soft">
      Hand-picked by the Testkart team
    </Text>
    <CardGrid>{children}</CardGrid>
  </View>
);

export default FeaturedRow;
