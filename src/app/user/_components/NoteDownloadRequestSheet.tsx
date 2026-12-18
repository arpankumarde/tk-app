import AppModal from "@/components/AppModal";
import { useAuth } from "@/context/AuthContext";
import { LiveApiError, livePost } from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import type { DownloadRequestStatus } from "../types";

const MAX_MESSAGE = 500;

/**
 * Says why a purchased note cannot be downloaded and lets the buyer ask its
 * teacher to turn downloads on. Approval turns them on for every buyer.
 */
export default function NoteDownloadRequestSheet({
  productId,
  teacherName,
  status,
  onSent,
  onClose,
}: {
  productId: number;
  teacherName: string;
  status: DownloadRequestStatus | null;
  onSent: () => void;
  onClose: () => void;
}) {
  const { token, invalidateSession } = useAuth();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = status === "pending";

  const send = async () => {
    if (!token || sending) return;
    setSending(true);
    setError(null);
    try {
      await livePost(
        "student/shop/download-request",
        { productId, message: message.trim() || undefined },
        token,
      );
      onSent();
    } catch (err) {
      const refused = err instanceof LiveApiError;
      // 403 here means the note is not in this account's purchases.
      if (refused && err.authFailed && err.status !== 403) {
        void invalidateSession();
        return;
      }
      setError(
        refused
          ? err.message
          : "Could not send the request. Check your connection and try again.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <AppModal
      visible
      transparent
      animationType="slide"
      onRequestClose={() => !sending && onClose()}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end bg-black/60"
      >
        <View className="rounded-t-3xl bg-white px-6 pb-8 pt-5 dark:bg-night">
          <View className="flex-row items-start justify-between">
            <Text className="flex-1 pr-4 text-lg font-extrabold text-ink dark:text-white">
              Why can&apos;t I download this?
            </Text>
            <TouchableOpacity
              onPress={onClose}
              disabled={sending}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="h-9 w-9 items-center justify-center rounded-full bg-sand dark:bg-night-raised"
            >
              <Feather name="x" size={18} color="#7C8396" />
            </TouchableOpacity>
          </View>
          <Text className="mt-2 text-sm leading-6 text-ink-soft dark:text-night-soft">
            {teacherName} has turned off downloads for this note, usually to
            protect their work. You can read every file here on Testkart,
            anytime.
          </Text>

          {pending ? (
            <View className="mt-4 rounded-2xl bg-primary-tint p-4 dark:bg-primary-night">
              <Text className="text-sm font-semibold leading-6 text-primary-deep dark:text-primary-light">
                Your request is with {teacherName}. If they allow it, downloads
                turn on for everyone who bought this note.
              </Text>
            </View>
          ) : (
            <>
              <Text className="mt-3 text-sm leading-6 text-ink dark:text-white">
                Need a copy? Ask {teacherName}. If they agree, downloads turn on
                for this note for every buyer, so nobody else has to ask.
                {status === "declined" ? " Your last request was declined." : ""}
              </Text>
              <TextInput
                value={message}
                onChangeText={setMessage}
                maxLength={MAX_MESSAGE}
                editable={!sending}
                multiline
                placeholder="Why do you need a copy? (optional)"
                placeholderTextColor="#7C8396"
                accessibilityLabel="Message to your teacher"
                textAlignVertical="top"
                className="mt-4 min-h-[88px] rounded-2xl border border-line px-4 py-3 text-sm text-ink dark:border-night-line dark:text-white"
              />
              {error && (
                <Text className="mt-3 text-sm font-semibold text-red-700 dark:text-red-300">
                  {error}
                </Text>
              )}
              <TouchableOpacity
                onPress={send}
                disabled={sending}
                accessibilityRole="button"
                className="mt-4 h-12 items-center justify-center rounded-2xl bg-primary-deep"
              >
                {sending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-sm font-extrabold text-white">
                    Request download
                  </Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </AppModal>
  );
}
