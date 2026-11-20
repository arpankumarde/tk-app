import { tintColors, type TintName } from "@/constants/theme";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { Text, View } from "react-native";

export type Step = {
  icon: FeatherIconName;
  title: string;
  body: string;
};

type Props = {
  steps: Step[];
  tint: TintName;
};

const HowItWorks = ({ steps, tint }: Props) => {
  const { colorScheme } = useColorScheme();
  const c = tintColors(tint, colorScheme);

  return (
    <View className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised px-4 pt-4">
      {steps.map((step, i) => (
        <View key={step.title} className="flex-row">
          <View className="items-center mr-3">
            <View
              className="w-9 h-9 rounded-full items-center justify-center"
              style={{ backgroundColor: c.bg }}
            >
              <Feather name={step.icon} size={16} color={c.fg} />
            </View>
            {i < steps.length - 1 && (
              <View className="w-px flex-1 bg-line dark:bg-night-line my-1" />
            )}
          </View>
          <View className="flex-1 pb-4">
            <Text className="text-[15px] font-bold text-ink dark:text-white mt-1.5">
              {step.title}
            </Text>
            <Text className="text-sm leading-5 text-ink-soft dark:text-night-soft mt-1">
              {step.body}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
};

export default HowItWorks;
