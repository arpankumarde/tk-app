import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { Text, View } from "react-native";

type Props = {
  text: string | null | undefined;
};

const clean = (s: string) =>
  s
    .replace(/^\s*disclaimer\s*:\s*/i, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const DisclaimerNote = ({ text }: Props) => {
  const { colorScheme } = useColorScheme();
  if (!text || !clean(text)) return null;

  return (
    <View className="mx-5 mb-8 rounded-xl border border-line dark:border-night-line bg-sand dark:bg-night-raised p-4">
      <View className="flex-row items-center mb-2">
        <Feather
          name="info"
          size={15}
          color={colorScheme === "dark" ? "#A9B0C2" : "#4A5063"}
        />
        <Text className="ml-2 text-xs font-extrabold uppercase tracking-wider text-ink-soft dark:text-night-soft">
          Disclaimer
        </Text>
      </View>
      <Text className="text-[13px] leading-5 text-ink-soft dark:text-night-soft">
        {clean(text)}
      </Text>
    </View>
  );
};

export default DisclaimerNote;
