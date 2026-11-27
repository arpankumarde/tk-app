import { STAR_COLOR } from "@/components/detail/Stars";
import { useAuth } from "@/context/AuthContext";
import { formatDayTime, livePost } from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as SecureStore from "expo-secure-store";
import { router } from "expo-router";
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

const MAX_LENGTH = 2000;
const KEEP = 40;
const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export type ClassReviewTarget = {
  kind: "booking" | "group";
  id: string;
  teacherName: string;
  startIso: string;
};

// The server keeps one review per class and lets the student change it, but
// sends no rating back, so the ratings given on this device are remembered
// here, per account.
const storeKey = (userId: number) => `class_ratings_${userId}`;

export async function loadClassRatings(userId: number): Promise<Record<string, number>> {
  try {
    const raw = await SecureStore.getItemAsync(storeKey(userId));
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function saveClassRating(userId: number, id: string, rating: number) {
  const current = await loadClassRatings(userId);
  delete current[id];
  const entries = [...Object.entries(current), [id, rating] as const].slice(-KEEP);
  try {
    await SecureStore.setItemAsync(storeKey(userId), JSON.stringify(Object.fromEntries(entries)));
  } catch {}
}

type Props = {
  target: ClassReviewTarget | null;
  initialRating?: number;
  onClose: () => void;
  onRated: (id: string, rating: number) => void;
};

export default function ClassReviewSheet({ target, initialRating = 0, onClose, onRated }: Props) {
  const { token, user, invalidateSession } = useAuth();
  const { colorScheme } = useColorScheme();
  const starColor = colorScheme === "dark" ? STAR_COLOR.dark : STAR_COLOR.light;
  const [shownFor, setShownFor] = useState<string | null>(null);
  const [rating, setRating] = useState(initialRating);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (target && shownFor !== target.id) {
    setShownFor(target.id);
    setRating(initialRating);
    setText("");
    setError(null);
  } else if (!target && shownFor !== null) {
    setShownFor(null);
  }

  const close = () => {
    if (busy) return;
    onClose();
  };

  const submit = async () => {
    if (!target || !token || rating < 1) return;
    setBusy(true);
    setError(null);
    try {
      await livePost(
        "mentorship/review",
        {
          kind: target.kind,
          id: target.id,
          rating,
          ...(text.trim() ? { reviewText: text.trim() } : {}),
        },
        token,
      );
      if (user) await saveClassRating(user.id, target.id, rating);
      onRated(target.id, rating);
    } catch (e: any) {
      if (e?.authFailed && e?.status !== 403) {
        await invalidateSession();
        return;
      }
      setError(e?.message || "Could not save your rating. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const needsName = !!error && /name/i.test(error);

  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <Pressable className="flex-1 bg-black/50" onPress={close} />
        <View className="bg-paper dark:bg-night-raised rounded-t-3xl px-5 pt-3 pb-8">
          <View className="self-center w-10 h-1 rounded-full bg-line dark:bg-night-line mb-4" />
          <Text className="text-xl font-extrabold text-ink dark:text-white">
            How was your class?
          </Text>
          {!!target && (
            <Text numberOfLines={2} className="text-sm text-ink-soft dark:text-night-soft mt-1">
              {target.teacherName}, {formatDayTime(target.startIso)}
            </Text>
          )}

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
            placeholder="Anything to add? (optional)"
            placeholderTextColor={colorScheme === "dark" ? "#A9B0C2" : "#7C8396"}
            editable={!busy}
            multiline
            maxLength={MAX_LENGTH}
            textAlignVertical="top"
            className="min-h-[100px] rounded-xl border border-line dark:border-night-line bg-sand dark:bg-night px-4 py-3 text-[15px] text-ink dark:text-white"
          />

          {error ? (
            <View className="mt-3 rounded-xl border border-rose-blob bg-rose-tint dark:bg-rose-night dark:border-night-line px-4 py-3">
              <Text className="text-sm text-rose dark:text-rose-light">{error}</Text>
              {needsName && (
                <TouchableOpacity
                  onPress={() => {
                    onClose();
                    router.push("/user/profile" as any);
                  }}
                  className="mt-2 flex-row items-center"
                >
                  <Feather name="user" size={14} color={colorScheme === "dark" ? "#EEA3BE" : "#9B3559"} />
                  <Text className="ml-1.5 text-sm font-bold text-rose dark:text-rose-light">
                    Add your name in Profile
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null}

          <TouchableOpacity
            onPress={submit}
            disabled={rating < 1 || busy}
            className={`mt-4 h-12 rounded-xl items-center justify-center ${rating < 1 ? "bg-line dark:bg-night-line" : "bg-primary-deep"}`}
          >
            {busy ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text
                className={`font-bold text-base ${rating < 1 ? "text-ink-soft dark:text-night-soft" : "text-white"}`}
              >
                Send rating
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
