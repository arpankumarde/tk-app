import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { ActivityIndicator, Text, TouchableOpacity } from "react-native";

type Props = {
  following: boolean;
  busy?: boolean;
  onPress: () => void;
};

const FollowButton = ({ following, busy = false, onPress }: Props) => {
  const { colorScheme } = useColorScheme();
  const accent = colorScheme === "dark" ? "#86D0CA" : "#1F5C63";

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={busy}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityState={{ selected: following, busy }}
      className={`h-10 px-4 rounded-lg flex-row items-center justify-center ${
        following
          ? "border border-line dark:border-night-line bg-white dark:bg-night-raised"
          : "bg-primary-deep"
      }`}
    >
      {busy ? (
        <ActivityIndicator size="small" color={following ? accent : "#FFFFFF"} />
      ) : (
        <>
          <Feather name={following ? "check" : "plus"} size={15} color={following ? accent : "#FFFFFF"} />
          <Text
            className={`ml-1.5 font-bold ${
              following ? "text-primary-deep dark:text-primary-light" : "text-white"
            }`}
          >
            {following ? "Following" : "Follow"}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
};

export default FollowButton;
