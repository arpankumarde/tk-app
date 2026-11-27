import { STAR_COLOR } from "@/components/detail/Stars";
import { SocialApiError } from "@/components/teacher/api";
import { useAuth } from "@/context/AuthContext";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { submitOrgReview } from "./api";

const MAX_LENGTH = 2000;
const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

type Props = {
  visible: boolean;
  onClose: () => void;
  organizationId: string;
  orgName: string;
  initialRating?: number;
  initialText?: string | null;
  onSubmitted: () => void;
};

const OrgReviewSheet = ({
  visible,
  onClose,
  organizationId,
  orgName,
  initialRating = 0,
  initialText,
  onSubmitted,
}: Props) => {
  const { token, invalidateSession } = useAuth();
  const { colorScheme } = useColorScheme();
  const starColor = colorScheme === "dark" ? STAR_COLOR.dark : STAR_COLOR.light;
  const [rating, setRating] = useState(initialRating);
  const [text, setText] = useState(initialText ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (submitting) return;
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (!token || rating < 1) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitOrgReview(token, organizationId, rating, text.trim() || null);
      onSubmitted();
      onClose();
    } catch (e) {
      if (e instanceof SocialApiError && e.authFailed) {
        await invalidateSession();
        return;
      }
      setError(e instanceof Error ? e.message : "Could not save your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <Pressable className="flex-1 bg-black/50" onPress={close} />
        <View className="bg-paper dark:bg-night-raised rounded-t-3xl px-5 pt-3 pb-8">
          <View className="self-center w-10 h-1 rounded-full bg-line dark:bg-night-line mb-4" />
          <Text className="text-xl font-extrabold text-ink dark:text-white">Rate and review</Text>
          <Text numberOfLines={2} className="text-sm text-ink-soft dark:text-night-soft mt-1">
            {orgName} - your name is never shown.
          </Text>

          <View className="flex-row justify-center mt-6 mb-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <TouchableOpacity
                key={i}
                onPress={() => setRating(i)}
                accessibilityRole="button"
                accessibilityLabel={`${i} star${i > 1 ? "s" : ""}`}
                className="px-1.5"
              >
                <Ionicons name={rating >= i ? "star" : "star-outline"} size={38} color={starColor} />
              </TouchableOpacity>
            ))}
          </View>
          <Text className="text-center text-sm font-bold text-ink dark:text-white h-5 mb-4">
            {rating > 0 ? LABELS[rating] : "Tap a star to rate"}
          </Text>

          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Share your experience (optional)"
            placeholderTextColor={colorScheme === "dark" ? "#A9B0C2" : "#7C8396"}
            multiline
            maxLength={MAX_LENGTH}
            textAlignVertical="top"
            className="min-h-[110px] rounded-xl border border-line dark:border-night-line bg-sand dark:bg-night px-4 py-3 text-[15px] text-ink dark:text-white"
          />

          {error ? (
            <View className="mt-3 rounded-xl border border-rose-blob bg-rose-tint dark:bg-rose-night dark:border-night-line px-4 py-3">
              <Text className="text-sm text-rose dark:text-rose-light">{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            onPress={submit}
            disabled={rating < 1 || submitting}
            className={`mt-4 h-12 rounded-xl items-center justify-center ${rating < 1 ? "bg-line dark:bg-night-line" : "bg-primary-deep"}`}
          >
            {submitting ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text
                className={`font-bold text-base ${rating < 1 ? "text-ink-soft dark:text-night-soft" : "text-white"}`}
              >
                Submit review
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default OrgReviewSheet;
