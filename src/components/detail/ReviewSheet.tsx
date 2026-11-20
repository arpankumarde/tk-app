import { STAR_COLOR } from "@/components/detail/Stars";
import { useAuth } from "@/context/AuthContext";
import { isAuthError } from "@/utils/authError";
import Feather from "@react-native-vector-icons/feather";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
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

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const MAX_LENGTH = 1000;
const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export type ReviewTarget =
  | { courseId: number }
  | { mockTestId: number }
  | { digitalProductId: number };

type Props = {
  visible: boolean;
  onClose: () => void;
  target: ReviewTarget;
  itemTitle: string;
  initialRating?: number;
  initialText?: string | null;
  onSubmitted: () => void;
};

const errorText = (payload: any): string | null => {
  if (!payload) return null;
  if (typeof payload.error === "string") return payload.error;
  if (Array.isArray(payload.error)) return payload.error[0]?.message ?? null;
  return payload.message ?? null;
};

const ReviewSheet = ({
  visible,
  onClose,
  target,
  itemTitle,
  initialRating = 0,
  initialText,
  onSubmitted,
}: Props) => {
  const { token, invalidateSession } = useAuth();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const starColor = colorScheme === "dark" ? STAR_COLOR.dark : STAR_COLOR.light;
  const [rating, setRating] = useState(initialRating);
  const [text, setText] = useState(initialText ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const close = () => {
    if (submitting) return;
    setError(null);
    setDone(false);
    onClose();
  };

  const submit = async () => {
    if (!token || rating < 1) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/_api/reviews/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          json: {
            ...target,
            rating,
            ...(text.trim() ? { reviewText: text.trim() } : {}),
          },
        }),
      });
      const data = await res.json().catch(() => null);
      const payload = data?.json ?? data;
      if (res.status !== 403 && isAuthError(res.status, payload)) {
        await invalidateSession();
        return;
      }
      if (!res.ok) {
        setError(errorText(payload) || "Could not save your review. Please try again.");
        return;
      }
      setDone(true);
      onSubmitted();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const needsName = !!error && /name/i.test(error);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <Pressable className="flex-1 bg-black/50" onPress={close} />
        <View className="bg-paper dark:bg-night-raised rounded-t-3xl px-5 pt-3 pb-8">
          <View className="self-center w-10 h-1 rounded-full bg-line dark:bg-night-line mb-4" />

          {done ? (
            <View className="items-center py-6">
              <View className="w-14 h-14 rounded-full bg-mint-tint dark:bg-mint-night items-center justify-center mb-4">
                <Feather name="check" size={28} color={colorScheme === "dark" ? "#8FD3B6" : "#1E6B4F"} />
              </View>
              <Text className="text-xl font-extrabold text-ink dark:text-white">
                Thanks for your review
              </Text>
              <Text className="text-sm text-ink-soft dark:text-night-soft text-center mt-2 mb-6">
                It helps other students choose well.
              </Text>
              <TouchableOpacity
                onPress={close}
                className="w-full h-12 rounded-xl bg-primary-deep items-center justify-center"
              >
                <Text className="text-white font-bold text-base">Done</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text className="text-xl font-extrabold text-ink dark:text-white">
                Rate and review
              </Text>
              <Text numberOfLines={2} className="text-sm text-ink-soft dark:text-night-soft mt-1">
                {itemTitle}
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
                    <Ionicons
                      name={rating >= i ? "star" : "star-outline"}
                      size={38}
                      color={starColor}
                    />
                  </TouchableOpacity>
                ))}
              </View>
              <Text className="text-center text-sm font-bold text-ink dark:text-white h-5 mb-4">
                {rating > 0 ? LABELS[rating] : "Tap a star to rate"}
              </Text>

              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="What did you like? What could be better? (optional)"
                placeholderTextColor={colorScheme === "dark" ? "#A9B0C2" : "#7C8396"}
                multiline
                maxLength={MAX_LENGTH}
                textAlignVertical="top"
                className="min-h-[110px] rounded-xl border border-line dark:border-night-line bg-sand dark:bg-night px-4 py-3 text-[15px] text-ink dark:text-white"
              />
              <Text className="text-right text-xs text-ink-soft dark:text-night-soft mt-1">
                {text.length}/{MAX_LENGTH}
              </Text>

              {error ? (
                <View className="mt-3 rounded-xl border border-rose-blob bg-rose-tint dark:bg-rose-night dark:border-night-line px-4 py-3">
                  <Text className="text-sm text-rose dark:text-rose-light">{error}</Text>
                  {needsName && (
                    <TouchableOpacity
                      onPress={() => {
                        close();
                        router.push("/user/profile" as any);
                      }}
                      className="mt-2"
                    >
                      <Text className="text-sm font-bold text-rose dark:text-rose-light">
                        Add your name in Profile
                      </Text>
                    </TouchableOpacity>
                  )}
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
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default ReviewSheet;
