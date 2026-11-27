import { useAuth } from "@/context/AuthContext";
import { useGoogleLink } from "@/hooks/useGoogleLink";
import Ionicons from "@react-native-vector-icons/ionicons";
import {
  ActivityIndicator,
  Alert,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// As on the web, Google is offered only while the account has no email; once
// linked, the Google email shows as verified in the Email row above.
export default function GoogleLink() {
  const { user } = useAuth();
  const { linking, linkGoogle } = useGoogleLink();

  if (!user || user.email) return null;

  const onPress = async () => {
    const result = await linkGoogle();
    if (result.status === "linked") {
      Alert.alert("Google connected", "Your Google email is now on your account.");
    } else if (result.status === "error") {
      Alert.alert("Could not connect Google", result.message);
    }
  };

  return (
    <View className="flex-row items-center p-5 border-b border-line dark:border-night-line">
      <View className="w-10 h-10 rounded-xl bg-sky-tint dark:bg-night-raised items-center justify-center mr-4">
        <Ionicons name="logo-google" size={18} color="#2E598A" />
      </View>
      <View className="flex-1">
        <Text className="text-xs font-bold text-ink-soft dark:text-night-soft uppercase tracking-widest mb-0.5">
          Google
        </Text>
        <Text className="text-xs text-ink-soft dark:text-night-soft">
          Add your Google email for order updates and easy sign-in.
        </Text>
        <TouchableOpacity
          onPress={onPress}
          disabled={linking}
          accessibilityRole="button"
          className={`self-start px-3 py-1.5 rounded-lg mt-2 flex-row items-center ${
            linking ? "bg-line dark:bg-night-raised" : "bg-primary-deep"
          }`}
        >
          {linking ? (
            <ActivityIndicator size="small" color="#3A9590" />
          ) : (
            <Text className="text-white font-bold text-xs">
              Connect with Google
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}
