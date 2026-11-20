import type { ReactNode } from "react";
import { Text, TouchableOpacity, View } from "react-native";

type Props = {
  title: string;
  subtitle?: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
};

const DetailSection = ({ title, subtitle, action, children }: Props) => (
  <View className="px-5 mb-9">
    <View className="flex-row items-end justify-between mb-4">
      <View className="flex-1 pr-3">
        <Text className="text-xl font-extrabold text-ink dark:text-white">
          {title}
        </Text>
        {subtitle ? (
          <Text className="text-sm text-ink-soft dark:text-night-soft mt-1">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? (
        <TouchableOpacity onPress={action.onPress} hitSlop={8}>
          <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
            {action.label}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
    {children}
  </View>
);

export default DetailSection;
