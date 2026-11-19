import Doodle, { type DoodleName } from "@/components/Doodle";
import {
  KindTint,
  themeColors,
  tintColors,
  type ContentKind,
} from "@/constants/theme";
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import React from "react";
import { FlatList, Text, TouchableOpacity, View } from "react-native";

const KIND_DOODLE: Record<ContentKind, DoodleName> = {
  test: "star",
  bundle: "sparkle",
  course: "asterisk",
  note: "squiggle",
  live: "sparkle",
  teacher: "star",
};

interface HomeRailProps<T> {
  title: string;
  kind: ContentKind;
  viewAllHref?: string;
  data: T[];
  keyExtractor: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => React.ReactElement;
}

function HomeRail<T>({
  title,
  kind,
  viewAllHref,
  data,
  keyExtractor,
  renderItem,
}: HomeRailProps<T>) {
  const { colorScheme } = useColorScheme();
  const accent = themeColors(colorScheme).accentText;
  const tint = tintColors(KindTint[kind], colorScheme);

  if (!data || data.length === 0) return null;

  return (
    <View className="pb-9">
      <View className="flex-row items-end justify-between px-5 mb-3">
        <View className="flex-row items-center flex-shrink">
          <Text className="text-[22px] font-extrabold text-ink dark:text-white flex-shrink">
            {title}
          </Text>
          <View className="ml-1.5 -mt-3">
            <Doodle name={KIND_DOODLE[kind]} color={tint.fg} size={18} rotate={-12} />
          </View>
        </View>
        {viewAllHref && (
          <TouchableOpacity
            onPress={() => router.push(viewAllHref as any)}
            className="flex-row items-center pb-1"
          >
            <Text className="text-primary-deep dark:text-primary-light font-bold text-sm mr-0.5">
              View all
            </Text>
            <Feather name="chevron-right" size={16} color={accent} />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={data}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={keyExtractor}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
        renderItem={({ item, index }) => renderItem(item, index)}
      />
    </View>
  );
}

export default HomeRail;
